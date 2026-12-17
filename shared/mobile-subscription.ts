export const MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS = 8800;
export const MOBILE_SUBSCRIPTION_CURRENCY = 'HKD' as const;
export const MOBILE_SUBSCRIPTION_PRODUCT_ID = 'lingying_mobile_monthly_88hkd';
export const MOBILE_SUBSCRIPTION_MIN_SERIES = 20;
export const MOBILE_APP_BUNDLE_ID = 'com.hknovaxrproduction.lingying';

export const MOBILE_WALLET_FEE_PERCENT = 10;

export interface MobileWalletPackage {
  productId: string;
  grossUsdCents: number;
  feeUsdCents: number;
  netUsdCents: number;
}

export const MOBILE_WALLET_PACKAGES: readonly MobileWalletPackage[] = [
  { productId: 'lingying_wallet_20usd', grossUsdCents: 2000, feeUsdCents: 200, netUsdCents: 1800 },
  { productId: 'lingying_wallet_50usd', grossUsdCents: 5000, feeUsdCents: 500, netUsdCents: 4500 },
  { productId: 'lingying_wallet_99usd', grossUsdCents: 9900, feeUsdCents: 990, netUsdCents: 8910 },
] as const;

export function findMobileWalletPackage(productId: string): MobileWalletPackage | undefined {
  return MOBILE_WALLET_PACKAGES.find(pkg => pkg.productId === productId);
}

export interface MobileSubscriptionState {
  active: boolean;
  status: 'inactive' | 'active' | 'canceled' | 'expired';
  provider: 'google_play' | 'apple' | 'stripe' | 'admin' | null;
  product_id: string;
  price_hkd_cents: number;
  current_period_end: string | null;
  auto_renew: boolean;
}

export const MOBILE_SUBSCRIPTION_SCHEMA = `
CREATE TABLE IF NOT EXISTS mobile_subscription_series (
 series_id TEXT PRIMARY KEY REFERENCES series(id) ON DELETE CASCADE,
 added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mobile_subscriptions (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'inactive' CHECK(status IN ('inactive','active','canceled','expired')),
 provider TEXT NOT NULL DEFAULT 'google_play' CHECK(provider IN ('google_play','stripe','admin')),
 product_id TEXT NOT NULL DEFAULT 'lingying_mobile_monthly_88hkd',
 external_id TEXT,
 price_hkd_cents INTEGER NOT NULL DEFAULT 8800 CHECK(price_hkd_cents > 0),
 current_period_end TEXT,
 auto_renew INTEGER NOT NULL DEFAULT 1 CHECK(auto_renew IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mobile_subscription_apple (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'inactive' CHECK(status IN ('inactive','active','canceled','expired')),
 product_id TEXT NOT NULL DEFAULT 'lingying_mobile_monthly_88hkd',
 original_transaction_id TEXT NOT NULL,
 latest_transaction_id TEXT NOT NULL,
 environment TEXT NOT NULL DEFAULT 'Production',
 price_hkd_cents INTEGER NOT NULL DEFAULT 8800 CHECK(price_hkd_cents > 0),
 current_period_end TEXT,
 auto_renew INTEGER NOT NULL DEFAULT 1 CHECK(auto_renew IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS mobile_subscription_meta (
 key TEXT PRIMARY KEY,
 value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mobile_oauth_codes (
 code_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 next_path TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS google_play_wallet_topups (
 purchase_token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 product_id TEXT NOT NULL,
 order_id TEXT,
 gross_usd_cents INTEGER NOT NULL CHECK(gross_usd_cents > 0),
 fee_usd_cents INTEGER NOT NULL CHECK(fee_usd_cents >= 0),
 net_usd_cents INTEGER NOT NULL CHECK(net_usd_cents > 0),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS apple_wallet_topups (
 transaction_id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 product_id TEXT NOT NULL,
 original_transaction_id TEXT NOT NULL,
 environment TEXT NOT NULL DEFAULT 'Production',
 gross_usd_cents INTEGER NOT NULL CHECK(gross_usd_cents > 0),
 fee_usd_cents INTEGER NOT NULL CHECK(fee_usd_cents >= 0),
 net_usd_cents INTEGER NOT NULL CHECK(net_usd_cents > 0),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS mobile_sub_series_created ON mobile_subscription_series(created_at);
CREATE INDEX IF NOT EXISTS mobile_subs_status ON mobile_subscriptions(status, current_period_end);
CREATE INDEX IF NOT EXISTS mobile_subs_external ON mobile_subscriptions(provider, external_id);
CREATE INDEX IF NOT EXISTS mobile_oauth_codes_expiry ON mobile_oauth_codes(expires_at);
CREATE INDEX IF NOT EXISTS gp_wallet_topups_user ON google_play_wallet_topups(user_id, created_at);
CREATE INDEX IF NOT EXISTS apple_wallet_topups_user ON apple_wallet_topups(user_id, created_at);
CREATE INDEX IF NOT EXISTS mobile_sub_apple_orig_tx ON mobile_subscription_apple(original_transaction_id);
`;
