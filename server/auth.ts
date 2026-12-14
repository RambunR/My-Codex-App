import {unreadDriveImportNotifications} from './drive-import-store.js';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import { one, run } from './db.js';
import { config } from './config.js';
import { assert } from './errors.js';
import type { User } from '../shared/config.js';
import {financeAccount,usingTestPaymentState,dramioPassState} from './payment-state.js';
import {emailVerificationState} from './email-auth.js';
import {mobileSubscriptionState} from './mobile-subscription.js';
import {assertContentPaymentClear,paymentAccountReview} from './payment-risk.js';
import {ensurePlatformOwnerAccess,ensureConfiguredAdminAccess,creatorDisplayName} from './owner.js';
import {adminTestPayoutAccess} from './test-payout-access.js';
import {episodeUploadLimits} from './episode-upload-policy.js';

const scrypt = promisify(crypto.scrypt);
export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const key = await scrypt(password, salt || 'invalid', 64) as Buffer;
  const expected = Buffer.from(hash || '', 'hex');
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}
declare global { namespace Express { interface Request { user?: User; } } }
const digest = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const publicFields = 'id,name,email,role,publisher_active,wallet_micros,earnings_micros,quota_bytes,used_bytes,language,stripe_account_id';
export function getUser(id: string) {
  if(id===config.platformOwnerUserId)ensurePlatformOwnerAccess();
  ensureConfiguredAdminAccess(id);
  const user=one<User>(`SELECT ${publicFields} FROM users WHERE id=?`,id);
  if(!user)return user;
  const account=usingTestPaymentState()?financeAccount(id)!:undefined;
  const current=account?{...user,...account,role:user.role==='admin'?'admin':account.publisher_active?'publisher':user.role,stripe_account_id:undefined} as User:user;
  return{...current,...(current.role==='admin'&&current.id===config.platformOwnerUserId?{drive_import_unread:unreadDriveImportNotifications(id)}:{}),...(adminTestPayoutAccess(current)?{test_withdrawal_unlimited:true}:{}),storage_unlimited:current.role==='admin',max_episode_seconds:episodeUploadLimits(id).maxEpisodeSeconds,creator_display_name:creatorDisplayName(id,user.name),...emailVerificationState(id),payment_review:paymentAccountReview(id),dramio_pass:dramioPassState(id,!!user.publisher_active,!!current.publisher_active),mobile_subscription:mobileSubscriptionState(id)};
}
function bearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice(7).trim();
  return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
function cookieToken(req: Request): string | undefined {
  const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('drama_session='))?.split('=')[1];
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
export function readSession(req: Request, _res: Response, next: NextFunction) {
  const token = req.headers['x-lingying-native'] === '1' ? bearerToken(req) : (cookieToken(req) || bearerToken(req));
  if (token) {
    const s = one<{ user_id: string }>('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?', digest(token), Date.now());
    if (s) req.user = getUser(s.user_id);
  }
  next();
}
export function createSession(res: Response, userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires_at<?', Date.now());
  run('INSERT INTO sessions VALUES (?,?,?)', digest(token), userId, Date.now() + 30 * 24 * 60 * 60 * 1000);
  res.cookie('drama_session', token, { httpOnly: true, secure: config.production, sameSite: 'lax', maxAge: 30 * 24 * 60 * 60 * 1000, path: '/' });
  return token;
}
export function destroySession(req: Request, res: Response, clearCookie = true) {
  const tokens = [cookieToken(req), bearerToken(req)].filter((t): t is string => !!t);
  for (const token of tokens) run('DELETE FROM sessions WHERE token_hash=?', digest(token));
  if (req.user?.id) run('DELETE FROM media_tickets WHERE user_id=?', req.user.id);
  if(clearCookie) res.clearCookie('drama_session', { httpOnly: true, path: '/', secure: config.production, sameSite: 'lax' });
}
const MEDIA_TICKET_TTL_MS = 2 * 60 * 60 * 1000;
export function issueMediaTicket(userId: string, episodeId: string): { ticket: string; expiresInSeconds: number } {
  const ticket = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  run('DELETE FROM media_tickets WHERE expires_at<?', now);
  run('INSERT INTO media_tickets (token_hash,user_id,episode_id,expires_at) VALUES (?,?,?,?)', digest(ticket), userId, episodeId, now + MEDIA_TICKET_TTL_MS);
  return { ticket, expiresInSeconds: Math.floor(MEDIA_TICKET_TTL_MS / 1000) };
}
export function verifyMediaTicket(ticket: string | undefined, episodeId: string): string | undefined {
  if (!ticket || !/^[a-f0-9]{64}$/.test(ticket)) return undefined;
  const row = one<{ user_id: string }>('SELECT user_id FROM media_tickets WHERE token_hash=? AND episode_id=? AND expires_at>?', digest(ticket), episodeId, Date.now());
  return row?.user_id;
}
export function requireAuth(req: Request, _res: Response, next: NextFunction) { assert(req.user, 401, 'AUTH_REQUIRED', 'Sign in to continue.'); next(); }
export function requirePublisher(req: Request, _res: Response, next: NextFunction) {
  assert(req.user, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
  if(!['GET','HEAD'].includes(req.method))assertContentPaymentClear(req.user.id);
  assert(req.user.publisher_active||req.user.role==='admin', 403, 'ACTIVATION_REQUIRED', 'Get Dramio Pass for HK$88 once before uploading.'); next();
}
export function requireAdmin(req: Request, _res: Response, next: NextFunction) { assert(req.user?.role === 'admin', 403, 'FORBIDDEN', 'Administrator access required.'); next(); }
const limits = new Map<string, { count: number; reset: number }>();
const MAX_LIMIT_ENTRIES = 20_000;
const SWEEP_INTERVAL_MS = 30_000;
let lastSweep = 0;
export function rateLimit(scope: string, max: number, ms: number) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = `${scope}:${req.user?.id || req.ip}`; const now = Date.now();
    if (limits.size > 10_000 && now - lastSweep >= SWEEP_INTERVAL_MS) {
      lastSweep = now;
      for (const [k, v] of limits) if (v.reset < now) limits.delete(k);
    }
    let state = limits.get(key);
    if (!state || state.reset < now) {
      if (!state && limits.size >= MAX_LIMIT_ENTRIES) {
        const oldest = limits.keys().next().value;
        if (oldest !== undefined) limits.delete(oldest);
      }
      state = { count: 0, reset: now + ms };
      limits.set(key, state);
    }
    assert(++state.count <= max, 429, 'RATE_LIMIT', 'Too many requests. Please try again shortly.'); next();
  };
}
