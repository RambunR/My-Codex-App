import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

const dir = await mkdtemp(path.join(tmpdir(), 'lingying-mobile-sub-'));
process.env.DATA_DIR = dir;
process.env.PAYMENTS_MODE = 'demo';
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';

const { db, run, one } = await import('../server/db');
const { ensureInitialMobileSubscriptionSelection } = await import('../server/mobile-subscription');
const { MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS, MOBILE_SUBSCRIPTION_PRODUCT_ID } = await import('../shared/mobile-subscription');

let server: Server;
let base: string;
const password = 'SubPassword123!';

async function request(route: string, body?: unknown, cookie = '', expected = 200, method?: string, extraHeaders: Record<string, string> = {}) {
  const res = await fetch(base + route, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  assert.equal(res.status, expected, `${route}: ${JSON.stringify(data)}`);
  const setCookie = res.headers.getSetCookie().find(v => v.startsWith('drama_session='))?.split(';')[0] || '';
  return { data, cookie: setCookie };
}

const MOBILE_APP_HEADERS = { 'X-LingYing-Native': '1', Origin: 'https://localhost' };

before(async () => {
  const { createApp, errorHandler } = await import('../server/app');
  const app = createApp();
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as any).port}`;

  const creatorId = randomUUID();
  run("INSERT INTO users (id,email,name,password_hash,role,publisher_active) VALUES (?,?,?,?, 'publisher', 1)", creatorId, 'creator-sub@example.test', 'Studio Creator', 'hash');
  for (let i = 1; i <= 24; i++) {
    const sid = `sub-series-${String(i).padStart(2, '0')}`;
    run(
      "INSERT INTO series (id,creator_id,title,description,language,genres,creation_type,price_cents,free_episodes,cover_key,status,views) VALUES (?,?,?,?,?,?,?,?,?,?, 'published', ?)",
      sid, creatorId, `Drama Series ${i}`, 'A vertical short drama for mobile subscription testing.', 'en', '["romance"]', 'human', 50, 1, 'public:/images/portrait.jpg', 1000 - i * 10,
    );
    run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)', `${sid}-ep1`, sid, 'Episode 1', 1, 60, 1024, 'demo/preview.mp4');
    run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)', `${sid}-ep2`, sid, 'Episode 2', 2, 60, 1024, 'demo/preview.mp4');
  }
});

after(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  await rm(dir, { recursive: true, force: true });
});

test('does not pre-select series; admin assigns mobile-exclusive free series for HK$88/month mobile app subscribers', async () => {
  // No series should be pre-selected automatically
  assert.equal(ensureInitialMobileSubscriptionSelection(), 0);

  const initialPlan = await request('/api/mobile-subscription');
  assert.equal(initialPlan.data.plan.price_hkd_cents, MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS);
  assert.equal(initialPlan.data.plan.currency, 'HKD');
  assert.equal(initialPlan.data.plan.product_id, MOBILE_SUBSCRIPTION_PRODUCT_ID);
  assert.equal(initialPlan.data.included_count, 0);
  assert.equal(initialPlan.data.series.length, 0);
  assert.match(initialPlan.data.month, /^\d{4}-\d{2}$/);

  const viewer = await request('/api/auth/register', { name: 'Normal Viewer', email: 'normal-sub@example.test', password }, '', 201);
  const other = await request('/api/auth/register', { name: 'Other Viewer', email: 'other-sub@example.test', password }, '', 201);
  const admin = await request('/api/auth/register', { name: 'Sub Admin', email: 'admin-sub@example.test', password }, '', 201);
  run("UPDATE users SET role='admin' WHERE id=?", admin.data.user.id);

  const assignedSeriesId = 'sub-series-01';
  const unassignedSeriesId = 'sub-series-24';

  // Non-admin cannot assign mobile-exclusive free series
  await request(`/api/admin/mobile-subscription/series/${assignedSeriesId}`, { included: true }, viewer.cookie, 403, 'PUT');

  // Admin explicitly assigns assignedSeriesId
  const assigned = await request(`/api/admin/mobile-subscription/series/${assignedSeriesId}`, { included: true }, admin.cookie, 200, 'PUT');
  assert.equal(assigned.data.selected_count, 1);

  const planAfterAssign = await request('/api/mobile-subscription');
  assert.equal(planAfterAssign.data.included_count, 1);
  assert.equal(planAfterAssign.data.series[0].id, assignedSeriesId);

  // Non-subscriber sees paid ep 2 as LOCKED even inside mobile app
  const lockedNonSub = await request(`/api/series/${assignedSeriesId}`, undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(lockedNonSub.data.series.mobile_subscription_free, true);
  assert.equal(lockedNonSub.data.episodes[1].unlocked, false);
  await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, viewer.cookie, 403, 'POST', MOBILE_APP_HEADERS);

  // Subscribe viewer via Google Play Billing verification
  const token = 'gp-token-' + randomUUID();
  const verified = await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: token,
    autoRenewing: true,
  }, viewer.cookie);
  assert.equal(verified.data.ok, true);
  assert.equal(verified.data.user.mobile_subscription.active, true);

  // Duplicate purchaseToken cannot be stolen by another user
  await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: token,
  }, other.cookie, 409);

  // Subscribed user on WEB (no native app header) STILL sees paid ep 2 as LOCKED
  const webLocked = await request(`/api/series/${assignedSeriesId}`, undefined, viewer.cookie);
  assert.equal(webLocked.data.episodes[1].unlocked, false);
  await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, viewer.cookie, 403);

  // Subscribed user inside MOBILE APP gets free access & $0 quote on admin-assigned series
  const mobileUnlocked = await request(`/api/series/${assignedSeriesId}`, undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(mobileUnlocked.data.episodes[1].unlocked, true);
  const mediaTok = await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, viewer.cookie, 200, 'POST', MOBILE_APP_HEADERS);
  assert.ok(mediaTok.data.ticket);
  const quote = await request(`/api/series/${assignedSeriesId}/unlock-quote`, undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(quote.data.episode_count, 0);
  assert.equal(quote.data.total_micros, 0);

  // Unassigned series remains LOCKED even for mobile app subscribers
  const unassigned = await request(`/api/series/${unassignedSeriesId}`, undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(unassigned.data.series.mobile_subscription_free, false);
  assert.equal(unassigned.data.episodes[1].unlocked, false);
  await request(`/api/episodes/${unassignedSeriesId}-ep2/media-token`, {}, viewer.cookie, 403, 'POST', MOBILE_APP_HEADERS);

  // Admin unassigns assignedSeriesId -> immediately locked again
  const removed = await request(`/api/admin/mobile-subscription/series/${assignedSeriesId}`, { included: false }, admin.cookie, 200, 'PUT');
  assert.equal(removed.data.selected_count, 0);
  const lockedAgain = await request(`/api/series/${assignedSeriesId}`, undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(lockedAgain.data.episodes[1].unlocked, false);
  assert.ok(one('SELECT 1 FROM mobile_subscriptions WHERE user_id=?', viewer.data.user.id));
});
