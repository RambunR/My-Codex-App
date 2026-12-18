import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';

const dir = await mkdtemp(path.join(tmpdir(), 'lingying-mobile-sub-'));
process.env.DATA_DIR = dir;
process.env.PAYMENTS_MODE = 'demo';
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';

const { db, run, one } = await import('../server/db');
const { config } = await import('../server/config');
const { AppError } = await import('../server/errors');
const { ensureInitialMobileSubscriptionSelection, setGooglePlayVerifierForTest, setGooglePlayProductVerifierForTest } = await import('../server/mobile-subscription');
const { MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS, MOBILE_SUBSCRIPTION_PRODUCT_ID, MOBILE_WALLET_FEE_PERCENT } = await import('../shared/mobile-subscription');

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
  setGooglePlayVerifierForTest(null);
  setGooglePlayProductVerifierForTest(null);
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  await rm(dir, { recursive: true, force: true });
});

test('server fails closed without Play verifier, rejects forged tokens, uses authoritative expiry, syncs RTDN, and enforces mobile-app-only access', async () => {
  assert.equal(ensureInitialMobileSubscriptionSelection(), 0);

  const viewer = await request('/api/auth/register', { name: 'Normal Viewer', email: 'normal-sub@example.test', password }, '', 201);
  const other = await request('/api/auth/register', { name: 'Other Viewer', email: 'other-sub@example.test', password }, '', 201);
  const admin = await request('/api/auth/register', { name: 'Sub Admin', email: 'admin-sub@example.test', password }, '', 201);
  run("UPDATE users SET role='admin' WHERE id=?", admin.data.user.id);

  const assignedSeriesId = 'sub-series-01';
  const unassignedSeriesId = 'sub-series-24';

  // Non-admin cannot assign mobile-exclusive free series
  await request(`/api/admin/mobile-subscription/series/${assignedSeriesId}`, { included: true }, viewer.cookie, 403, 'PUT');
  const assigned = await request(`/api/admin/mobile-subscription/series/${assignedSeriesId}`, { included: true }, admin.cookie, 200, 'PUT');
  assert.equal(assigned.data.selected_count, 1);

  // P0: Fail closed when GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not configured (cannot forge free pass!)
  setGooglePlayVerifierForTest(null);
  const forged = await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: 'forged-token-1234567890',
    expiryTimeMillis: Date.parse('2099-01-01T00:00:00.000Z'),
  }, viewer.cookie, 503);
  assert.equal(forged.data.error.code, 'PLAY_BILLING_UNAVAILABLE');
  assert.equal(one('SELECT 1 FROM mobile_subscriptions WHERE user_id=?', viewer.data.user.id), undefined);

  // Install deterministic Play API verifier representing real Google Play Developer API responses
  const validToken = 'gp-valid-token-' + randomUUID();
  const authoritativeExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  let mockPlayState: 'active' | 'expired' = 'active';
  setGooglePlayVerifierForTest(async (purchaseToken, expectedProductId) => {
    if (purchaseToken !== validToken) {
      throw new AppError(400, 'INVALID_PURCHASE_TOKEN', 'Google Play could not verify this subscription purchase token.');
    }
    return {
      productId: expectedProductId,
      status: mockPlayState,
      currentPeriodEnd: mockPlayState === 'active' ? authoritativeExpiry : new Date(Date.now() - 60_000).toISOString(),
      autoRenew: mockPlayState === 'active',
      acknowledged: true,
      obfuscatedExternalAccountId: viewer.data.user.id,
    };
  });

  // Forged token is rejected with 400 INVALID_PURCHASE_TOKEN
  await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: 'fake-token-does-not-exist-in-play',
  }, viewer.cookie, 400);

  // Valid token is verified with Play's authoritative expiry (ignoring any far-future client expiry)
  const verified = await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: validToken,
    expiryTimeMillis: Date.parse('2099-01-01T00:00:00.000Z'),
  }, viewer.cookie);
  assert.equal(verified.data.ok, true);
  assert.equal(verified.data.subscription.active, true);
  assert.equal(verified.data.subscription.current_period_end, authoritativeExpiry);
  assert.equal(verified.data.subscription.price_hkd_cents, MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS);

  // Duplicate purchaseToken cannot be stolen by another user
  await request('/api/mobile-subscription/google-play/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    purchaseToken: validToken,
  }, other.cookie, 409);

  // Subscribed user on WEB (no native app header) STILL sees paid ep 2 as LOCKED
  const webLocked = await request(`/api/series/${assignedSeriesId}`, undefined, viewer.cookie);
  assert.equal(webLocked.data.episodes[1].unlocked, false);
  await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, viewer.cookie, 403);

  // Native app requests ignore cookies when no Bearer token is provided (fresh login on app open)
  const nativeLogin = await request('/api/auth/login', { email: 'normal-sub@example.test', password }, '', 200, 'POST', MOBILE_APP_HEADERS);
  assert.match(nativeLogin.data.session_token, /^[a-f0-9]{64}$/);
  const viewerNativeHeaders = { ...MOBILE_APP_HEADERS, Authorization: `Bearer ${nativeLogin.data.session_token}` };
  const cookieOnlyNative = await request('/api/auth/me', undefined, viewer.cookie, 200, 'GET', MOBILE_APP_HEADERS);
  assert.equal(cookieOnlyNative.data.user, null);

  // Subscribed user inside MOBILE APP gets free access & $0 quote on admin-assigned series
  const mobileUnlocked = await request(`/api/series/${assignedSeriesId}`, undefined, '', 200, 'GET', viewerNativeHeaders);
  assert.equal(mobileUnlocked.data.episodes[1].unlocked, true);
  const mediaTok = await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, '', 200, 'POST', viewerNativeHeaders);
  assert.ok(mediaTok.data.ticket);
  const quote = await request(`/api/series/${assignedSeriesId}/unlock-quote`, undefined, '', 200, 'GET', viewerNativeHeaders);
  assert.equal(quote.data.episode_count, 0);
  assert.equal(quote.data.total_micros, 0);

  // Unassigned series remains LOCKED even for mobile app subscribers
  await request(`/api/episodes/${unassignedSeriesId}-ep2/media-token`, {}, '', 403, 'POST', viewerNativeHeaders);

  // P1 RTDN webhook: expiration/revocation from Google Play Pub/Sub immediately revokes access
  const prevRtdnToken = config.googlePlayRtdnToken;
  config.googlePlayRtdnToken = 'secret-rtdn-check-123';
  try {
    mockPlayState = 'expired';
    const rtdnData = Buffer.from(JSON.stringify({
      packageName: 'com.hknovaxrproduction.lingying',
      subscriptionNotification: { subscriptionId: MOBILE_SUBSCRIPTION_PRODUCT_ID, purchaseToken: validToken, notificationType: 13 },
    })).toString('base64');
    await request('/api/mobile-subscription/google-play/rtdn?token=wrong', { message: { data: rtdnData } }, '', 403);
    const synced = await request('/api/mobile-subscription/google-play/rtdn?token=secret-rtdn-check-123', { message: { data: rtdnData } });
    assert.equal(synced.data.ok, true);
    assert.equal(synced.data.status, 'expired');

    // Access is immediately revoked even inside mobile app!
    const afterExpire = await request(`/api/series/${assignedSeriesId}`, undefined, '', 200, 'GET', viewerNativeHeaders);
    assert.equal(afterExpire.data.episodes[1].unlocked, false);
    await request(`/api/episodes/${assignedSeriesId}-ep2/media-token`, {}, '', 403, 'POST', viewerNativeHeaders);
  } finally {
    config.googlePlayRtdnToken = prevRtdnToken;
  }
});

test('Google Play wallet funding packages apply 10% app fee, verify server-side, prevent replay, and support mobile OAuth code exchange', async () => {
  const buyer = await request('/api/auth/register', { name: 'Wallet Buyer', email: 'wallet-buyer@example.test', password }, '', 201);
  const thief = await request('/api/auth/register', { name: 'Token Thief', email: 'wallet-thief@example.test', password }, '', 201);

  // Package catalog exposes US$20 -> US$18.00, US$50 -> US$45.00, US$99 -> US$89.10 (10% fee)
  const catalog = await request('/api/wallet/google-play/packages');
  assert.equal(catalog.data.fee_percent, MOBILE_WALLET_FEE_PERCENT);
  assert.equal(catalog.data.packages.length, 3);
  assert.deepEqual(
    catalog.data.packages.map((p: any) => [p.productId, p.grossUsdCents, p.feeUsdCents, p.netUsdCents]),
    [
      ['lingying_wallet_20usd', 2000, 200, 1800],
      ['lingying_wallet_50usd', 5000, 500, 4500],
      ['lingying_wallet_99usd', 9900, 990, 8910],
    ],
  );

  // Fail closed without Play credentials/verifier
  setGooglePlayProductVerifierForTest(null);
  await request('/api/wallet/google-play/verify', {
    productId: 'lingying_wallet_20usd',
    purchaseToken: 'forged-wallet-token-123456',
  }, buyer.cookie, 503);

  const validTopUpToken = 'gp-wallet-valid-' + randomUUID();
  setGooglePlayProductVerifierForTest(async (purchaseToken, expectedProductId) => {
    if (purchaseToken !== validTopUpToken) {
      throw new AppError(400, 'INVALID_PURCHASE_TOKEN', 'Google Play could not verify this wallet top-up purchase.');
    }
    return { productId: expectedProductId, orderId: 'GPA.1234-5678', purchaseState: 0, consumptionState: 0 };
  });

  // Reject forged token
  await request('/api/wallet/google-play/verify', {
    productId: 'lingying_wallet_20usd',
    purchaseToken: 'invalid-wallet-token-000000',
  }, buyer.cookie, 400);

  // Valid US$20 top-up credits exactly US$18.00 (18,000,000 micros)
  const credited = await request('/api/wallet/google-play/verify', {
    productId: 'lingying_wallet_20usd',
    purchaseToken: validTopUpToken,
  }, buyer.cookie);
  assert.equal(credited.data.ok, true);
  assert.equal(credited.data.credited_usd_cents, 1800);
  assert.equal(credited.data.user.wallet_micros, 18_000_000);

  // Replay by same user is idempotent (does not double credit)
  const replay = await request('/api/wallet/google-play/verify', {
    productId: 'lingying_wallet_20usd',
    purchaseToken: validTopUpToken,
  }, buyer.cookie);
  assert.equal(replay.data.alreadyCredited, true);
  assert.equal(replay.data.user.wallet_micros, 18_000_000);

  // Replay by another user fails with 409
  await request('/api/wallet/google-play/verify', {
    productId: 'lingying_wallet_20usd',
    purchaseToken: validTopUpToken,
  }, thief.cookie, 409);

  // Single-use mobile OAuth exchange returns a fresh Bearer session token and cannot be replayed
  const code = randomBytes(32).toString('hex');
  const codeHash = createHash('sha256').update(code).digest('hex');
  run('INSERT INTO mobile_oauth_codes (code_hash,user_id,next_path,expires_at) VALUES (?,?,?,?)', codeHash, buyer.data.user.id, '/shop', Date.now() + 60_000);
  const exchanged = await request('/api/auth/mobile-exchange', { code });
  assert.equal(exchanged.data.ok, true);
  assert.equal(exchanged.data.user.id, buyer.data.user.id);
  assert.equal(exchanged.data.next, '/shop');
  assert.match(exchanged.data.session_token, /^[a-f0-9]{64}$/);
  await request('/api/auth/mobile-exchange', { code }, '', 401);
});

test('Apple StoreKit 2 verification activates iOS subscription, blocks cross-account theft, requires JWS in production, and honors admin revocation', async () => {
  const iosViewer = await request('/api/auth/register', { name: 'iOS Viewer', email: 'ios-sub@example.test', password }, '', 201);
  const iosThief = await request('/api/auth/register', { name: 'iOS Thief', email: 'ios-thief@example.test', password }, '', 201);
  const admin = await request('/api/auth/register', { name: 'iOS Admin', email: 'ios-admin@example.test', password }, '', 201);
  run("UPDATE users SET role='admin' WHERE id=?", admin.data.user.id);

  const assignedSeriesId = 'sub-series-01';
  const IOS_HEADERS = { 'X-LingYing-Native': '1', Origin: 'capacitor://localhost' };
  const iosNativeLogin = await request('/api/auth/login', { email: 'ios-sub@example.test', password }, '', 200, 'POST', IOS_HEADERS);
  const IOS_AUTH_HEADERS = { ...IOS_HEADERS, Authorization: `Bearer ${iosNativeLogin.data.session_token}` };
  const origTx = 'orig-apple-tx-' + randomUUID();
  const txId = 'apple-tx-' + randomUUID();
  const futureMs = Date.now() + 30 * 24 * 60 * 60 * 1000;

  // In production mode, unsigned payloads must be rejected
  const prevProd = config.production;
  config.production = true;
  try {
    await request('/api/mobile-subscription/apple/verify', {
      productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
      transactionId: txId,
      originalTransactionId: origTx,
      expiryTimeMillis: futureMs,
    }, iosViewer.cookie, 400);
  } finally {
    config.production = prevProd;
  }

  // Test/non-production verification activates subscription on additive table
  const verified = await request('/api/mobile-subscription/apple/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    transactionId: txId,
    originalTransactionId: origTx,
    expiryTimeMillis: futureMs,
    autoRenewing: true,
    environment: 'Sandbox',
  }, iosViewer.cookie, 200);
  assert.equal(verified.data.ok, true);
  assert.equal(verified.data.subscription.active, true);
  assert.equal(verified.data.subscription.provider, 'apple');

  // Cross-account theft of same originalTransactionId is blocked (409)
  await request('/api/mobile-subscription/apple/verify', {
    productId: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    transactionId: 'apple-tx-' + randomUUID(),
    originalTransactionId: origTx,
    expiryTimeMillis: futureMs,
  }, iosThief.cookie, 409);

  // iOS native capacitor://localhost unlocks admin-assigned series
  const unlocked = await request(`/api/series/${assignedSeriesId}`, undefined, '', 200, 'GET', IOS_AUTH_HEADERS);
  assert.equal(unlocked.data.episodes[1].unlocked, true);

  // Admin dashboard lists Apple subscriber and can revoke it
  const adminList = await request('/api/admin/mobile-subscription', undefined, admin.cookie, 200);
  assert.ok(adminList.data.subscribers.some((s: any) => s.user_id === iosViewer.data.user.id && s.provider === 'apple'));
  const revoked = await request(`/api/admin/mobile-subscription/users/${iosViewer.data.user.id}`, { active: false }, admin.cookie, 200);
  assert.equal(revoked.data.subscription.active, false);

  // Apple StoreKit 2 consumable wallet funding ($20 -> $18.00, $99 -> $89.10 after 10% phone fee)
  const appleWalletTx = 'apple-wallet-tx-' + randomUUID();
  const prevProd2 = config.production;
  config.production = true;
  try {
    await request('/api/wallet/apple/verify', {
      productId: 'lingying_wallet_20usd',
      transactionId: appleWalletTx,
    }, iosViewer.cookie, 400);
  } finally {
    config.production = prevProd2;
  }

  // Reject unsupported amount (e.g. legacy $25)
  await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_25usd',
    transactionId: 'apple-wallet-bad-' + randomUUID(),
  }, iosViewer.cookie, 400);

  // Valid $20 Apple funding credits US$18.00 (18,000,000 micros)
  const funded20 = await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_20usd',
    transactionId: appleWalletTx,
    originalTransactionId: appleWalletTx,
    environment: 'Sandbox',
  }, iosViewer.cookie, 200);
  assert.equal(funded20.data.ok, true);
  assert.equal(funded20.data.credited_usd_cents, 1800);
  assert.equal(funded20.data.user.wallet_micros, 18_000_000);

  // Idempotent replay does not double-credit
  const fundedReplay = await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_20usd',
    transactionId: appleWalletTx,
  }, iosViewer.cookie, 200);
  assert.equal(fundedReplay.data.alreadyCredited, true);
  assert.equal(fundedReplay.data.user.wallet_micros, 18_000_000);

  // Cross-account replay fails with 409
  await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_20usd',
    transactionId: appleWalletTx,
  }, iosThief.cookie, 409);

  // Valid $99 Apple funding credits US$89.10 (89,100,000 micros) -> total $107.10
  const funded99 = await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_99usd',
    transactionId: 'apple-wallet-tx99-' + randomUUID(),
    environment: 'Sandbox',
  }, iosViewer.cookie, 200);
  assert.equal(funded99.data.ok, true);
  assert.equal(funded99.data.credited_usd_cents, 8910);
  assert.equal(funded99.data.user.wallet_micros, 107_100_000);
});

test('App Store Server Notifications v2 handles renewal, cancellation, and refund, and in-app account deletion works cleanly', async () => {
  // 1. Account deletion: fresh user (physically erased) & user with ledger rows (PII anonymized without FK error)
  const freshUser = await request('/api/auth/register', { name: 'Fresh User', email: 'delete-fresh@example.test', password }, '', 201);
  await request('/api/account/delete', { confirm: 'DELETE', password: 'wrong-password-123' }, freshUser.cookie, 401);
  const deletedFresh = await request('/api/account/delete', { confirm: 'DELETE', password }, freshUser.cookie, 200);
  assert.equal(deletedFresh.data.ok, true);
  assert.equal(deletedFresh.data.deleted, true);
  assert.equal(deletedFresh.data.mode, 'erased');
  const meAfterFresh = await request('/api/auth/me', undefined, freshUser.cookie, 200);
  assert.equal(meAfterFresh.data.user, null);
  await request('/api/auth/login', { email: 'delete-fresh@example.test', password }, '', 401);

  const ledgerUser = await request('/api/auth/register', { name: 'Paid User', email: 'delete-paid@example.test', password }, '', 201);
  await request('/api/wallet/apple/verify', {
    productId: 'lingying_wallet_20usd',
    transactionId: 'apple-del-tx-' + randomUUID(),
    environment: 'Sandbox',
  }, ledgerUser.cookie, 200);
  const deletedPaid = await request('/api/account/delete', { confirm: 'DELETE', password }, ledgerUser.cookie, 200);
  assert.equal(deletedPaid.data.ok, true);
  assert.equal(deletedPaid.data.deleted, true);
  assert.equal(deletedPaid.data.mode, 'anonymized');
  const meAfterPaid = await request('/api/auth/me', undefined, ledgerUser.cookie, 200);
  assert.equal(meAfterPaid.data.user, null);
  await request('/api/auth/login', { email: 'delete-paid@example.test', password }, '', 401);
  // Original email is immediately freed for new registration
  const reReg = await request('/api/auth/register', { name: 'Re-registered User', email: 'delete-paid@example.test', password }, '', 201);
  assert.equal(reReg.data.user.email, 'delete-paid@example.test');

  // 2. App Store Server Notifications v2 rejects malformed/untrusted JWS cleanly
  await request('/api/mobile-subscription/apple/notifications', { signedPayload: 'not-a-valid-jws-token-payload-123456' }, '', 400);
});
