export const REPORT_REASONS = ['spam', 'harassment', 'copyright', 'inappropriate', 'other'] as const;
export type ReportReason = typeof REPORT_REASONS[number];
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ReportTargetType = 'series' | 'comment';

export interface AdminReport {
  id: string;
  target_type: ReportTargetType;
  series_id: string;
  series_title: string;
  series_language: string;
  series_status: string;
  comment_id: number | null;
  comment_body: string | null;
  comment_author_name: string | null;
  reporter_id: string;
  reporter_name: string;
  reporter_email: string;
  reason_code: ReportReason;
  details: string;
  status: ReportStatus;
  resolution_note: string;
  resolver_name: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface AdminReportsPage {
  reports: AdminReport[];
  total: number;
  open_count: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AdminComment {
  id: number;
  series_id: string;
  series_title: string;
  series_language: string;
  author_id: string;
  author_name: string;
  author_email: string;
  body: string;
  like_count: number;
  open_reports: number;
  created_at_ms: number;
}

export interface AdminCommentsPage {
  comments: AdminComment[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'viewer' | 'publisher' | 'admin';
  publisher_active: number;
  quota_bytes: number;
  used_bytes: number;
  storage_unlimited: boolean;
  created_at: string;
}

export interface AdminUsersPage {
  users: AdminUserRow[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export const CONTENT_REPORTS_SCHEMA = `
CREATE TABLE IF NOT EXISTS content_reports (
 id TEXT PRIMARY KEY,
 target_type TEXT NOT NULL CHECK(target_type IN ('series','comment')),
 series_id TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
 comment_id INTEGER REFERENCES series_comments(id) ON DELETE SET NULL,
 reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 reason_code TEXT NOT NULL CHECK(reason_code IN ('spam','harassment','copyright','inappropriate','other')),
 details TEXT NOT NULL DEFAULT '' CHECK(length(details) <= 1000),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
 resolution_note TEXT NOT NULL DEFAULT '',
 resolver_id TEXT REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT (datetime('now')),
 resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS content_reports_status ON content_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS content_reports_target ON content_reports(target_type, series_id, comment_id);
CREATE TABLE IF NOT EXISTS comment_moderation_events (
 id TEXT PRIMARY KEY,
 comment_id INTEGER NOT NULL,
 series_id TEXT NOT NULL,
 author_id TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES users(id),
 body_snapshot TEXT NOT NULL,
 reason TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS comment_moderation_created ON comment_moderation_events(created_at DESC);
`;
