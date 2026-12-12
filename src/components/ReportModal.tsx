import { useState, type FormEvent } from 'react';
import { Flag } from 'lucide-react';
import { ApiError, post } from '../api';
import { REPORT_REASONS, type ReportReason } from '../../shared/content-reports-schema';
import { useApp } from '../context';
import { useI18n, type Key } from '../i18n';
import { Button, Modal } from '../ui';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetType: 'series' | 'comment';
  seriesId: string;
  commentId?: number;
  subjectLabel?: string;
}

export function ReportModal({ open, onClose, targetType, seriesId, commentId, subjectLabel }: ReportModalProps) {
  const { t } = useI18n();
  const { toast } = useApp();
  const [reason, setReason] = useState<ReportReason>('inappropriate');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (busy) return;
    setError('');
    setDetails('');
    setReason('inappropriate');
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const endpoint = targetType === 'comment' && commentId !== undefined
        ? `/api/series/${encodeURIComponent(seriesId)}/comments/${commentId}/report`
        : `/api/series/${encodeURIComponent(seriesId)}/report`;
      await post(endpoint, { reason_code: reason, details: details.trim() });
      toast(t('reportSubmitted'));
      setDetails('');
      setReason('inappropriate');
      onClose();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'ALREADY_REPORTED') {
        setError(t('reportAlreadySubmitted'));
      } else {
        setError((caught as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title={t(targetType === 'comment' ? 'reportCommentTitle' : 'reportSeriesTitle')}>
      <form className="report-modal-form" onSubmit={submit}>
        {subjectLabel && <p className="report-subject-preview">{subjectLabel}</p>}
        <label className="field">
          <span>{t('reportReasonLabel')}</span>
          <select value={reason} onChange={event => setReason(event.target.value as ReportReason)} disabled={busy}>
            {REPORT_REASONS.map(code => (
              <option key={code} value={code}>{t(`reportReason_${code}` as Key)}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t('reportDetailsLabel')}</span>
          <textarea
            rows={4}
            maxLength={1000}
            value={details}
            onChange={event => setDetails(event.target.value)}
            placeholder={t('reportDetailsPlaceholder')}
            disabled={busy}
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="report-modal-actions">
          <button type="button" className="button secondary" onClick={close} disabled={busy}>{t('cancel')}</button>
          <Button type="submit" className="button primary" busy={busy}>
            <Flag size={15} aria-hidden="true" />
            {t('submit')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
