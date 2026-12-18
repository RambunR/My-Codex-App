import crypto, { X509Certificate } from 'node:crypto';
import type express from 'express';
import { compactVerify, decodeProtectedHeader, importX509 } from 'jose';
import type Stripe from 'stripe';
import { z } from 'zod';
import { all, one, run, transaction } from './db.js';
import { config } from './config.js';
import { AppError, assert } from './errors.js';
import { getUser, rateLimit, requireAdmin, requireAuth } from './auth.js';
import { publicAppUrl, stripeSiteOrigin } from './origins.js';
import { publicSeriesAllowedSql } from './moderation.js';
import { addLedger, stripe, stripeConfigured, stripeModeMatches } from './finance.js';
import { accountIdColumn, accountTable, financeAccount } from './payment-state.js';
import {
  MOBILE_APP_BUNDLE_ID,
  MOBILE_SUBSCRIPTION_CURRENCY,
  MOBILE_SUBSCRIPTION_MIN_SERIES,
  MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
  MOBILE_SUBSCRIPTION_PRODUCT_ID,
  MOBILE_WALLET_FEE_PERCENT,
  MOBILE_WALLET_PACKAGES,
  findMobileWalletPackage,
  type MobileSubscriptionState,
} from '../shared/mobile-subscription.js';

interface MobileSubRow {
  user_id: string;
  status: 'inactive' | 'active' | 'canceled' | 'expired';
  provider: 'google_play' | 'apple' | 'stripe' | 'admin';
  product_id: string;
  external_id: string | null;
  price_hkd_cents: number;
  current_period_end: string | null;
  auto_renew: number;
  updated_at?: string;
}

interface AppleSubRow {
  user_id: string;
  status: 'inactive' | 'active' | 'canceled' | 'expired';
  product_id: string;
  original_transaction_id: string;
  latest_transaction_id: string;
  environment: string;
  price_hkd_cents: number;
  current_period_end: string | null;
  auto_renew: number;
  updated_at?: string;
}

function toPemCert(base64Der: string): string {
  const clean = base64Der.replace(/\s+/g, '');
  const lines = clean.match(/.{1,64}/g) || [];
  return `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----`;
}

async function verifyAppleJwsPayload(
  jws: string,
  requireAppleRoot: boolean,
): Promise<Record<string, unknown>> {
  let header: ReturnType<typeof decodeProtectedHeader>;
  try {
    header = decodeProtectedHeader(jws);
  } catch {
    throw new AppError(400, 'INVALID_APPLE_TRANSACTION', 'Invalid Apple signed payload header.');
  }
  assert(header.alg === 'ES256', 400, 'INVALID_APPLE_TRANSACTION', 'Unsupported Apple signing algorithm.');
  const x5c = header.x5c;
  assert(
    Array.isArray(x5c) && x5c.length >= 2 && x5c.length <= 5 && x5c.every(c => typeof c === 'string' && c.length > 0 && c.length < 8192),
    400,
    'INVALID_APPLE_TRANSACTION',
    'Apple certificate chain is missing or invalid.',
  );

  const pems = x5c.map(toPemCert);
  let certs: X509Certificate[];
  try {
    certs = pems.map(pem => new X509Certificate(pem));
  } catch {
    throw new AppError(400, 'INVALID_APPLE_TRANSACTION', 'Apple certificate chain could not be parsed.');
  }
  const now = Date.now();
  for (let i = 0; i < certs.length; i++) {
    const validFrom = Date.parse(certs[i].validFrom);
    const validTo = Date.parse(certs[i].validTo);
    assert(Number.isFinite(validFrom) && Number.isFinite(validTo) && now >= validFrom && now <= validTo, 400, 'INVALID_APPLE_TRANSACTION', 'Apple signing certificate is outside its validity window.');
    if (i + 1 < certs.length) {
      assert(certs[i].verify(certs[i + 1].publicKey), 400, 'INVALID_APPLE_TRANSACTION', 'Apple certificate chain verification failed.');
    }
  }
  const root = certs[certs.length - 1];
  assert(root.verify(root.publicKey), 400, 'INVALID_APPLE_TRANSACTION', 'Apple root certificate is not self-signed.');
  if (requireAppleRoot) {
    assert(
      root.subject.includes('Apple Root CA') && root.issuer.includes('Apple Root CA') && root.subject.includes('Apple Inc.'),
      400,
      'INVALID_APPLE_TRANSACTION',
      'Transaction is not anchored to Apple Root CA.',
    );
  }

  let payloadBytes: Uint8Array;
  try {
    const leafKey = await importX509(pems[0], 'ES256');
    const verified = await compactVerify(jws, leafKey, { algorithms: ['ES256'] });
    payloadBytes = verified.payload;
  } catch {
    throw new AppError(400, 'INVALID_APPLE_TRANSACTION', 'Apple signature verification failed.');
  }

  try {
    return JSON.parse(Buffer.from(payloadBytes).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new AppError(400, 'INVALID_APPLE_TRANSACTION', 'Apple signed payload is invalid JSON.');
  }
}

async function verifyAppleSignedTransaction(
  jws: string,
  requireAppleRoot: boolean,
  expectedProductId: string = MOBILE_SUBSCRIPTION_PRODUCT_ID,
  allowRevoked = false,
): Promise<{
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  bundleId: string;
  expiresDate?: number;
  revocationDate?: number;
  environment: string;
}> {
  const payload = await verifyAppleJwsPayload(jws, requireAppleRoot);

  const transactionId = typeof payload.transactionId === 'string' || typeof payload.transactionId === 'number' ? String(payload.transactionId) : '';
  const originalTransactionId = typeof payload.originalTransactionId === 'string' || typeof payload.originalTransactionId === 'number' ? String(payload.originalTransactionId) : '';
  const productId = typeof payload.productId === 'string' ? payload.productId : '';
  const bundleId = typeof payload.bundleId === 'string' ? payload.bundleId : '';
  const environment = typeof payload.environment === 'string' ? payload.environment : 'Production';
  const expiresDate = typeof payload.expiresDate === 'number' && Number.isFinite(payload.expiresDate) ? payload.expiresDate : undefined;
  const revocationDate = typeof payload.revocationDate === 'number' && Number.isFinite(payload.revocationDate) ? payload.revocationDate : undefined;

  assert(transactionId && originalTransactionId, 400, 'INVALID_APPLE_TRANSACTION', 'Apple transaction identifiers are missing.');
  assert(bundleId === MOBILE_APP_BUNDLE_ID, 400, 'INVALID_BUNDLE', 'Transaction does not match this app.');
  assert(productId === expectedProductId, 400, 'INVALID_PRODUCT', 'Unsupported App Store product.');
  if (!allowRevoked) {
    assert(!revocationDate, 403, 'SUBSCRIPTION_REVOKED', 'This App Store purchase was refunded or revoked.');
  }
  if (requireAppleRoot) {
    assert(environment === 'Production' || environment === 'Sandbox', 400, 'INVALID_APPLE_TRANSACTION', 'Unsupported App Store environment.');
  }
  return { transactionId, originalTransactionId, productId, bundleId, expiresDate, revocationDate, environment };
}

function rowToState(row: {
  status: 'inactive' | 'active' | 'canceled' | 'expired';
  provider: 'google_play' | 'apple' | 'stripe' | 'admin';
  product_id: string;
  price_hkd_cents: number;
  current_period_end: string | null;
  auto_renew: number;
}): MobileSubscriptionState {
  const periodEndMs = row.current_period_end ? Date.parse(row.current_period_end) : null;
  const expired = periodEndMs !== null && Number.isFinite(periodEndMs) && periodEndMs <= Date.now();
  const active = row.status === 'active' && !expired;
  return {
    active,
    status: expired && row.status === 'active' ? 'expired' : row.status,
    provider: row.provider,
    product_id: row.product_id || MOBILE_SUBSCRIPTION_PRODUCT_ID,
    price_hkd_cents: row.price_hkd_cents || MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
    current_period_end: row.current_period_end,
    auto_renew: row.auto_renew === 1 && active,
  };
}

export interface VerifiedGooglePlaySubscription {
  productId: string;
  status: 'active' | 'canceled' | 'expired';
  currentPeriodEnd: string;
  autoRenew: boolean;
  acknowledged: boolean;
  obfuscatedExternalAccountId?: string;
}

export interface VerifiedGooglePlayProductPurchase {
  productId: string;
  orderId?: string;
  purchaseState: number; // 0 = Purchased
  consumptionState: number; // 0 = Yet to be consumed, 1 = Consumed
}

type GooglePlayVerifier = (purchaseToken: string, expectedProductId: string) => Promise<VerifiedGooglePlaySubscription>;
type GooglePlayProductVerifier = (purchaseToken: string, expectedProductId: string) => Promise<VerifiedGooglePlayProductPurchase>;
let customGooglePlayVerifier: GooglePlayVerifier | null = null;
let customGooglePlayProductVerifier: GooglePlayProductVerifier | null = null;
let cachedGoogleAccessToken: { token: string; expiresAtMs: number; clientEmail: string } | null = null;

/** Unit-test hooks to inject deterministic Google Play API verifiers without live network calls. */
export function setGooglePlayVerifierForTest(verifier: GooglePlayVerifier | null) {
  customGooglePlayVerifier = verifier;
}
export function setGooglePlayProductVerifierForTest(verifier: GooglePlayProductVerifier | null) {
  customGooglePlayProductVerifier = verifier;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function getGooglePlayAccessToken(): Promise<string> {
  const raw = config.googlePlayServiceAccountJson.trim();
  assert(raw, 503, 'PLAY_BILLING_UNAVAILABLE', 'Google Play subscription verification is not configured on the server.');
  let creds: { client_email?: string; private_key?: string; token_uri?: string };
  try {
    creds = JSON.parse(raw);
  } catch {
    throw new AppError(503, 'PLAY_BILLING_UNAVAILABLE', 'Google Play verification credentials are invalid.');
  }
  assert(
    typeof creds.client_email === 'string' && creds.client_email.includes('@') && typeof creds.private_key === 'string' && creds.private_key.includes('PRIVATE KEY'),
    503,
    'PLAY_BILLING_UNAVAILABLE',
    'Google Play verification credentials are incomplete.',
  );

  const nowMs = Date.now();
  if (cachedGoogleAccessToken && cachedGoogleAccessToken.clientEmail === creds.client_email && cachedGoogleAccessToken.expiresAtMs > nowMs + 60_000) {
    return cachedGoogleAccessToken.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    }),
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(creds.private_key));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    await tokenRes.body?.cancel();
    throw new AppError(502, 'PLAY_VERIFY_FAILED', 'Could not authenticate with Google Play Developer API.');
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  assert(typeof tokenJson.access_token === 'string' && tokenJson.access_token.length > 0, 502, 'PLAY_VERIFY_FAILED', 'Google Play token response was invalid.');
  cachedGoogleAccessToken = {
    token: tokenJson.access_token,
    expiresAtMs: nowMs + Math.max(300, Number(tokenJson.expires_in || 3600) - 120) * 1000,
    clientEmail: creds.client_email,
  };
  return tokenJson.access_token;
}

async function verifyGooglePlaySubscriptionLive(purchaseToken: string, expectedProductId: string): Promise<VerifiedGooglePlaySubscription> {
  if (customGooglePlayVerifier) {
    return customGooglePlayVerifier(purchaseToken, expectedProductId);
  }
  const accessToken = await getGooglePlayAccessToken();
  const pkg = encodeURIComponent(config.googlePlayPackageName || 'com.hknovaxrproduction.lingying');
  const tok = encodeURIComponent(purchaseToken);
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptionsv2/tokens/${tok}`;
  const resp = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 404 || resp.status === 400 || resp.status === 410) {
    await resp.body?.cancel();
    throw new AppError(400, 'INVALID_PURCHASE_TOKEN', 'Google Play could not verify this subscription purchase token.');
  }
  if (!resp.ok) {
    await resp.body?.cancel();
    throw new AppError(502, 'PLAY_VERIFY_FAILED', 'Google Play subscription verification temporarily failed.');
  }
  const payload = (await resp.json()) as {
    subscriptionState?: string;
    acknowledgementState?: string;
    externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
    lineItems?: Array<{
      productId?: string;
      expiryTime?: string;
      autoRenewingPlan?: { autoRenewEnabled?: boolean };
    }>;
  };
  const lineItem = (payload.lineItems || []).find(item => item.productId === expectedProductId);
  assert(lineItem && typeof lineItem.expiryTime === 'string', 400, 'INVALID_PRODUCT', 'Google Play purchase does not match LingYing Mobile Pass.');
  const expiryMs = Date.parse(lineItem.expiryTime);
  assert(Number.isFinite(expiryMs), 502, 'PLAY_VERIFY_FAILED', 'Google Play returned an invalid subscription expiry.');

  const state = payload.subscriptionState || '';
  const acknowledged = payload.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED';
  const autoRenew = lineItem.autoRenewingPlan?.autoRenewEnabled === true;

  let status: 'active' | 'canceled' | 'expired' = 'expired';
  if (
    (state === 'SUBSCRIPTION_STATE_ACTIVE' || state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD') &&
    expiryMs > Date.now()
  ) {
    status = 'active';
  } else if (state === 'SUBSCRIPTION_STATE_CANCELED') {
    status = expiryMs > Date.now() ? 'active' : 'canceled';
  } else {
    status = 'expired';
  }

  // Server-side acknowledgement fallback so Google Play never auto-refunds after 3 days.
  if (!acknowledged && status === 'active') {
    const ackUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptions/${encodeURIComponent(expectedProductId)}/tokens/${tok}:acknowledge`;
    await fetch(ackUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(r => r.body?.cancel())
      .catch(() => {});
  }

  return {
    productId: expectedProductId,
    status,
    currentPeriodEnd: new Date(expiryMs).toISOString(),
    autoRenew: autoRenew && status === 'active',
    acknowledged: true,
    obfuscatedExternalAccountId: payload.externalAccountIdentifiers?.obfuscatedExternalAccountId,
  };
}

async function verifyGooglePlayProductLive(purchaseToken: string, expectedProductId: string): Promise<VerifiedGooglePlayProductPurchase> {
  if (customGooglePlayProductVerifier) {
    return customGooglePlayProductVerifier(purchaseToken, expectedProductId);
  }
  const accessToken = await getGooglePlayAccessToken();
  const pkg = encodeURIComponent(config.googlePlayPackageName || 'com.hknovaxrproduction.lingying');
  const prod = encodeURIComponent(expectedProductId);
  const tok = encodeURIComponent(purchaseToken);
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/products/${prod}/tokens/${tok}`;
  const resp = await fetch(url, {
    method: 'GET',
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 404 || resp.status === 400 || resp.status === 410) {
    await resp.body?.cancel();
    throw new AppError(400, 'INVALID_PURCHASE_TOKEN', 'Google Play could not verify this wallet top-up purchase.');
  }
  if (!resp.ok) {
    await resp.body?.cancel();
    throw new AppError(502, 'PLAY_VERIFY_FAILED', 'Google Play purchase verification temporarily failed.');
  }
  const payload = (await resp.json()) as {
    purchaseState?: number;
    consumptionState?: number;
    orderId?: string;
  };
  const purchaseState = typeof payload.purchaseState === 'number' ? payload.purchaseState : -1;
  const consumptionState = typeof payload.consumptionState === 'number' ? payload.consumptionState : 0;

  // Server-side consume fallback so the user can buy this top-up package again even if the client disconnects.
  if (purchaseState === 0 && consumptionState === 0) {
    const consumeUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/products/${prod}/tokens/${tok}:consume`;
    await fetch(consumeUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then(r => r.body?.cancel())
      .catch(() => {});
  }

  return {
    productId: expectedProductId,
    orderId: payload.orderId,
    purchaseState,
    consumptionState,
  };
}

function readStripeSubscriptionPeriodEnd(sub: Stripe.Subscription): string {
  const itemEnd = (sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined)?.current_period_end;
  const topEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
  const sec = typeof itemEnd === 'number' && itemEnd > 0 ? itemEnd : typeof topEnd === 'number' && topEnd > 0 ? topEnd : null;
  assert(sec !== null, 502, 'STRIPE_SUBSCRIPTION_INVALID', 'Stripe subscription did not include a billing period end.');
  return new Date(sec * 1000).toISOString();
}

export function inactiveMobileSubscription(): MobileSubscriptionState {
  return {
    active: false,
    status: 'inactive',
    provider: null,
    product_id: MOBILE_SUBSCRIPTION_PRODUCT_ID,
    price_hkd_cents: MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
    current_period_end: null,
    auto_renew: false,
  };
}

export function mobileSubscriptionState(userId: string): MobileSubscriptionState {
  const row = one<MobileSubRow>('SELECT * FROM mobile_subscriptions WHERE user_id=?', userId);
  const appleRow = one<AppleSubRow>('SELECT * FROM mobile_subscription_apple WHERE user_id=?', userId);
  const candidates: Array<{ state: MobileSubscriptionState; updatedAt: string }> = [];
  if (row) candidates.push({ state: rowToState(row), updatedAt: row.updated_at || '' });
  if (appleRow) {
    candidates.push({
      state: rowToState({
        status: appleRow.status,
        provider: 'apple',
        product_id: appleRow.product_id,
        price_hkd_cents: appleRow.price_hkd_cents,
        current_period_end: appleRow.current_period_end,
        auto_renew: appleRow.auto_renew,
      }),
      updatedAt: appleRow.updated_at || '',
    });
  }
  if (!candidates.length) return inactiveMobileSubscription();
  const activeCandidates = candidates.filter(c => c.state.active);
  if (activeCandidates.length === 1) return activeCandidates[0].state;
  if (activeCandidates.length > 1) {
    activeCandidates.sort((a, b) => (Date.parse(b.state.current_period_end || '') || 0) - (Date.parse(a.state.current_period_end || '') || 0));
    return activeCandidates[0].state;
  }
  candidates.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return candidates[0].state;
}

export function isSeriesInMobileSubscription(seriesId: string): boolean {
  return !!one('SELECT 1 FROM mobile_subscription_series WHERE series_id=?', seriesId);
}

export function hasMobileSubscriptionAccess(userId: string | undefined, seriesId: string): boolean {
  if (!userId) return false;
  return isSeriesInMobileSubscription(seriesId) && mobileSubscriptionState(userId).active;
}

/** One-time cleanup of earlier auto-seeded rows (added_by IS NULL) without touching admin-assigned series. */
export function ensureInitialMobileSubscriptionSelection(): number {
  const cleaned = one<{ value: string }>("SELECT value FROM mobile_subscription_meta WHERE key='cleared_auto_seed_v1'");
  if (cleaned?.value !== '1') {
    transaction(() => {
      run('DELETE FROM mobile_subscription_series WHERE added_by IS NULL');
      run("INSERT OR REPLACE INTO mobile_subscription_meta (key, value) VALUES ('cleared_auto_seed_v1', '1')");
    });
  }
  return Number(
    one<{ count: number }>(
      `SELECT COUNT(*) AS count FROM mobile_subscription_series ms JOIN series s ON s.id=ms.series_id WHERE s.status='published' AND ${publicSeriesAllowedSql('s')}`,
    )?.count || 0,
  );
}

function upsertMobileSubscription(params: {
  userId: string;
  status: 'active' | 'canceled' | 'expired' | 'inactive';
  provider: 'google_play' | 'stripe' | 'admin';
  externalId: string | null;
  currentPeriodEnd: string | null;
  autoRenew: boolean;
}) {
  run(
    `INSERT INTO mobile_subscriptions (user_id, status, provider, product_id, external_id, price_hkd_cents, current_period_end, auto_renew, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       status = excluded.status,
       provider = excluded.provider,
       product_id = excluded.product_id,
       external_id = COALESCE(excluded.external_id, mobile_subscriptions.external_id),
       price_hkd_cents = excluded.price_hkd_cents,
       current_period_end = excluded.current_period_end,
       auto_renew = excluded.auto_renew,
       updated_at = datetime('now')`,
    params.userId,
    params.status,
    params.provider,
    MOBILE_SUBSCRIPTION_PRODUCT_ID,
    params.externalId,
    MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
    params.currentPeriodEnd,
    params.autoRenew ? 1 : 0,
  );
}

export function handleMobileSubscriptionStripeWebhook(event: Stripe.Event): boolean {
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.kind !== 'mobile_subscription') return false;
    if (!stripeModeMatches(session.livemode)) return true;
    if (session.metadata?.site && session.metadata.site !== stripeSiteOrigin()) return true;
    const userId = session.metadata?.user_id;
    if (!userId || !one('SELECT id FROM users WHERE id=?', userId)) return true;
    if (session.payment_status === 'paid' || session.status === 'complete') {
      const subObj = typeof session.subscription === 'object' && session.subscription ? (session.subscription as Stripe.Subscription) : null;
      const subId = typeof session.subscription === 'string' ? session.subscription : subObj?.id || session.id;
      const periodEnd = subObj ? readStripeSubscriptionPeriodEnd(subObj) : new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
      upsertMobileSubscription({
        userId,
        status: 'active',
        provider: 'stripe',
        externalId: subId,
        currentPeriodEnd: periodEnd,
        autoRenew: true,
      });
    }
    return true;
  }

  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const sub = event.data.object as Stripe.Subscription;
    if (!stripeModeMatches(event.livemode)) return true;
    if (sub.metadata?.site && sub.metadata.site !== stripeSiteOrigin()) return true;
    const row = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='stripe' AND external_id=?",
      sub.id,
    );
    const userId = row?.user_id || sub.metadata?.user_id;
    if (!userId || !one('SELECT id FROM users WHERE id=?', userId)) return false;
    const periodEnd = readStripeSubscriptionPeriodEnd(sub);
    const isActive = event.type !== 'customer.subscription.deleted' && ['active', 'trialing'].includes(sub.status);
    upsertMobileSubscription({
      userId,
      status: isActive ? 'active' : sub.status === 'canceled' || event.type === 'customer.subscription.deleted' ? 'canceled' : 'expired',
      provider: 'stripe',
      externalId: sub.id,
      currentPeriodEnd: periodEnd,
      autoRenew: isActive && !sub.cancel_at_period_end,
    });
    return true;
  }

  if (event.type === 'invoice.paid') {
    const invoice = event.data.object as Stripe.Invoice;
    if (!stripeModeMatches(event.livemode)) return true;
    const subId = typeof (invoice as unknown as { subscription?: string | { id: string } }).subscription === 'string'
      ? (invoice as unknown as { subscription: string }).subscription
      : (invoice as unknown as { subscription?: { id?: string } }).subscription?.id;
    if (!subId) return false;
    const row = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='stripe' AND external_id=?",
      subId,
    );
    if (!row) return false;
    const lineEndSec = (invoice.lines?.data?.[0]?.period?.end as number | undefined);
    const periodEnd = typeof lineEndSec === 'number' && lineEndSec > 0
      ? new Date(lineEndSec * 1000).toISOString()
      : new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
    upsertMobileSubscription({
      userId: row.user_id,
      status: 'active',
      provider: 'stripe',
      externalId: subId,
      currentPeriodEnd: periodEnd,
      autoRenew: true,
    });
    return true;
  }

  return false;
}

export function registerMobileSubscription(
  app: express.Express,
  deps: { catalogSelect: string; serializeSeries: (s: Record<string, any>, userId?: string, privateView?: boolean) => Record<string, any> },
) {
  app.get('/api/mobile-subscription', (req, res) => {
    ensureInitialMobileSubscriptionSelection();
    const rows = all(
      `${deps.catalogSelect}
       JOIN mobile_subscription_series ms ON ms.series_id = s.id
       WHERE s.status='published' AND ${publicSeriesAllowedSql('s')}
       ORDER BY ms.created_at DESC, s.views DESC`,
    );
    res.json({
      month: new Date().toISOString().slice(0, 7),
      plan: {
        product_id: MOBILE_SUBSCRIPTION_PRODUCT_ID,
        price_hkd_cents: MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
        currency: MOBILE_SUBSCRIPTION_CURRENCY,
        interval: 'month',
        min_series: MOBILE_SUBSCRIPTION_MIN_SERIES,
      },
      subscription: req.user ? mobileSubscriptionState(req.user.id) : inactiveMobileSubscription(),
      included_count: rows.length,
      series: rows.map(row => deps.serializeSeries(row, req.user?.id)),
    });
  });

  app.post('/api/mobile-subscription/google-play/verify', requireAuth, rateLimit('mobile-sub-verify', 30, 60_000), async (req, res) => {
    const body = z
      .object({
        productId: z.string().trim().min(1).max(120),
        purchaseToken: z.string().trim().min(12).max(512),
        orderId: z.string().trim().max(120).optional(),
      })
      .parse(req.body);
    assert(body.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID, 400, 'INVALID_PRODUCT', 'Unsupported subscription product.');
    const existingOwner = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='google_play' AND external_id=?",
      body.purchaseToken,
    );
    assert(!existingOwner || existingOwner.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This Google Play subscription is already linked to another account.');

    // Always verify server-side with Google Play Developer API; never trust client expiry or status.
    const verified = await verifyGooglePlaySubscriptionLive(body.purchaseToken, MOBILE_SUBSCRIPTION_PRODUCT_ID);
    assert(verified.status === 'active', 402, 'SUBSCRIPTION_NOT_ACTIVE', 'This Google Play subscription is no longer active.');

    upsertMobileSubscription({
      userId: req.user!.id,
      status: verified.status,
      provider: 'google_play',
      externalId: body.purchaseToken,
      currentPeriodEnd: verified.currentPeriodEnd,
      autoRenew: verified.autoRenew,
    });
    res.json({
      ok: true,
      subscription: mobileSubscriptionState(req.user!.id),
      user: getUser(req.user!.id),
    });
  });

  // App Store Server Notifications v2 webhook (Production & Sandbox) to sync renewals, cancellations & refunds.
  app.post('/api/mobile-subscription/apple/notifications', rateLimit('apple-assn', 120, 60_000), async (req, res) => {
    const body = z
      .object({
        signedPayload: z.string().trim().min(20).max(65_536),
      })
      .parse(req.body);
    const outer = await verifyAppleJwsPayload(body.signedPayload, config.production);
    const notificationType = typeof outer.notificationType === 'string' ? outer.notificationType : '';
    const subtype = typeof outer.subtype === 'string' ? outer.subtype : '';
    if (notificationType === 'TEST') {
      res.json({ ok: true, notificationType: 'TEST' });
      return;
    }

    const data = (outer.data && typeof outer.data === 'object' ? outer.data : {}) as Record<string, unknown>;
    const outerBundleId = typeof data.bundleId === 'string' ? data.bundleId : '';
    if (outerBundleId && outerBundleId !== MOBILE_APP_BUNDLE_ID) {
      res.json({ ok: true, ignored: true });
      return;
    }

    const signedTx = typeof data.signedTransactionInfo === 'string' ? data.signedTransactionInfo : '';
    if (!signedTx) {
      res.json({ ok: true, ignored: true, notificationType });
      return;
    }

    let tx: Awaited<ReturnType<typeof verifyAppleSignedTransaction>>;
    try {
      tx = await verifyAppleSignedTransaction(signedTx, config.production, MOBILE_SUBSCRIPTION_PRODUCT_ID, true);
    } catch (caught) {
      if (caught instanceof AppError && caught.code === 'INVALID_PRODUCT') {
        res.json({ ok: true, ignored: true, notificationType });
        return;
      }
      throw caught;
    }

    let renewalAutoRenew: number | undefined;
    if (typeof data.signedRenewalInfo === 'string' && data.signedRenewalInfo.length > 20) {
      const renewal = await verifyAppleJwsPayload(data.signedRenewalInfo, config.production);
      if (renewal.autoRenewStatus === 0 || renewal.autoRenewStatus === 1) {
        renewalAutoRenew = renewal.autoRenewStatus;
      }
    }

    const existing = one<AppleSubRow>(
      'SELECT * FROM mobile_subscription_apple WHERE original_transaction_id=?',
      tx.originalTransactionId,
    );
    if (!existing) {
      res.json({ ok: true, ignored: true, notificationType });
      return;
    }

    const nowIso = new Date().toISOString();
    let nextStatus: AppleSubRow['status'] = existing.status;
    let nextPeriodEnd = tx.expiresDate ? new Date(tx.expiresDate).toISOString() : existing.current_period_end;
    let nextAutoRenew = renewalAutoRenew !== undefined ? renewalAutoRenew : existing.auto_renew;

    if (notificationType === 'REFUND' || notificationType === 'REVOKE' || tx.revocationDate) {
      nextStatus = 'canceled';
      nextAutoRenew = 0;
      nextPeriodEnd = nowIso;
    } else if (notificationType === 'EXPIRED' || notificationType === 'GRACE_PERIOD_EXPIRED') {
      nextStatus = 'expired';
      nextAutoRenew = 0;
    } else if (notificationType === 'DID_CHANGE_RENEWAL_STATUS') {
      if (subtype === 'AUTO_RENEW_DISABLED') nextAutoRenew = 0;
      else if (subtype === 'AUTO_RENEW_ENABLED') nextAutoRenew = 1;
    } else if (
      notificationType === 'SUBSCRIBED' ||
      notificationType === 'DID_RENEW' ||
      notificationType === 'OFFER_REDEEMED' ||
      notificationType === 'RENEWAL_EXTENDED' ||
      notificationType === 'RENEWAL_EXTENSION'
    ) {
      nextStatus = 'active';
      if (renewalAutoRenew === undefined) nextAutoRenew = 1;
    }

    run(
      `UPDATE mobile_subscription_apple
       SET status=?, latest_transaction_id=?, environment=?, current_period_end=?, auto_renew=?, updated_at=datetime('now')
       WHERE original_transaction_id=?`,
      nextStatus,
      tx.transactionId,
      tx.environment,
      nextPeriodEnd,
      nextAutoRenew,
      tx.originalTransactionId,
    );
    res.json({ ok: true, notificationType, subtype, status: nextStatus, auto_renew: nextAutoRenew === 1 });
  });

  app.get('/api/wallet/google-play/packages', (_req, res) => {
    res.json({
      fee_percent: MOBILE_WALLET_FEE_PERCENT,
      currency: 'USD',
      packages: MOBILE_WALLET_PACKAGES,
    });
  });

  app.get('/api/wallet/mobile/packages', (_req, res) => {
    res.json({
      fee_percent: MOBILE_WALLET_FEE_PERCENT,
      currency: 'USD',
      packages: MOBILE_WALLET_PACKAGES,
    });
  });

  app.post('/api/wallet/apple/verify', requireAuth, rateLimit('wallet-apple-verify', 30, 60_000), async (req, res) => {
    const body = z
      .object({
        productId: z.string().trim().min(1).max(120),
        transactionId: z.string().trim().min(1).max(120),
        originalTransactionId: z.string().trim().min(1).max(120).optional(),
        signedTransactionInfo: z.string().trim().min(20).max(16_384).optional(),
        environment: z.enum(['Production', 'Sandbox', 'Xcode']).optional(),
      })
      .parse(req.body);
    const pkg = findMobileWalletPackage(body.productId);
    assert(pkg, 400, 'INVALID_PRODUCT', 'Unsupported wallet funding package.');
    if (config.production) {
      assert(body.signedTransactionInfo, 400, 'INVALID_APPLE_TRANSACTION', 'Signed StoreKit 2 transaction proof is required.');
    }

    let txId = body.transactionId;
    let origTxId = body.originalTransactionId || body.transactionId;
    let environment = body.environment || 'Production';

    if (body.signedTransactionInfo) {
      const verified = await verifyAppleSignedTransaction(body.signedTransactionInfo, config.production, pkg.productId);
      assert(verified.transactionId === body.transactionId, 400, 'INVALID_APPLE_TRANSACTION', 'Apple transaction identifier does not match signed payload.');
      txId = verified.transactionId;
      origTxId = verified.originalTransactionId;
      environment = verified.environment as 'Production' | 'Sandbox' | 'Xcode';
    }

    const existing = one<{ user_id: string; net_usd_cents: number }>(
      'SELECT user_id, net_usd_cents FROM apple_wallet_topups WHERE transaction_id=?',
      txId,
    );
    if (existing) {
      assert(existing.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This App Store purchase was already credited to another account.');
      res.json({
        ok: true,
        alreadyCredited: true,
        gross_usd_cents: pkg.grossUsdCents,
        fee_usd_cents: pkg.feeUsdCents,
        credited_usd_cents: existing.net_usd_cents,
        fee_percent: MOBILE_WALLET_FEE_PERCENT,
        user: getUser(req.user!.id),
      });
      return;
    }

    const netMicros = pkg.netUsdCents * 10000;
    const grossLabel = `US$${(pkg.grossUsdCents / 100).toFixed(2)}`;
    const feeLabel = `US$${(pkg.feeUsdCents / 100).toFixed(2)}`;
    const netLabel = `US$${(pkg.netUsdCents / 100).toFixed(2)}`;

    const credited = transaction(() => {
      const dupe = one<{ user_id: string }>(
        'SELECT user_id FROM apple_wallet_topups WHERE transaction_id=?',
        txId,
      );
      if (dupe) {
        assert(dupe.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This App Store purchase was already credited to another account.');
        return false;
      }
      const acct = financeAccount(req.user!.id);
      assert(acct && acct.wallet_micros <= Number.MAX_SAFE_INTEGER - netMicros, 409, 'BALANCE_LIMIT', 'This credit would exceed the supported wallet balance.');
      run(
        'INSERT INTO apple_wallet_topups (transaction_id, user_id, product_id, original_transaction_id, environment, gross_usd_cents, fee_usd_cents, net_usd_cents) VALUES (?,?,?,?,?,?,?,?)',
        txId,
        req.user!.id,
        pkg.productId,
        origTxId,
        environment,
        pkg.grossUsdCents,
        pkg.feeUsdCents,
        pkg.netUsdCents,
      );
      run(`UPDATE ${accountTable()} SET wallet_micros=wallet_micros+? WHERE ${accountIdColumn()}=?`, netMicros, req.user!.id);
      addLedger(
        req.user!.id,
        'funding',
        netMicros,
        `apple-wallet:${txId.slice(0, 24)}`,
        `App Store Wallet Funding · ${grossLabel} (10% phone commission fee -${feeLabel} → credited ${netLabel})`,
      );
      return true;
    });

    res.json({
      ok: true,
      alreadyCredited: !credited,
      gross_usd_cents: pkg.grossUsdCents,
      fee_usd_cents: pkg.feeUsdCents,
      credited_usd_cents: pkg.netUsdCents,
      fee_percent: MOBILE_WALLET_FEE_PERCENT,
      user: getUser(req.user!.id),
    });
  });

  app.post('/api/wallet/google-play/verify', requireAuth, rateLimit('wallet-gp-verify', 30, 60_000), async (req, res) => {
    const body = z
      .object({
        productId: z.string().trim().min(1).max(120),
        purchaseToken: z.string().trim().min(12).max(512),
        orderId: z.string().trim().max(120).optional(),
      })
      .parse(req.body);
    const pkg = findMobileWalletPackage(body.productId);
    assert(pkg, 400, 'INVALID_PRODUCT', 'Unsupported wallet funding package.');

    const tokenHash = crypto.createHash('sha256').update(body.purchaseToken).digest('hex');
    const existing = one<{ user_id: string; net_usd_cents: number }>(
      'SELECT user_id, net_usd_cents FROM google_play_wallet_topups WHERE purchase_token_hash=?',
      tokenHash,
    );
    if (existing) {
      assert(existing.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This Google Play purchase was already credited to another account.');
      res.json({
        ok: true,
        alreadyCredited: true,
        credited_usd_cents: existing.net_usd_cents,
        fee_percent: MOBILE_WALLET_FEE_PERCENT,
        user: getUser(req.user!.id),
      });
      return;
    }

    const verified = await verifyGooglePlayProductLive(body.purchaseToken, pkg.productId);
    assert(verified.purchaseState === 0, 402, 'PURCHASE_NOT_COMPLETED', 'This Google Play purchase is not completed.');

    const netMicros = pkg.netUsdCents * 10000;
    const grossLabel = `US$${(pkg.grossUsdCents / 100).toFixed(2)}`;
    const feeLabel = `US$${(pkg.feeUsdCents / 100).toFixed(2)}`;
    const netLabel = `US$${(pkg.netUsdCents / 100).toFixed(2)}`;

    const credited = transaction(() => {
      const dupe = one<{ user_id: string }>(
        'SELECT user_id FROM google_play_wallet_topups WHERE purchase_token_hash=?',
        tokenHash,
      );
      if (dupe) {
        assert(dupe.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This Google Play purchase was already credited to another account.');
        return false;
      }
      const acct = financeAccount(req.user!.id);
      assert(acct && acct.wallet_micros <= Number.MAX_SAFE_INTEGER - netMicros, 409, 'BALANCE_LIMIT', 'This credit would exceed the supported wallet balance.');
      run(
        'INSERT INTO google_play_wallet_topups (purchase_token_hash, user_id, product_id, order_id, gross_usd_cents, fee_usd_cents, net_usd_cents) VALUES (?,?,?,?,?,?,?)',
        tokenHash,
        req.user!.id,
        pkg.productId,
        verified.orderId || body.orderId || null,
        pkg.grossUsdCents,
        pkg.feeUsdCents,
        pkg.netUsdCents,
      );
      run(`UPDATE ${accountTable()} SET wallet_micros=wallet_micros+? WHERE ${accountIdColumn()}=?`, netMicros, req.user!.id);
      addLedger(
        req.user!.id,
        'funding',
        netMicros,
        `gp-wallet:${tokenHash.slice(0, 16)}`,
        `Google Play Wallet Top-Up · ${grossLabel} (10% LingYingDrama app fee -${feeLabel} → credited ${netLabel})`,
      );
      return true;
    });

    res.json({
      ok: true,
      alreadyCredited: !credited,
      gross_usd_cents: pkg.grossUsdCents,
      fee_usd_cents: pkg.feeUsdCents,
      credited_usd_cents: pkg.netUsdCents,
      fee_percent: MOBILE_WALLET_FEE_PERCENT,
      user: getUser(req.user!.id),
    });
  });

  // Google Play Real-Time Developer Notifications (Pub/Sub push webhook) to sync renewals, cancellations & revocations.
  app.post('/api/mobile-subscription/google-play/rtdn', rateLimit('mobile-sub-rtdn', 120, 60_000), async (req, res) => {
    if (config.googlePlayRtdnToken) {
      const supplied = Buffer.from(String(req.query.token || ''), 'utf8');
      const expected = Buffer.from(config.googlePlayRtdnToken, 'utf8');
      assert(supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected), 403, 'FORBIDDEN', 'Invalid RTDN token.');
    }
    const envelope = z
      .object({
        message: z.object({ data: z.string().min(4).max(32_768) }),
      })
      .parse(req.body);
    let notification: {
      packageName?: string;
      subscriptionNotification?: { subscriptionId?: string; purchaseToken?: string; notificationType?: number };
    };
    try {
      notification = JSON.parse(Buffer.from(envelope.message.data, 'base64').toString('utf8'));
    } catch {
      throw new AppError(400, 'INVALID_RTDN', 'Invalid RTDN payload.');
    }
    const expectedPkg = config.googlePlayPackageName || 'com.hknovaxrproduction.lingying';
    if (notification.packageName && notification.packageName !== expectedPkg) {
      res.json({ ok: true, ignored: true });
      return;
    }
    const subNotif = notification.subscriptionNotification;
    if (!subNotif?.purchaseToken || (subNotif.subscriptionId && subNotif.subscriptionId !== MOBILE_SUBSCRIPTION_PRODUCT_ID)) {
      res.json({ ok: true, ignored: true });
      return;
    }

    const verified = await verifyGooglePlaySubscriptionLive(subNotif.purchaseToken, MOBILE_SUBSCRIPTION_PRODUCT_ID);
    const existing = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='google_play' AND external_id=?",
      subNotif.purchaseToken,
    );
    const candidateUserId = existing?.user_id || (verified.obfuscatedExternalAccountId && one('SELECT id FROM users WHERE id=?', verified.obfuscatedExternalAccountId) ? verified.obfuscatedExternalAccountId : null);
    if (!candidateUserId) {
      res.json({ ok: true, ignored: true });
      return;
    }
    upsertMobileSubscription({
      userId: candidateUserId,
      status: verified.status,
      provider: 'google_play',
      externalId: subNotif.purchaseToken,
      currentPeriodEnd: verified.currentPeriodEnd,
      autoRenew: verified.autoRenew,
    });
    res.json({ ok: true, status: verified.status, current_period_end: verified.currentPeriodEnd });
  });

  app.post('/api/mobile-subscription/apple/verify', requireAuth, rateLimit('mobile-sub-verify', 30, 60_000), async (req, res) => {
    const body = z
      .object({
        productId: z.string().trim().min(1).max(120),
        transactionId: z.string().trim().min(1).max(120),
        originalTransactionId: z.string().trim().min(1).max(120),
        signedTransactionInfo: z.string().trim().min(20).max(16_384).optional(),
        expiryTimeMillis: z.number().int().positive().optional(),
        autoRenewing: z.boolean().optional(),
        environment: z.enum(['Production', 'Sandbox', 'Xcode']).optional(),
      })
      .parse(req.body);
    assert(body.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID, 400, 'INVALID_PRODUCT', 'Unsupported subscription product.');
    if (config.production) {
      assert(body.signedTransactionInfo, 400, 'INVALID_APPLE_TRANSACTION', 'Signed StoreKit 2 transaction proof is required.');
    }

    let originalTxId = body.originalTransactionId;
    let latestTxId = body.transactionId;
    let expiryMs = body.expiryTimeMillis;
    let environment = body.environment || 'Production';

    if (body.signedTransactionInfo) {
      const verified = await verifyAppleSignedTransaction(body.signedTransactionInfo, config.production);
      assert(
        verified.transactionId === body.transactionId && verified.originalTransactionId === body.originalTransactionId,
        400,
        'INVALID_APPLE_TRANSACTION',
        'Apple transaction identifiers do not match signed payload.',
      );
      originalTxId = verified.originalTransactionId;
      latestTxId = verified.transactionId;
      if (verified.expiresDate) expiryMs = verified.expiresDate;
      environment = verified.environment as 'Production' | 'Sandbox' | 'Xcode';
    }

    const defaultExpiryMs = Date.now() + 31 * 24 * 60 * 60 * 1000;
    if (expiryMs !== undefined) {
      assert(expiryMs > Date.now(), 400, 'SUBSCRIPTION_EXPIRED', 'This App Store subscription has already expired.');
    }
    const effectiveExpiryIso = new Date(expiryMs && expiryMs > Date.now() ? expiryMs : defaultExpiryMs).toISOString();

    transaction(() => {
      const existingOwner = one<{ user_id: string }>(
        'SELECT user_id FROM mobile_subscription_apple WHERE original_transaction_id=?',
        originalTxId,
      );
      assert(!existingOwner || existingOwner.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This App Store subscription is already linked to another account.');
      run(
        `INSERT INTO mobile_subscription_apple (user_id, status, product_id, original_transaction_id, latest_transaction_id, environment, price_hkd_cents, current_period_end, auto_renew, updated_at)
         VALUES (?, 'active', ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id) DO UPDATE SET
           status = 'active',
           product_id = excluded.product_id,
           original_transaction_id = excluded.original_transaction_id,
           latest_transaction_id = excluded.latest_transaction_id,
           environment = excluded.environment,
           price_hkd_cents = excluded.price_hkd_cents,
           current_period_end = excluded.current_period_end,
           auto_renew = excluded.auto_renew,
           updated_at = datetime('now')`,
        req.user!.id,
        MOBILE_SUBSCRIPTION_PRODUCT_ID,
        originalTxId,
        latestTxId,
        environment,
        MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
        effectiveExpiryIso,
        body.autoRenewing ?? true ? 1 : 0,
      );
    });

    res.json({
      ok: true,
      subscription: mobileSubscriptionState(req.user!.id),
      user: getUser(req.user!.id),
    });
  });

  // App Store Server Notifications v2 webhook (Production & Sandbox) to sync renewals, cancellations & refunds.
  app.post('/api/mobile-subscription/apple/notifications', rateLimit('apple-assn', 120, 60_000), async (req, res) => {
    const body = z
      .object({
        signedPayload: z.string().trim().min(20).max(65_536),
      })
      .parse(req.body);
    const outer = await verifyAppleJwsPayload(body.signedPayload, config.production);
    const notificationType = typeof outer.notificationType === 'string' ? outer.notificationType : '';
    const subtype = typeof outer.subtype === 'string' ? outer.subtype : '';
    if (notificationType === 'TEST') {
      res.json({ ok: true, notificationType: 'TEST' });
      return;
    }

    const data = (outer.data && typeof outer.data === 'object' ? outer.data : {}) as Record<string, unknown>;
    const outerBundleId = typeof data.bundleId === 'string' ? data.bundleId : '';
    if (outerBundleId && outerBundleId !== MOBILE_APP_BUNDLE_ID) {
      res.json({ ok: true, ignored: true });
      return;
    }

    const signedTx = typeof data.signedTransactionInfo === 'string' ? data.signedTransactionInfo : '';
    if (!signedTx) {
      res.json({ ok: true, ignored: true, notificationType });
      return;
    }

    let tx: Awaited<ReturnType<typeof verifyAppleSignedTransaction>>;
    try {
      tx = await verifyAppleSignedTransaction(signedTx, config.production, MOBILE_SUBSCRIPTION_PRODUCT_ID, true);
    } catch (caught) {
      if (caught instanceof AppError && caught.code === 'INVALID_PRODUCT') {
        res.json({ ok: true, ignored: true, notificationType });
        return;
      }
      throw caught;
    }

    let renewalAutoRenew: number | undefined;
    if (typeof data.signedRenewalInfo === 'string' && data.signedRenewalInfo.length > 20) {
      const renewal = await verifyAppleJwsPayload(data.signedRenewalInfo, config.production);
      if (renewal.autoRenewStatus === 0 || renewal.autoRenewStatus === 1) {
        renewalAutoRenew = renewal.autoRenewStatus;
      }
    }

    const existing = one<AppleSubRow>(
      'SELECT * FROM mobile_subscription_apple WHERE original_transaction_id=?',
      tx.originalTransactionId,
    );
    if (!existing) {
      res.json({ ok: true, ignored: true, notificationType });
      return;
    }

    const nowIso = new Date().toISOString();
    let nextStatus: AppleSubRow['status'] = existing.status;
    let nextPeriodEnd = tx.expiresDate ? new Date(tx.expiresDate).toISOString() : existing.current_period_end;
    let nextAutoRenew = renewalAutoRenew !== undefined ? renewalAutoRenew : existing.auto_renew;

    if (notificationType === 'REFUND' || notificationType === 'REVOKE' || tx.revocationDate) {
      nextStatus = 'canceled';
      nextAutoRenew = 0;
      nextPeriodEnd = nowIso;
    } else if (notificationType === 'EXPIRED' || notificationType === 'GRACE_PERIOD_EXPIRED') {
      nextStatus = 'expired';
      nextAutoRenew = 0;
    } else if (notificationType === 'DID_CHANGE_RENEWAL_STATUS') {
      if (subtype === 'AUTO_RENEW_DISABLED') nextAutoRenew = 0;
      else if (subtype === 'AUTO_RENEW_ENABLED') nextAutoRenew = 1;
    } else if (
      notificationType === 'SUBSCRIBED' ||
      notificationType === 'DID_RENEW' ||
      notificationType === 'OFFER_REDEEMED' ||
      notificationType === 'RENEWAL_EXTENDED' ||
      notificationType === 'RENEWAL_EXTENSION'
    ) {
      nextStatus = 'active';
      if (renewalAutoRenew === undefined) nextAutoRenew = 1;
    }

    run(
      `UPDATE mobile_subscription_apple
       SET status=?, latest_transaction_id=?, environment=?, current_period_end=?, auto_renew=?, updated_at=datetime('now')
       WHERE original_transaction_id=?`,
      nextStatus,
      tx.transactionId,
      tx.environment,
      nextPeriodEnd,
      nextAutoRenew,
      tx.originalTransactionId,
    );
    res.json({ ok: true, notificationType, subtype, status: nextStatus, auto_renew: nextAutoRenew === 1 });
  });

  app.post('/api/mobile-subscription/checkout', requireAuth, rateLimit('mobile-sub-checkout', 20, 60_000), async (req, res) => {
    const current = mobileSubscriptionState(req.user!.id);
    if (current.active) {
      res.json({ alreadyActive: true, subscription: current, user: getUser(req.user!.id) });
      return;
    }

    if (config.payments === 'demo') {
      upsertMobileSubscription({
        userId: req.user!.id,
        status: 'active',
        provider: 'stripe',
        externalId: `demo-sub-${req.user!.id}`,
        currentPeriodEnd: new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString(),
        autoRenew: true,
      });
      res.json({ activated: true, demo: true, subscription: mobileSubscriptionState(req.user!.id), user: getUser(req.user!.id) });
      return;
    }

    assert(config.payments === 'stripe' && stripe && stripeConfigured(), 503, 'PAYMENTS_UNAVAILABLE', 'Online subscription checkout is currently unavailable.');
    const origin = publicAppUrl();
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: req.user!.email,
      line_items: [
        {
          price_data: {
            currency: 'hkd',
            unit_amount: MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
            recurring: { interval: 'month' },
            product_data: {
              name: 'LingYing Mobile Pass (HK$88 / month)',
              description: 'Watch up to 20 monthly curated short drama series freely inside the LingYing mobile app. Cancel anytime.',
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        kind: 'mobile_subscription',
        user_id: req.user!.id,
        product_id: MOBILE_SUBSCRIPTION_PRODUCT_ID,
        site: stripeSiteOrigin(),
      },
      subscription_data: {
        metadata: {
          kind: 'mobile_subscription',
          user_id: req.user!.id,
          product_id: MOBILE_SUBSCRIPTION_PRODUCT_ID,
          site: stripeSiteOrigin(),
        },
      },
      success_url: `${origin}/mobile-pass?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/mobile-pass?checkout=cancelled`,
    });
    res.json({ url: session.url, sessionId: session.id });
  });

  app.post('/api/mobile-subscription/reconcile', requireAuth, rateLimit('mobile-sub-reconcile', 30, 60_000), async (req, res) => {
    const { session_id } = z.object({ session_id: z.string().trim().min(5).max(200) }).parse(req.body);
    assert(stripe && stripeConfigured(), 503, 'PAYMENTS_UNAVAILABLE', 'Stripe is not configured.');
    const session = await stripe.checkout.sessions.retrieve(session_id, { expand: ['subscription'] });
    assert(stripeModeMatches(session.livemode), 403, 'FORBIDDEN', 'Stripe payment mode mismatch.');
    assert(!session.metadata?.site || session.metadata.site === stripeSiteOrigin(), 403, 'FORBIDDEN', 'Checkout session origin mismatch.');
    assert(session.metadata?.kind === 'mobile_subscription' && session.metadata?.user_id === req.user!.id, 403, 'FORBIDDEN', 'This checkout session does not belong to your account.');
    if (session.payment_status === 'paid' || session.status === 'complete') {
      const subObj = typeof session.subscription === 'object' && session.subscription
        ? (session.subscription as Stripe.Subscription)
        : typeof session.subscription === 'string'
          ? await stripe.subscriptions.retrieve(session.subscription)
          : null;
      assert(subObj, 400, 'STRIPE_SUBSCRIPTION_MISSING', 'No active subscription was attached to this checkout session.');
      const periodEnd = readStripeSubscriptionPeriodEnd(subObj);
      const isActive = ['active', 'trialing'].includes(subObj.status);
      upsertMobileSubscription({
        userId: req.user!.id,
        status: isActive ? 'active' : 'canceled',
        provider: 'stripe',
        externalId: subObj.id,
        currentPeriodEnd: periodEnd,
        autoRenew: isActive && !subObj.cancel_at_period_end,
      });
    }
    res.json({
      active: mobileSubscriptionState(req.user!.id).active,
      subscription: mobileSubscriptionState(req.user!.id),
      user: getUser(req.user!.id),
    });
  });

  app.get('/api/admin/mobile-subscription', requireAdmin, (req, res) => {
    ensureInitialMobileSubscriptionSelection();
    const q = String(req.query.q || '').trim().toLowerCase();
    const filter = String(req.query.filter || 'all');
    const rows = all(
      `${deps.catalogSelect}
       WHERE s.status='published' AND ${publicSeriesAllowedSql('s')}
       ORDER BY
         CASE WHEN EXISTS (SELECT 1 FROM mobile_subscription_series ms WHERE ms.series_id=s.id) THEN 0 ELSE 1 END ASC,
         s.views DESC,
         s.created_at DESC`,
    );
    const allSeries = rows.map(row => deps.serializeSeries(row, req.user?.id));
    const selectedCount = allSeries.filter(item => item.mobile_subscription_free).length;
    const filtered = allSeries.filter(item => {
      if (filter === 'included' && !item.mobile_subscription_free) return false;
      if (filter === 'excluded' && item.mobile_subscription_free) return false;
      if (q) {
        const hay = `${item.title} ${item.creator_name} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const subscribers = all<{
      user_id: string;
      name: string;
      email: string;
      status: string;
      provider: string;
      price_hkd_cents: number;
      current_period_end: string | null;
      auto_renew: number;
      updated_at: string;
    }>(
      `SELECT * FROM (
         SELECT m.user_id, u.name, u.email, m.status, m.provider, m.price_hkd_cents, m.current_period_end, m.auto_renew, m.updated_at
         FROM mobile_subscriptions m
         JOIN users u ON u.id = m.user_id
         UNION ALL
         SELECT a.user_id, u.name, u.email, a.status, 'apple' AS provider, a.price_hkd_cents, a.current_period_end, a.auto_renew, a.updated_at
         FROM mobile_subscription_apple a
         JOIN users u ON u.id = a.user_id
       )
       ORDER BY updated_at DESC
       LIMIT 100`,
    );
    const activeSubscribers = subscribers.filter(
      s => s.status === 'active' && (!s.current_period_end || Date.parse(s.current_period_end) > Date.now()),
    ).length;

    res.json({
      min_series: MOBILE_SUBSCRIPTION_MIN_SERIES,
      price_hkd_cents: MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
      product_id: MOBILE_SUBSCRIPTION_PRODUCT_ID,
      selected_count: selectedCount,
      total_published: allSeries.length,
      meets_minimum: selectedCount >= MOBILE_SUBSCRIPTION_MIN_SERIES,
      active_subscribers: activeSubscribers,
      series: filtered,
      subscribers,
    });
  });

  app.put('/api/admin/mobile-subscription/series/:id', requireAdmin, (req, res) => {
    const seriesId = String(req.params.id || '');
    const { included } = z.object({ included: z.boolean() }).parse(req.body);
    const exists = one('SELECT id FROM series WHERE id=?', seriesId);
    assert(exists, 404, 'NOT_FOUND', 'Series not found.');
    transaction(() => {
      run("INSERT OR REPLACE INTO mobile_subscription_meta (key, value) VALUES ('cleared_auto_seed_v1', '1')");
      if (included) {
        run(
          "INSERT INTO mobile_subscription_series (series_id, added_by, created_at) VALUES (?, ?, datetime('now')) ON CONFLICT(series_id) DO NOTHING",
          seriesId,
          req.user!.id,
        );
      } else {
        run('DELETE FROM mobile_subscription_series WHERE series_id=?', seriesId);
      }
    });
    const selectedCount = Number(
      one<{ count: number }>(
        `SELECT COUNT(*) AS count FROM mobile_subscription_series ms JOIN series s ON s.id=ms.series_id WHERE s.status='published' AND ${publicSeriesAllowedSql('s')}`,
      )?.count || 0,
    );
    res.json({
      ok: true,
      series_id: seriesId,
      included,
      selected_count: selectedCount,
      meets_minimum: selectedCount >= MOBILE_SUBSCRIPTION_MIN_SERIES,
    });
  });

  app.put('/api/admin/mobile-subscription/series', requireAdmin, (req, res) => {
    const { series_ids } = z.object({ series_ids: z.array(z.string().min(1).max(120)).max(500) }).parse(req.body);
    const uniqueIds = [...new Set(series_ids)];
    transaction(() => {
      run("INSERT OR REPLACE INTO mobile_subscription_meta (key, value) VALUES ('cleared_auto_seed_v1', '1')");
      run('DELETE FROM mobile_subscription_series');
      for (const sid of uniqueIds) {
        if (one('SELECT id FROM series WHERE id=?', sid)) {
          run('INSERT OR IGNORE INTO mobile_subscription_series (series_id, added_by) VALUES (?, ?)', sid, req.user!.id);
        }
      }
    });
    const selectedCount = Number(
      one<{ count: number }>(
        `SELECT COUNT(*) AS count FROM mobile_subscription_series ms JOIN series s ON s.id=ms.series_id WHERE s.status='published' AND ${publicSeriesAllowedSql('s')}`,
      )?.count || 0,
    );
    res.json({
      ok: true,
      selected_count: selectedCount,
      meets_minimum: selectedCount >= MOBILE_SUBSCRIPTION_MIN_SERIES,
    });
  });

  app.post('/api/admin/mobile-subscription/users/:id', requireAdmin, (req, res) => {
    const targetUserId = String(req.params.id || '');
    const { active, days } = z.object({ active: z.boolean(), days: z.number().int().min(1).max(365).optional() }).parse(req.body);
    assert(one('SELECT id FROM users WHERE id=?', targetUserId), 404, 'NOT_FOUND', 'User not found.');
    upsertMobileSubscription({
      userId: targetUserId,
      status: active ? 'active' : 'canceled',
      provider: 'admin',
      externalId: `admin:${req.user!.id}`,
      currentPeriodEnd: active ? new Date(Date.now() + (days ?? 30) * 24 * 60 * 60 * 1000).toISOString() : new Date().toISOString(),
      autoRenew: false,
    });
    if (!active) {
      run("UPDATE mobile_subscription_apple SET status='canceled', auto_renew=0, current_period_end=?, updated_at=datetime('now') WHERE user_id=?", new Date().toISOString(), targetUserId);
    }
    res.json({ ok: true, subscription: mobileSubscriptionState(targetUserId) });
  });
}
