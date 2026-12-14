import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Coins, Download, TrendingUp, Users, Wallet } from 'lucide-react';
import { usd } from '../../shared/config';
import { apiUrl, post, useApi } from '../api';
import { AdminMembers } from '../components/AdminMembers';
import { ContentAdmin } from '../components/ContentAdmin';
import { DriveImports } from '../components/DriveImports';
import { LuckyDrawManagement } from '../components/LuckyDrawManagement';
import { MobileSubscriptionAdmin } from '../components/MobileSubscriptionAdmin';
import { PayoutPauseNotice } from '../components/PaymentReview';
import { PaymentReviews } from '../components/PaymentReviews';
import { PromoManagement } from '../components/PromoManagement';
import { PublisherManagement } from '../components/PublisherManagement';
import { ReportsModeration } from '../components/ReportsModeration';
import { useApp } from '../context';
import { useI18n, type Key } from '../i18n';
import { AuthGate, Avatar, Button, Empty, ErrorState, Loading, PageTitle } from '../ui';
import '../admin-improvements.css';

type RequestFilter = 'pending' | 'all' | 'completed' | 'rejected';

function Stat({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="stat-card">
      <div>
        <span className="stat-icon">{icon}</span>
        <span>{label}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

export function Admin() {
  return <AuthGate><AdminContent /></AuthGate>;
}

function AdminContent() {
  const { user, toast, config } = useApp();
  const { t } = useI18n();
  const { data, loading, error, refresh } = useApi<any>(user?.role === 'admin' ? '/api/admin' : undefined);
  const [busy, setBusy] = useState('');
  const [requestFilter, setRequestFilter] = useState<RequestFilter>('pending');
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');
  const [params, setParams] = useSearchParams();

  const requestedTab = params.get('tab') || 'requests';
  const validTabs = [
    'requests',
    'members',
    'reviews',
    'content',
    'reports',
    'promotions',
    'publishers',
    'lucky-draw',
    'mobile-pass',
    ...(user?.role === 'admin' && user.max_episode_seconds === null ? ['drive-imports'] : []),
  ];
  const tab = validTabs.includes(requestedTab) ? requestedTab : 'requests';
  const setTab = (value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set('tab', value);
    return next;
  }, { replace: true });

  const decide = async (type: string, id: string, approve: boolean) => {
    if (type === 'withdrawals' && config.payoutsEnabled === false) return;
    setBusy(id);
    try {
      await post(`/api/admin/${type}/${id}`, { approve });
      toast(t('savedSuccess'));
      refresh();
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setBusy('');
    }
  };

  if (user?.role !== 'admin') return <Empty title="403" />;
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} retry={refresh} />;

  const matchesRequestFilter = (statusValue: string, kind: 'storage' | 'withdrawal') => {
    if (requestFilter === 'all') return true;
    if (requestFilter === 'pending') return kind === 'withdrawal' ? ['pending', 'processing'].includes(statusValue) : statusValue === 'pending';
    if (requestFilter === 'completed') return ['approved', 'paid'].includes(statusValue);
    return statusValue === 'rejected';
  };

  const filteredStorage = (data.storageRequests || []).filter((r: any) => matchesRequestFilter(r.status, 'storage'));
  const filteredWithdrawals = (data.withdrawals || []).filter((r: any) => matchesRequestFilter(r.status, 'withdrawal'));

  const exportUrl = (kind: 'sales' | 'users' | 'storage-requests' | 'withdrawals') => {
    const query = new URLSearchParams();
    if (exportFrom) query.set('from', exportFrom);
    if (exportTo) query.set('to', exportTo);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return apiUrl(`/api/admin/export/${kind}${suffix}`);
  };

  return (
    <div className="page admin-page">
      <PageTitle eyebrow="LingYing" title={t('admin')} />
      <div className="stat-grid">
        <Stat icon={<Users size={19} />} label={t('users')} value={String(data.stats.users)} detail={`${data.stats.publishers} ${t('studio')}`} />
        <Stat icon={<Coins size={19} />} label={t('grossSales')} value={usd(data.stats.sales.gross_micros)} detail={`${data.stats.sales.n} ${t('totalSales')}`} />
        <Stat icon={<TrendingUp size={19} />} label={t('platformRevenue')} value={usd(data.stats.sales.platform_micros)} detail="30%" />
        <Stat icon={<Wallet size={19} />} label={t('activationRevenue')} value={`HK$${data.stats.activation_hkd.toFixed(2)}`} detail={t('dramioPass')} />
      </div>

      <div className="tab-bar">
        {user?.max_episode_seconds === null && (
          <button className={tab === 'drive-imports' ? 'active' : ''} onClick={() => setTab('drive-imports')}>{t('driveImportsTitle')}</button>
        )}
        <button className={tab === 'lucky-draw' ? 'active' : ''} onClick={() => setTab('lucky-draw')}>{t('luckyTitle')}</button>
        <button className={tab === 'mobile-pass' ? 'active' : ''} onClick={() => setTab('mobile-pass')}>Mobile Pass (HK$88)</button>
        <button className={tab === 'content' ? 'active' : ''} onClick={() => setTab('content')}>{t('contentAdmin')}</button>
        <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>
          {t('adminReportsTab')}
          {!!data.stats.open_reports && <span className="admin-count-badge">{data.stats.open_reports}</span>}
        </button>
        <button className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')}>{t('storageRequests')} / {t('payoutRequests')}</button>
        <button className={tab === 'members' ? 'active' : ''} onClick={() => setTab('members')}>{t('users')}</button>
        <button className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>{t('paymentReviews')}</button>
        <button className={tab === 'publishers' ? 'active' : ''} onClick={() => setTab('publishers')}>{t('publisherManagementTitle')}</button>
        <button className={tab === 'promotions' ? 'active' : ''} onClick={() => setTab('promotions')}>{t('promoManagementTitle' as Key)}</button>
      </div>

      {tab === 'drive-imports' ? (
        <DriveImports key={user.id} />
      ) : tab === 'lucky-draw' ? (
        <LuckyDrawManagement key={user.id} />
      ) : tab === 'mobile-pass' ? (
        <MobileSubscriptionAdmin key={user.id} />
      ) : tab === 'publishers' ? (
        <PublisherManagement />
      ) : tab === 'promotions' ? (
        <PromoManagement />
      ) : tab === 'content' ? (
        <ContentAdmin />
      ) : tab === 'reports' ? (
        <ReportsModeration onResolved={refresh} />
      ) : tab === 'reviews' ? (
        <PaymentReviews />
      ) : tab === 'members' ? (
        <AdminMembers />
      ) : (
        <>
          <section className="panel admin-export-panel">
            <div className="panel-heading">
              <h2><Download size={17} aria-hidden="true" /> {t('adminExportHeading')}</h2>
            </div>
            <div className="admin-export-bar">
              <label className="field">
                <span>{t('adminExportFrom')}</span>
                <input type="date" value={exportFrom} onChange={event => setExportFrom(event.target.value)} />
              </label>
              <label className="field">
                <span>{t('adminExportTo')}</span>
                <input type="date" value={exportTo} onChange={event => setExportTo(event.target.value)} />
              </label>
              <div className="admin-export-links">
                <a className="button secondary small" href={exportUrl('sales')} download="lingying-sales.csv"><Download size={14} />{t('adminExportSales')}</a>
                <a className="button secondary small" href={exportUrl('users')} download="lingying-users.csv"><Download size={14} />{t('adminExportUsers')}</a>
                <a className="button secondary small" href={exportUrl('storage-requests')} download="lingying-storage-requests.csv"><Download size={14} />{t('adminExportStorage')}</a>
                <a className="button secondary small" href={exportUrl('withdrawals')} download="lingying-withdrawals.csv"><Download size={14} />{t('adminExportWithdrawals')}</a>
              </div>
            </div>
          </section>

          <div className="admin-request-filters" role="group" aria-label={t('contentFilter')}>
            {(['pending', 'all', 'completed', 'rejected'] as const).map(option => (
              <button
                key={option}
                type="button"
                className={`button small ${requestFilter === option ? 'primary' : 'secondary'}`}
                aria-pressed={requestFilter === option}
                onClick={() => setRequestFilter(option)}
              >
                {t(
                  option === 'pending'
                    ? 'adminRequestFilterPending'
                    : option === 'all'
                      ? 'adminRequestFilterAll'
                      : option === 'completed'
                        ? 'adminRequestFilterCompleted'
                        : 'adminRequestFilterRejected',
                )}
              </button>
            ))}
          </div>

          <section className="panel">
            <h2>{t('storageRequests')}</h2>
            {filteredStorage.length ? filteredStorage.map((r: any) => (
              <div className="admin-request" key={r.id}>
                <Avatar name={r.name} size="small" />
                <div>
                  <strong>{r.name} · {r.requested_gb} GB</strong>
                  <small>{r.email}</small>
                  <p>{r.reason}</p>
                  <span className={`status ${r.status}`}>{t(r.status as Key)}</span>
                </div>
                {r.status === 'pending' && (
                  <div className="admin-actions">
                    <button className="button secondary small" disabled={!!busy} onClick={() => decide('storage-requests', r.id, false)}>{t('reject')}</button>
                    <Button className="button primary small" busy={busy === r.id} disabled={!!busy} onClick={() => decide('storage-requests', r.id, true)}>{t('approve')}</Button>
                  </div>
                )}
              </div>
            )) : <p className="muted">{t('noRequests')}</p>}
          </section>

          <PayoutPauseNotice />

          <section className="panel">
            <h2>{t('payoutRequests')}</h2>
            {filteredWithdrawals.length ? filteredWithdrawals.map((r: any) => (
              <div className="admin-request" key={r.id}>
                <Avatar name={r.name} size="small" />
                <div>
                  <strong>{r.name} · {usd(r.amount_micros)}</strong>
                  <small>{r.email}</small>
                  <small>{t('withdrawalFee')}: {usd(r.fee_micros ?? 0)} · {t('withdrawalNet')}: {usd(r.payout_micros ?? r.amount_micros)}</small>
                  <span className={`status ${r.status}`}>{t((r.status === 'processing' ? 'paymentProcessing' : r.status) as Key)}</span>
                </div>
                {['pending', 'processing'].includes(r.status) && (
                  <div className="admin-actions">
                    {r.status === 'pending' && (
                      <button className="button secondary small" disabled={!!busy || config.payoutsEnabled === false} onClick={() => decide('withdrawals', r.id, false)}>{t('reject')}</button>
                    )}
                    <Button className="button primary small" busy={busy === r.id} disabled={!!busy || config.payoutsEnabled === false} onClick={() => decide('withdrawals', r.id, true)}>{t('approve')}</Button>
                  </div>
                )}
              </div>
            )) : <p className="muted">{t('noRequests')}</p>}
          </section>
        </>
      )}
    </div>
  );
}
