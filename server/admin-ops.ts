import type { Application } from 'express';
import { z } from 'zod';
import type { AdminUserRow, AdminUsersPage } from '../shared/content-reports-schema.js';
import { getUser, requireAdmin } from './auth.js';
import { all, one } from './db.js';
import { assert } from './errors.js';
import { purchaseTable, usingTestPaymentState } from './payment-state.js';
import { stripeTestPayments } from './finance.js';
import { WITHDRAWAL_TERMS_SQL } from './withdrawal-terms.js';

const usersQuery = z.object({
  q: z.string().trim().max(120).optional().default(''),
  role: z.enum(['all', 'viewer', 'publisher', 'admin']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

const dateIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Use YYYY-MM-DD dates.');

const exportQuery = z.object({
  from: dateIso.optional(),
  to: dateIso.optional(),
});

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, char => `\\${char}`);
}

/** Neutralize spreadsheet formula prefixes and format strictly per RFC 4180. */
export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

function dateBounds(column: string, from?: string, to?: string): { sql: string; params: string[] } {
  const clauses: string[] = [];
  const params: string[] = [];
  if (from) {
    clauses.push(`${column} >= ?`);
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    clauses.push(`${column} <= ?`);
    params.push(`${to} 23:59:59`);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export function registerAdminOps(app: Application) {
  app.get('/api/admin/users', requireAdmin, (req, res) => {
    const { q, role, page, limit } = usersQuery.parse(req.query);
    const testMode = usingTestPaymentState();
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      conditions.push("(u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
      params.push(pattern, pattern);
    }
    if (role !== 'all') {
      if (testMode) {
        if (role === 'admin') {
          conditions.push("u.role='admin'");
        } else if (role === 'publisher') {
          conditions.push("u.role<>'admin' AND (u.role='publisher' OR EXISTS(SELECT 1 FROM test_accounts t WHERE t.user_id=u.id AND t.publisher_active=1))");
        } else {
          conditions.push("u.role='viewer' AND NOT EXISTS(SELECT 1 FROM test_accounts t WHERE t.user_id=u.id AND t.publisher_active=1)");
        }
      } else {
        conditions.push('u.role=?');
        params.push(role);
      }
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = Number(one<{ n: number }>(`SELECT COUNT(*) AS n FROM users u ${where}`, ...params)?.n || 0);
    const offset = (page - 1) * limit;
    const rows = all<{
      id: string;
      name: string;
      email: string;
      role: 'viewer' | 'publisher' | 'admin';
      publisher_active: number;
      quota_bytes: number;
      used_bytes: number;
      created_at: string;
    }>(
      `SELECT u.id,u.name,u.email,u.role,u.publisher_active,u.quota_bytes,u.used_bytes,u.created_at
      FROM users u ${where}
      ORDER BY u.created_at DESC, u.rowid DESC
      LIMIT ? OFFSET ?`,
      ...params,
      limit,
      offset,
    );
    const users: AdminUserRow[] = rows.map(user => {
      const current = testMode
        ? { ...user, role: getUser(user.id)!.role, publisher_active: getUser(user.id)!.publisher_active }
        : user;
      return { ...current, storage_unlimited: current.role === 'admin' };
    });
    const payload: AdminUsersPage = {
      users,
      total,
      page,
      limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    };
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(payload);
  });

  app.get('/api/admin/export/summary', requireAdmin, (_req, res) => {
    const testMode = usingTestPaymentState();
    const liabilities = testMode
      ? one<{ wallet_micros: number; earnings_micros: number }>('SELECT COALESCE(SUM(wallet_micros),0) AS wallet_micros,COALESCE(SUM(earnings_micros),0) AS earnings_micros FROM test_accounts')!
      : one<{ wallet_micros: number; earnings_micros: number }>('SELECT COALESCE(SUM(wallet_micros),0) AS wallet_micros,COALESCE(SUM(earnings_micros),0) AS earnings_micros FROM users')!;
    const sales = one<{ count: number; gross_micros: number; creator_micros: number; platform_micros: number }>(
      `SELECT COUNT(*) AS count,COALESCE(SUM(price_micros),0) AS gross_micros,COALESCE(SUM(creator_micros),0) AS creator_micros,COALESCE(SUM(platform_micros),0) AS platform_micros FROM ${purchaseTable()}`,
    )!;
    const openReports = Number(one<{ n: number }>("SELECT COUNT(*) AS n FROM content_reports WHERE status='open'")?.n || 0);
    const openRiskCases = Number(one<{ n: number }>("SELECT COUNT(*) AS n FROM payment_risk_cases WHERE status='open'")?.n || 0);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      generated_at: new Date().toISOString(),
      financial_mode: testMode ? 'test' : 'live',
      wallet_liability_micros: Number(liabilities.wallet_micros) || 0,
      creator_payable_micros: Number(liabilities.earnings_micros) || 0,
      sales: {
        count: Number(sales.count) || 0,
        gross_micros: Number(sales.gross_micros) || 0,
        creator_micros: Number(sales.creator_micros) || 0,
        platform_micros: Number(sales.platform_micros) || 0,
      },
      open_reports: openReports,
      open_risk_cases: openRiskCases,
    });
  });

  app.get('/api/admin/export/:kind', requireAdmin, (req, res) => {
    const kind = z.enum(['users', 'storage-requests', 'withdrawals', 'sales']).parse(req.params.kind);
    const { from, to } = exportQuery.parse(req.query);
    if (from && to) assert(from <= to, 400, 'VALIDATION', 'Start date must be on or before end date.');

    let csv = '';
    if (kind === 'users') {
      const bounds = dateBounds('created_at', from, to);
      const rows = all<{
        id: string;
        name: string;
        email: string;
        role: string;
        publisher_active: number;
        used_bytes: number;
        quota_bytes: number;
        created_at: string;
      }>(`SELECT id,name,email,role,publisher_active,used_bytes,quota_bytes,created_at FROM users ${bounds.sql} ORDER BY created_at DESC LIMIT 10000`, ...bounds.params);
      csv = buildCsv(
        ['id', 'name', 'email', 'role', 'publisher_active', 'used_bytes', 'quota_bytes', 'created_at'],
        rows.map(r => [r.id, r.name, r.email, r.role, r.publisher_active, r.used_bytes, r.quota_bytes, r.created_at]),
      );
    } else if (kind === 'storage-requests') {
      const bounds = dateBounds('r.created_at', from, to);
      const rows = all<{
        id: string;
        name: string;
        email: string;
        requested_gb: number;
        status: string;
        reason: string;
        created_at: string;
      }>(`SELECT r.id,u.name,u.email,r.requested_gb,r.status,r.reason,r.created_at FROM storage_requests r JOIN users u ON u.id=r.user_id ${bounds.sql} ORDER BY r.created_at DESC LIMIT 10000`, ...bounds.params);
      csv = buildCsv(
        ['id', 'name', 'email', 'requested_gb', 'status', 'reason', 'created_at'],
        rows.map(r => [r.id, r.name, r.email, r.requested_gb, r.status, r.reason, r.created_at]),
      );
    } else if (kind === 'withdrawals') {
      const bounds = dateBounds('w.created_at', from, to);
      const rows = stripeTestPayments()
        ? []
        : all<{
            id: string;
            name: string;
            email: string;
            amount_micros: number;
            fee_micros: number;
            payout_micros: number;
            status: string;
            transfer_id: string | null;
            created_at: string;
          }>(
            `SELECT w.id,u.name,u.email,w.amount_micros,${WITHDRAWAL_TERMS_SQL},w.status,w.transfer_id,w.created_at
            FROM withdrawals w JOIN users u ON u.id=w.user_id LEFT JOIN withdrawal_terms wt ON wt.withdrawal_id=w.id
            ${bounds.sql} ORDER BY w.created_at DESC LIMIT 10000`,
            ...bounds.params,
          );
      csv = buildCsv(
        ['id', 'name', 'email', 'gross_usd', 'fee_usd', 'net_usd', 'status', 'transfer_id', 'created_at'],
        rows.map(r => [
          r.id,
          r.name,
          r.email,
          (r.amount_micros / 1_000_000).toFixed(2),
          ((r.fee_micros ?? 0) / 1_000_000).toFixed(2),
          ((r.payout_micros ?? r.amount_micros) / 1_000_000).toFixed(2),
          r.status,
          r.transfer_id || '',
          r.created_at,
        ]),
      );
    } else {
      const bounds = dateBounds('p.created_at', from, to);
      const rows = all<{
        id: string;
        buyer_email: string;
        series_title: string;
        episode_number: number;
        price_micros: number;
        creator_micros: number;
        platform_micros: number;
        created_at: string;
      }>(
        `SELECT p.id,u.email AS buyer_email,s.title AS series_title,e.number AS episode_number,
          p.price_micros,p.creator_micros,p.platform_micros,p.created_at
        FROM ${purchaseTable()} p
        JOIN users u ON u.id=p.user_id
        JOIN episodes e ON e.id=p.episode_id
        JOIN series s ON s.id=e.series_id
        ${bounds.sql}
        ORDER BY p.created_at DESC LIMIT 10000`,
        ...bounds.params,
      );
      csv = buildCsv(
        ['id', 'buyer_email', 'series_title', 'episode_number', 'gross_usd', 'creator_usd', 'platform_usd', 'created_at'],
        rows.map(r => [
          r.id,
          r.buyer_email,
          r.series_title,
          r.episode_number,
          (r.price_micros / 1_000_000).toFixed(6),
          (r.creator_micros / 1_000_000).toFixed(6),
          (r.platform_micros / 1_000_000).toFixed(6),
          r.created_at,
        ]),
      );
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lingying-${kind}.csv"`);
    res.send(csv);
  });
}
