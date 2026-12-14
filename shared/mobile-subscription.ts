export const MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS = 8800;
export const MOBILE_SUBSCRIPTION_CURRENCY = 'HKD' as const;
export const MOBILE_SUBSCRIPTION_PRODUCT_ID = 'lingying_mobile_monthly_88hkd';
export const MOBILE_SUBSCRIPTION_MIN_SERIES = 20;
export const MOBILE_APP_BUNDLE_ID = 'com.hknovaxrproduction.lingying';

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
CREATE INDEX IF NOT EXISTS mobile_sub_series_created ON mobile_subscription_series(created_at);
CREATE INDEX IF NOT EXISTS mobile_subs_status ON mobile_subscriptions(status, current_period_end);
CREATE INDEX IF NOT EXISTS mobile_subs_external ON mobile_subscriptions(provider, external_id);
CREATE INDEX IF NOT EXISTS mobile_sub_apple_orig_tx ON mobile_subscription_apple(original_transaction_id);
`;
