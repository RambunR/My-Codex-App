import { randomUUID } from 'node:crypto';
import type { Application } from 'express';
import { z } from 'zod';
import {
  REPORT_REASONS,
  type AdminComment,
  type AdminCommentsPage,
  type AdminReport,
  type AdminReportsPage,
} from '../shared/content-reports-schema.js';
import { rateLimit, requireAdmin, requireAuth } from './auth.js';
import { all, one, run, transaction } from './db.js';
import { assert } from './errors.js';
import { publicSeriesAllowedSql } from './moderation.js';

const positiveInteger = z.string().regex(/^[1-9]\d{0,15}$/).transform(Number).pipe(z.int().positive());
const reportBody = z.strictObject({
  reason_code: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional().default(''),
});
const resolveBody = z.strictObject({
  action: z.enum(['resolve', 'dismiss']),
  note: z.string().trim().max(1000).optional().default(''),
  remove_comment: z.boolean().optional().default(false),
});
const deleteCommentBody = z.strictObject({
  reason: z.string().trim().min(3).max(500),
});
const reportsQuery = z.object({
  status: z.enum(['open', 'resolved', 'dismissed', 'all']).optional().default('open'),
  target_type: z.enum(['all', 'series', 'comment']).optional().default('all'),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
const commentsQuery = z.object({
  q: z.string().trim().max(120).optional().default(''),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

const publicSeries = `s.status='published' AND ${publicSeriesAllowedSql('s')}
  AND EXISTS (SELECT 1 FROM episodes e WHERE e.series_id=s.id)`;

function assertPublicSeries(seriesId: string) {
  assert(one(`SELECT 1 FROM series s WHERE s.id=? AND ${publicSeries}`, seriesId), 404, 'NOT_FOUND', 'Series not found.');
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, char => `\\${char}`);
}

export function registerContentReports(app: Application) {
  app.post('/api/series/:id/report', requireAuth, rateLimit('content-report', 20, 60_000), (req, res) => {
    const seriesId = String(req.params.id);
    const reporterId = req.user!.id;
    const { reason_code, details } = reportBody.parse(req.body);
    const id = transaction(() => {
      assertPublicSeries(seriesId);
      const existing = one<{ id: string }>(
        "SELECT id FROM content_reports WHERE target_type='series' AND series_id=? AND reporter_id=? AND status='open' LIMIT 1",
        seriesId,
        reporterId,
      );
      assert(!existing, 409, 'ALREADY_REPORTED', 'You already have an open report for this series.');
      const reportId = randomUUID();
      run(
        "INSERT INTO content_reports (id,target_type,series_id,comment_id,reporter_id,reason_code,details,status) VALUES (?,?,?,NULL,?,?,?,'open')",
        reportId,
        'series',
        seriesId,
        reporterId,
        reason_code,
        details,
      );
      return reportId;
    });
    res.status(201).json({ id, status: 'open' });
  });

  app.post('/api/series/:id/comments/:commentId/report', requireAuth, rateLimit('content-report', 20, 60_000), (req, res) => {
    const seriesId = String(req.params.id);
    const commentId = positiveInteger.parse(req.params.commentId);
    const reporterId = req.user!.id;
    const { reason_code, details } = reportBody.parse(req.body);
    const id = transaction(() => {
      assertPublicSeries(seriesId);
      const comment = one<{ author_id: string }>(
        'SELECT author_id FROM series_comments WHERE id=? AND series_id=?',
        commentId,
        seriesId,
      );
      assert(comment, 404, 'NOT_FOUND', 'Comment not found.');
      assert(comment.author_id !== reporterId, 400, 'OWN_COMMENT_REPORT', 'You cannot report your own comment.');
      const existing = one<{ id: string }>(
        "SELECT id FROM content_reports WHERE target_type='comment' AND comment_id=? AND reporter_id=? AND status='open' LIMIT 1",
        commentId,
        reporterId,
      );
      assert(!existing, 409, 'ALREADY_REPORTED', 'You already have an open report for this comment.');
      const reportId = randomUUID();
      run(
        "INSERT INTO content_reports (id,target_type,series_id,comment_id,reporter_id,reason_code,details,status) VALUES (?,?,?,?,?,?,?,'open')",
        reportId,
        'comment',
        seriesId,
        commentId,
        reporterId,
        reason_code,
        details,
      );
      return reportId;
    });
    res.status(201).json({ id, status: 'open' });
  });

  app.get('/api/admin/reports', requireAdmin, (req, res) => {
    const { status, target_type, page, limit } = reportsQuery.parse(req.query);
    const conditions: string[] = [];
    const params: unknown[] = [];
    if (status !== 'all') {
      conditions.push('r.status=?');
      params.push(status);
    }
    if (target_type !== 'all') {
      conditions.push('r.target_type=?');
      params.push(target_type);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = Number(one<{ n: number }>(`SELECT COUNT(*) AS n FROM content_reports r ${where}`, ...params)?.n || 0);
    const open_count = Number(one<{ n: number }>("SELECT COUNT(*) AS n FROM content_reports WHERE status='open'")?.n || 0);
    const offset = (page - 1) * limit;
    const reports = all<AdminReport>(
      `SELECT r.id,r.target_type,r.series_id,s.title AS series_title,s.language AS series_language,s.status AS series_status,
        r.comment_id,c.body AS comment_body,ca.name AS comment_author_name,
        r.reporter_id,rep.name AS reporter_name,rep.email AS reporter_email,
        r.reason_code,r.details,r.status,r.resolution_note,resv.name AS resolver_name,
        r.created_at,r.resolved_at
      FROM content_reports r
      JOIN series s ON s.id=r.series_id
      JOIN users rep ON rep.id=r.reporter_id
      LEFT JOIN series_comments c ON c.id=r.comment_id
      LEFT JOIN users ca ON ca.id=c.author_id
      LEFT JOIN users resv ON resv.id=r.resolver_id
      ${where}
      ORDER BY CASE WHEN r.status='open' THEN 0 ELSE 1 END, r.created_at DESC, r.rowid DESC
      LIMIT ? OFFSET ?`,
      ...params,
      limit,
      offset,
    );
    const payload: AdminReportsPage = {
      reports,
      total,
      open_count,
      page,
      limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    };
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(payload);
  });

  app.post('/api/admin/reports/:id/resolve', requireAdmin, (req, res) => {
    const reportId = String(req.params.id);
    const actorId = req.user!.id;
    const { action, note, remove_comment } = resolveBody.parse(req.body);
    const result = transaction(() => {
      const report = one<{
        id: string;
        target_type: string;
        series_id: string;
        comment_id: number | null;
        reason_code: string;
        status: string;
      }>('SELECT id,target_type,series_id,comment_id,reason_code,status FROM content_reports WHERE id=?', reportId);
      assert(report, 404, 'NOT_FOUND', 'Report not found.');
      assert(report.status === 'open', 409, 'ALREADY_RESOLVED', 'This report has already been reviewed.');
      const nextStatus = action === 'resolve' ? 'resolved' : 'dismissed';
      let comment_removed = false;
      if (action === 'resolve' && remove_comment && report.target_type === 'comment' && report.comment_id !== null) {
        const comment = one<{ id: number; series_id: string; author_id: string; body: string }>(
          'SELECT id,series_id,author_id,body FROM series_comments WHERE id=?',
          report.comment_id,
        );
        run(
          "UPDATE content_reports SET status='resolved',resolution_note=?,resolver_id=?,resolved_at=datetime('now') WHERE comment_id=? AND status='open' AND id<>?",
          note || report.reason_code,
          actorId,
          report.comment_id,
          reportId,
        );
        if (comment) {
          run(
            'INSERT INTO comment_moderation_events (id,comment_id,series_id,author_id,actor_id,body_snapshot,reason) VALUES (?,?,?,?,?,?,?)',
            randomUUID(),
            comment.id,
            comment.series_id,
            comment.author_id,
            actorId,
            comment.body,
            note || report.reason_code,
          );
          run('DELETE FROM series_comments WHERE id=?', comment.id);
          comment_removed = true;
        }
      }
      run(
        "UPDATE content_reports SET status=?,resolution_note=?,resolver_id=?,resolved_at=datetime('now') WHERE id=?",
        nextStatus,
        note,
        actorId,
        reportId,
      );
      return { ok: true, status: nextStatus, comment_removed };
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(result);
  });

  app.get('/api/admin/comments', requireAdmin, (req, res) => {
    const { q, page, limit } = commentsQuery.parse(req.query);
    const params: unknown[] = [];
    let where = '';
    if (q) {
      const pattern = `%${escapeLike(q)}%`;
      where = "WHERE c.body LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR s.title LIKE ? ESCAPE '\\'";
      params.push(pattern, pattern, pattern, pattern);
    }
    const total = Number(
      one<{ n: number }>(
        `SELECT COUNT(*) AS n FROM series_comments c JOIN users u ON u.id=c.author_id JOIN series s ON s.id=c.series_id ${where}`,
        ...params,
      )?.n || 0,
    );
    const offset = (page - 1) * limit;
    const comments = all<AdminComment>(
      `SELECT c.id,c.series_id,s.title AS series_title,s.language AS series_language,
        c.author_id,u.name AS author_name,u.email AS author_email,c.body,c.created_at_ms,
        (SELECT COUNT(*) FROM series_comment_likes l WHERE l.comment_id=c.id) AS like_count,
        (SELECT COUNT(*) FROM content_reports r WHERE r.comment_id=c.id AND r.status='open') AS open_reports
      FROM series_comments c
      JOIN users u ON u.id=c.author_id
      JOIN series s ON s.id=c.series_id
      ${where}
      ORDER BY c.id DESC
      LIMIT ? OFFSET ?`,
      ...params,
      limit,
      offset,
    );
    const payload: AdminCommentsPage = {
      comments,
      total,
      page,
      limit,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    };
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(payload);
  });

  app.delete('/api/admin/comments/:commentId', requireAdmin, (req, res) => {
    const commentId = positiveInteger.parse(req.params.commentId);
    const actorId = req.user!.id;
    const { reason } = deleteCommentBody.parse(req.body ?? {});
    transaction(() => {
      const comment = one<{ id: number; series_id: string; author_id: string; body: string }>(
        'SELECT id,series_id,author_id,body FROM series_comments WHERE id=?',
        commentId,
      );
      assert(comment, 404, 'NOT_FOUND', 'Comment not found.');
      run(
        'INSERT INTO comment_moderation_events (id,comment_id,series_id,author_id,actor_id,body_snapshot,reason) VALUES (?,?,?,?,?,?,?)',
        randomUUID(),
        comment.id,
        comment.series_id,
        comment.author_id,
        actorId,
        comment.body,
        reason,
      );
      run(
        "UPDATE content_reports SET status='resolved',resolution_note=?,resolver_id=?,resolved_at=datetime('now') WHERE comment_id=? AND status='open'",
        reason,
        actorId,
        comment.id,
      );
      run('DELETE FROM series_comments WHERE id=?', comment.id);
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ ok: true });
  });
}
