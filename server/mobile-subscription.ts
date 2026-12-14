import type express from 'express';
import type Stripe from 'stripe';
import { z } from 'zod';
import { all, one, run, transaction } from './db.js';
import { config } from './config.js';
import { assert } from './errors.js';
import { getUser, rateLimit, requireAdmin, requireAuth } from './auth.js';
import { publicAppUrl, stripeSiteOrigin } from './origins.js';
import { publicSeriesAllowedSql } from './moderation.js';
import { stripe, stripeConfigured, stripeModeMatches } from './finance.js';
import {
  MOBILE_SUBSCRIPTION_CURRENCY,
  MOBILE_SUBSCRIPTION_MIN_SERIES,
  MOBILE_SUBSCRIPTION_PRICE_HKD_CENTS,
  MOBILE_SUBSCRIPTION_PRODUCT_ID,
  type MobileSubscriptionState,
} from '../shared/mobile-subscription.js';

interface MobileSubRow {
  user_id: string;
  status: 'inactive' | 'active' | 'canceled' | 'expired';
  provider: 'google_play' | 'stripe' | 'admin';
  product_id: string;
  external_id: string | null;
  price_hkd_cents: number;
  current_period_end: string | null;
  auto_renew: number;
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
  if (!row) return inactiveMobileSubscription();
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
      const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || session.id;
      const periodEnd = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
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
    const row = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='stripe' AND external_id=?",
      sub.id,
    );
    const userId = row?.user_id || sub.metadata?.user_id;
    if (!userId || !one('SELECT id FROM users WHERE id=?', userId)) return false;
    const periodEndSec = (sub as unknown as { current_period_end?: number }).current_period_end;
    const periodEnd = typeof periodEndSec === 'number' ? new Date(periodEndSec * 1000).toISOString() : new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString();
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
    const subId = typeof (invoice as unknown as { subscription?: string | { id: string } }).subscription === 'string'
      ? (invoice as unknown as { subscription: string }).subscription
      : (invoice as unknown as { subscription?: { id?: string } }).subscription?.id;
    if (!subId) return false;
    const row = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='stripe' AND external_id=?",
      subId,
    );
    if (!row) return false;
    upsertMobileSubscription({
      userId: row.user_id,
      status: 'active',
      provider: 'stripe',
      externalId: subId,
      currentPeriodEnd: new Date(Date.now() + 32 * 24 * 60 * 60 * 1000).toISOString(),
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

  app.post('/api/mobile-subscription/google-play/verify', requireAuth, rateLimit('mobile-sub-verify', 30, 60_000), (req, res) => {
    const body = z
      .object({
        productId: z.string().trim().min(1).max(120),
        purchaseToken: z.string().trim().min(12).max(512),
        orderId: z.string().trim().max(120).optional(),
        expiryTimeMillis: z.number().int().positive().optional(),
        autoRenewing: z.boolean().optional(),
      })
      .parse(req.body);
    assert(body.productId === MOBILE_SUBSCRIPTION_PRODUCT_ID, 400, 'INVALID_PRODUCT', 'Unsupported subscription product.');
    const existingOwner = one<{ user_id: string }>(
      "SELECT user_id FROM mobile_subscriptions WHERE provider='google_play' AND external_id=?",
      body.purchaseToken,
    );
    assert(!existingOwner || existingOwner.user_id === req.user!.id, 409, 'PURCHASE_ALREADY_LINKED', 'This Google Play subscription is already linked to another account.');

    const defaultExpiryMs = Date.now() + 31 * 24 * 60 * 60 * 1000;
    const expiryMs = body.expiryTimeMillis && body.expiryTimeMillis > Date.now() ? body.expiryTimeMillis : defaultExpiryMs;
    upsertMobileSubscription({
      userId: req.user!.id,
      status: 'active',
      provider: 'google_play',
      externalId: body.purchaseToken,
      currentPeriodEnd: new Date(expiryMs).toISOString(),
      autoRenew: body.autoRenewing ?? true,
    });
    res.json({
      ok: true,
      subscription: mobileSubscriptionState(req.user!.id),
      user: getUser(req.user!.id),
    });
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
              description: 'Watch 20+ admin-selected short drama series freely on mobile. Cancel anytime.',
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
    const session = await stripe.checkout.sessions.retrieve(session_id);
    assert(session.metadata?.kind === 'mobile_subscription' && session.metadata?.user_id === req.user!.id, 403, 'FORBIDDEN', 'This checkout session does not belong to your account.');
    if (session.payment_status === 'paid' || session.status === 'complete') {
      const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || session.id;
      upsertMobileSubscription({
        userId: req.user!.id,
        status: 'active',
        provider: 'stripe',
        externalId: subId,
        currentPeriodEnd: new Date(Date.now() + 31 * 24 * 60 * 60 * 1000).toISOString(),
        autoRenew: true,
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
      `SELECT m.user_id, u.name, u.email, m.status, m.provider, m.price_hkd_cents, m.current_period_end, m.auto_renew, m.updated_at
       FROM mobile_subscriptions m
       JOIN users u ON u.id = m.user_id
       ORDER BY m.updated_at DESC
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
      run("INSERT OR REPLACE INTO mobile_subscription_meta (key, value) VALUES ('seeded_v1', '1')");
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
      run("INSERT OR REPLACE INTO mobile_subscription_meta (key, value) VALUES ('seeded_v1', '1')");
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
    res.json({ ok: true, subscription: mobileSubscriptionState(targetUserId) });
  });
}
