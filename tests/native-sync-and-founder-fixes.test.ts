import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directory = await mkdtemp(path.join(tmpdir(), 'lingying-native-sync-'));
process.env.DATA_DIR = directory;
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';
process.env.PAYMENTS_MODE = 'demo';
process.env.STRIPE_TEST_MODE = 'false';
process.env.FUNDING_REWARDS_ENABLED = 'false';
process.env.OFFICIAL_CREATOR_NAME = 'LingYing Official';

const { config } = await import('../server/config');
const { createApp, errorHandler } = await import('../server/app');
const { db, one, run } = await import('../server/db');
const { hashPassword } = await import('../server/auth');
const { fundingRewardForVersion, FUNDING_NO_BONUS_OFFER_VERSION, FUNDING_REWARD_OFFER_VERSION } = await import('../shared/funding-rewards');

let server: Server;
let base: string;

before(async () => {
  await writeFile(path.join(directory, 'objects', 'test-ep.mp4'), Buffer.from('000000186674797069736f6d0000020069736f6d', 'hex'));
  const app = createApp();
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  config.appUrl = base;
  config.publicUrl = base;
});

after(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  await rm(directory, { recursive: true, force: true });
});

test('pausing wallet gift bonuses exposes empty rewards while preserving historical v1 quote validation', async () => {
  const res = await fetch(`${base}/api/config`);
  assert.equal(res.status, 200);
  const cfg = await res.json();
  assert.deepEqual(cfg.walletFunding.rewards, []);
  assert.equal(cfg.walletFunding.offerVersion, FUNDING_NO_BONUS_OFFER_VERSION);
  assert.equal(fundingRewardForVersion(FUNDING_NO_BONUS_OFFER_VERSION, 10000), 0);
  assert.equal(fundingRewardForVersion(FUNDING_REWARD_OFFER_VERSION, 10000), 1500);
});

test('native Capacitor app login returns bearer session token, syncs user/account/video stream via media ticket, and revokes on logout', async () => {
  const email = 'native-viewer@lingying.test';
  const password = 'NativeSyncPassword123!';
  const userId = randomUUID();
  const creatorId = randomUUID();
  const seriesId = randomUUID();
  const ep1 = randomUUID();
  const ep2 = randomUUID();
  const hash = await hashPassword(password);
  run("INSERT INTO users (id,email,name,password_hash,role,wallet_micros) VALUES (?,?,?,?, 'viewer', 5000000)", userId, email, 'Mobile Viewer', hash);
  run("INSERT INTO users (id,email,name,password_hash,role,publisher_active) VALUES (?,?,?,?, 'publisher', 1)", creatorId, 'c@lingying.test', 'Creator', hash);
  run("INSERT INTO series (id,creator_id,title,description,language,genres,status,price_cents,free_episodes,cover_key) VALUES (?,?,?,?,?,?,'published',30,0,'public:/images/midnight.jpg')", seriesId, creatorId, 'Synced Drama', 'Testing native mobile playback sync.', 'en', '["drama"]');
  run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)', ep1, seriesId, 'Ep 1', 1, 60, 20, 'test-ep.mp4');
  run('INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)', ep2, seriesId, 'Ep 2', 2, 60, 20, 'test-ep.mp4');
  run('INSERT INTO purchases (id,user_id,episode_id,price_micros,creator_micros,platform_micros) VALUES (?,?,?,?,?,?)', randomUUID(), userId, ep1, 300000, 210000, 90000);

  // Web login must NOT receive session_token in JSON
  const webLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(webLogin.status, 200);
  const webJson = await webLogin.json();
  assert.equal(webJson.session_token, undefined);

  // Native Capacitor login from https://localhost receives bearer session_token
  const nativeLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://localhost',
      'Sec-Fetch-Site': 'cross-site',
      'X-LingYing-Native': '1',
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(nativeLogin.status, 200);
  const nativeJson = await nativeLogin.json();
  assert.match(nativeJson.session_token, /^[a-f0-9]{64}$/);
  assert.equal(nativeJson.user.wallet_micros, 5_000_000);

  // Bearer token syncs /api/auth/me without cookies
  const me = await fetch(`${base}/api/auth/me`, {
    headers: { Origin: 'https://localhost', Authorization: `Bearer ${nativeJson.session_token}` },
  });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.email, email);

  // Mint episode-scoped media ticket for unlocked ep1
  const ticketRes = await fetch(`${base}/api/episodes/${ep1}/media-token`, {
    method: 'POST',
    headers: { Origin: 'https://localhost', 'Sec-Fetch-Site': 'cross-site', Authorization: `Bearer ${nativeJson.session_token}` },
  });
  assert.equal(ticketRes.status, 200);
  const ticketJson = await ticketRes.json();
  assert.match(ticketJson.ticket, /^[a-f0-9]{64}$/);

  // Stream ep1 via ticket works without cookie or auth header
  const streamOk = await fetch(`${base}${ticketJson.url}`);
  assert.equal(streamOk.status, 200);
  // Same ticket must NOT authorize a different episode (ep2)
  const streamWrongEp = await fetch(`${base}/api/episodes/${ep2}/stream?mt=${ticketJson.ticket}`);
  assert.equal(streamWrongEp.status, 403);

  // Logout revokes bearer session and media ticket
  const logout = await fetch(`${base}/api/auth/logout`, {
    method: 'POST',
    headers: { Origin: 'https://localhost', 'Sec-Fetch-Site': 'cross-site', Authorization: `Bearer ${nativeJson.session_token}` },
  });
  assert.equal(logout.status, 200);
  const afterLogout = await fetch(`${base}/api/auth/me`, {
    headers: { Authorization: `Bearer ${nativeJson.session_token}` },
  });
  assert.equal((await afterLogout.json()).user, null);
  const streamRevoked = await fetch(`${base}${ticketJson.url}`);
  assert.equal(streamRevoked.status, 403);
});

test('admin export summary returns financial liability reconciliation snapshot', async () => {
  const adminId = randomUUID();
  const hash = await hashPassword('AdminSummaryPass123!');
  run("INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?, 'admin')", adminId, 'summary-admin@lingying.test', 'Summary Admin', hash);
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://localhost', 'Sec-Fetch-Site': 'cross-site', 'X-LingYing-Native': '1' },
    body: JSON.stringify({ email: 'summary-admin@lingying.test', password: 'AdminSummaryPass123!' }),
  });
  const { session_token } = await login.json();
  const summaryRes = await fetch(`${base}/api/admin/export/summary`, {
    headers: { Authorization: `Bearer ${session_token}` },
  });
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.wallet_liability_micros, 5_000_000);
  assert.equal(summary.sales.count, 1);
  assert.equal(summary.sales.platform_micros, 90_000);
});
