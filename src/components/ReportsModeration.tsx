import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Flag, MessageSquare, Search, Trash2, Check, X } from 'lucide-react';
import type { AdminComment, AdminCommentsPage, AdminReport, AdminReportsPage } from '../../shared/content-reports-schema';
import { api, post, useApi } from '../api';
import { useApp } from '../context';
import { useI18n, type Key } from '../i18n';
import { seriesTitleClass } from '../series-title';
import { Button, Empty, ErrorState, Loading, Modal } from '../ui';

type ReportStatusFilter = 'open' | 'resolved' | 'dismissed' | 'all';
type ReportTargetFilter = 'all' | 'series' | 'comment';

export function ReportsModeration({ onResolved }: { onResolved?: () => void }) {
  const { t, locale } = useI18n();
  const { user, toast } = useApp();
  const [section, setSection] = useState<'reports' | 'comments'>('reports');
  const [status, setStatus] = useState<ReportStatusFilter>('open');
  const [targetType, setTargetType] = useState<ReportTargetFilter>('all');
  const [reportPage, setReportPage] = useState(1);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');

  const [commentSearch, setCommentSearch] = useState('');
  const [commentQuery, setCommentQuery] = useState('');
  const [commentPage, setCommentPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<AdminComment | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  const reportParams = new URLSearchParams({ status, target_type: targetType, page: String(reportPage), limit: '20' });
  const reports = useApi<AdminReportsPage>(user?.role === 'admin' && section === 'reports' ? `/api/admin/reports?${reportParams}` : undefined);

  const commentParams = new URLSearchParams({ q: commentQuery, page: String(commentPage), limit: '20' });
  const comments = useApi<AdminCommentsPage>(user?.role === 'admin' && section === 'comments' ? `/api/admin/comments?${commentParams}` : undefined);

  const formatTime = (value: string | number) => {
    const parsed = typeof value === 'number'
      ? new Date(value)
      : new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value.replace(' ', 'T')) ? value.replace(' ', 'T') : `${value.replace(' ', 'T')}Z`);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString(locale);
  };

  const handleReport = async (report: AdminReport, action: 'resolve' | 'dismiss', removeComment = false) => {
    if (busyId) return;
    setBusyId(report.id);
    try {
      await post(`/api/admin/reports/${encodeURIComponent(report.id)}/resolve`, {
        action,
        note: (noteById[report.id] || '').trim(),
        remove_comment: removeComment,
      });
      toast(removeComment ? t('adminCommentRemoved') : t('savedSuccess'));
      reports.refresh();
      onResolved?.();
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setBusyId('');
    }
  };

  const searchComments = (event: FormEvent) => {
    event.preventDefault();
    setCommentQuery(commentSearch.trim());
    setCommentPage(1);
  };

  const confirmDeleteComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!deleteTarget || deleting || deleteReason.trim().length < 3) return;
    setDeleting(true);
    try {
      await api(`/api/admin/comments/${deleteTarget.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      toast(t('adminCommentRemoved'));
      setDeleteTarget(null);
      setDeleteReason('');
      comments.refresh();
      onResolved?.();
    } catch (error) {
      toast((error as Error).message, true);
    } finally {
      setDeleting(false);
    }
  };

  if (user?.role !== 'admin') return null;

  return (
    <section className="panel admin-moderation-panel">
      <div className="admin-subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'reports'}
          className={section === 'reports' ? 'active' : ''}
          onClick={() => setSection('reports')}
        >
          <Flag size={15} aria-hidden="true" />
          {t('adminReportsHeading')}
          {!!reports.data?.open_count && <span className="admin-count-badge">{reports.data.open_count}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'comments'}
          className={section === 'comments' ? 'active' : ''}
          onClick={() => setSection('comments')}
        >
          <MessageSquare size={15} aria-hidden="true" />
          {t('adminCommentsHeading')}
        </button>
      </div>

      {section === 'reports' ? (
        <>
          <div className="admin-filter-row">
            <label className="field">
              <span>{t('contentFilter')}</span>
              <select
                aria-label={t('contentFilter')}
                value={status}
                onChange={event => { setStatus(event.target.value as ReportStatusFilter); setReportPage(1); }}
              >
                <option value="open">{t('adminReportsOpen')}</option>
                <option value="resolved">{t('adminReportsResolved')}</option>
                <option value="dismissed">{t('adminReportsDismissed')}</option>
                <option value="all">{t('contentAll')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('adminReportsAllTargets')}</span>
              <select
                aria-label={t('adminReportsAllTargets')}
                value={targetType}
                onChange={event => { setTargetType(event.target.value as ReportTargetFilter); setReportPage(1); }}
              >
                <option value="all">{t('adminReportsAllTargets')}</option>
                <option value="series">{t('adminReportsSeriesTarget')}</option>
                <option value="comment">{t('adminReportsCommentTarget')}</option>
              </select>
            </label>
          </div>

          {reports.loading && !reports.data ? (
            <Loading />
          ) : reports.error ? (
            <ErrorState error={reports.error} retry={reports.refresh} />
          ) : reports.data?.reports.length ? (
            <>
              <div className="admin-report-list">
                {reports.data.reports.map(report => (
                  <article className="admin-report-card" key={report.id}>
                    <div className="admin-report-meta">
                      <span className={`status ${report.status}`}>{t(report.status === 'open' ? 'adminReportsOpen' : report.status === 'resolved' ? 'adminReportsResolved' : 'adminReportsDismissed')}</span>
                      <span className="status">{t(report.target_type === 'comment' ? 'adminReportsCommentTarget' : 'adminReportsSeriesTarget')}</span>
                      <strong>{t(`reportReason_${report.reason_code}` as Key)}</strong>
                      <small>{formatTime(report.created_at)}</small>
                    </div>
                    <p className="admin-report-series">
                      <Link to={`/series/${encodeURIComponent(report.series_id)}`} className={seriesTitleClass(report.series_language)}>
                        {report.series_title}
                      </Link>
                      <span> · {report.reporter_name} ({report.reporter_email})</span>
                    </p>
                    {report.target_type === 'comment' && (
                      <blockquote className="admin-report-quote">
                        {report.comment_body ? (
                          <>
                            <small>{report.comment_author_name}</small>
                            <p>{report.comment_body}</p>
                          </>
                        ) : (
                          <small className="muted">{t('commentUnavailable')}</small>
                        )}
                      </blockquote>
                    )}
                    {report.details && <p className="admin-report-details">{report.details}</p>}
                    {report.status === 'open' ? (
                      <div className="admin-report-controls">
                        <input
                          type="text"
                          maxLength={500}
                          value={noteById[report.id] || ''}
                          onChange={event => setNoteById(current => ({ ...current, [report.id]: event.target.value }))}
                          placeholder={t('adminReportNotePlaceholder')}
                          aria-label={t('adminReportNotePlaceholder')}
                          disabled={busyId === report.id}
                        />
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="button secondary small"
                            disabled={!!busyId}
                            onClick={() => void handleReport(report, 'dismiss')}
                          >
                            <X size={14} aria-hidden="true" />
                            {t('adminReportDismiss')}
                          </button>
                          <Button
                            type="button"
                            className="button primary small"
                            busy={busyId === report.id}
                            disabled={!!busyId}
                            onClick={() => void handleReport(report, 'resolve')}
                          >
                            <Check size={14} aria-hidden="true" />
                            {t('adminReportResolve')}
                          </Button>
                          {report.target_type === 'comment' && report.comment_body && (
                            <Button
                              type="button"
                              className="button small content-admin-danger"
                              busy={busyId === report.id}
                              disabled={!!busyId}
                              onClick={() => void handleReport(report, 'resolve', true)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              {t('adminReportRemoveComment')}
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="muted admin-report-resolution">
                        {report.resolver_name || 'Admin'}
                        {report.resolved_at ? ` · ${formatTime(report.resolved_at)}` : ''}
                        {report.resolution_note ? ` — ${report.resolution_note}` : ''}
                      </p>
                    )}
                  </article>
                ))}
              </div>
              {reports.data.total_pages > 1 && (
                <nav className="content-admin-pagination" aria-label={t('contentPage')}>
                  <button type="button" className="button secondary small" disabled={reportPage <= 1 || reports.loading} onClick={() => setReportPage(p => Math.max(1, p - 1))}>
                    <ChevronLeft size={16} />{t('contentPrevious')}
                  </button>
                  <span>{t('contentPage')} {reports.data.page} / {reports.data.total_pages}</span>
                  <button type="button" className="button secondary small" disabled={reportPage >= reports.data.total_pages || reports.loading} onClick={() => setReportPage(p => p + 1)}>
                    {t('contentNext')}<ChevronRight size={16} />
                  </button>
                </nav>
              )}
            </>
          ) : (
            <Empty title={t('adminNoReports')} />
          )}
        </>
      ) : (
        <>
          <form className="admin-filter-row" onSubmit={searchComments} role="search">
            <label className="field admin-search-field">
              <span>{t('adminCommentSearch')}</span>
              <div className="search-field">
                <Search size={17} aria-hidden="true" />
                <input
                  value={commentSearch}
                  onChange={event => setCommentSearch(event.target.value)}
                  maxLength={120}
                  placeholder={t('adminCommentSearch')}
                  aria-label={t('adminCommentSearch')}
                />
              </div>
            </label>
            <button type="submit" className="button secondary"><Search size={15} />{t('contentSearchAction')}</button>
          </form>

          {comments.loading && !comments.data ? (
            <Loading />
          ) : comments.error ? (
            <ErrorState error={comments.error} retry={comments.refresh} />
          ) : comments.data?.comments.length ? (
            <>
              <div className="admin-report-list">
                {comments.data.comments.map(comment => (
                  <article className="admin-report-card" key={comment.id}>
                    <div className="admin-report-meta">
                      <strong>{comment.author_name}</strong>
                      <small>{comment.author_email}</small>
                      <small>{formatTime(comment.created_at_ms)}</small>
                      {comment.open_reports > 0 && (
                        <span className="status content-admin-offline">
                          <Flag size={11} aria-hidden="true" /> {comment.open_reports}
                        </span>
                      )}
                    </div>
                    <p className="admin-report-series">
                      <Link to={`/series/${encodeURIComponent(comment.series_id)}`} className={seriesTitleClass(comment.series_language)}>
                        {comment.series_title}
                      </Link>
                    </p>
                    <p className="admin-report-details">{comment.body}</p>
                    <div className="admin-actions">
                      <button
                        type="button"
                        className="button small content-admin-danger"
                        onClick={() => { setDeleteTarget(comment); setDeleteReason(''); }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        {t('adminCommentRemove')}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {comments.data.total_pages > 1 && (
                <nav className="content-admin-pagination" aria-label={t('contentPage')}>
                  <button type="button" className="button secondary small" disabled={commentPage <= 1 || comments.loading} onClick={() => setCommentPage(p => Math.max(1, p - 1))}>
                    <ChevronLeft size={16} />{t('contentPrevious')}
                  </button>
                  <span>{t('contentPage')} {comments.data.page} / {comments.data.total_pages}</span>
                  <button type="button" className="button secondary small" disabled={commentPage >= comments.data.total_pages || comments.loading} onClick={() => setCommentPage(p => p + 1)}>
                    {t('contentNext')}<ChevronRight size={16} />
                  </button>
                </nav>
              )}
            </>
          ) : (
            <Empty title={t('adminNoComments')} />
          )}
        </>
      )}

      <Modal open={!!deleteTarget} onClose={() => !deleting && setDeleteTarget(null)} title={t('adminCommentRemove')}>
        {deleteTarget && (
          <form className="report-modal-form" onSubmit={confirmDeleteComment}>
            <blockquote className="admin-report-quote">
              <small>{deleteTarget.author_name}</small>
              <p>{deleteTarget.body}</p>
            </blockquote>
            <label className="field">
              <span>{t('adminCommentReasonLabel')}</span>
              <input
                type="text"
                minLength={3}
                maxLength={500}
                required
                value={deleteReason}
                onChange={event => setDeleteReason(event.target.value)}
                disabled={deleting}
              />
            </label>
            <div className="report-modal-actions">
              <button type="button" className="button secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>{t('cancel')}</button>
              <Button type="submit" className="button content-admin-danger" busy={deleting} disabled={deleteReason.trim().length < 3}>
                <Trash2 size={14} aria-hidden="true" />
                {t('adminCommentRemove')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
