import { useMemo, useState } from 'react';
import { Check, Crown, Search, Users } from 'lucide-react';
import { api, post, useApi } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { CoverThumbnail } from './CoverArtwork';
import { Button, Empty, ErrorState, Loading } from '../ui';
import type { Series } from '../../shared/config';

interface AdminMobileSubPayload {
  min_series: number;
  price_hkd_cents: number;
  product_id: string;
  selected_count: number;
  total_published: number;
  meets_minimum: boolean;
  active_subscribers: number;
  series: Series[];
  subscribers: Array<{
    user_id: string;
    name: string;
    email: string;
    status: string;
    provider: string;
    price_hkd_cents: number;
    current_period_end: string | null;
    auto_renew: number;
    updated_at: string;
  }>;
}

export function MobileSubscriptionAdmin() {
  const { locale } = useI18n();
  const { toast } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'included' | 'excluded'>('all');
  const [busyId, setBusyId] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const { data, loading, error, refresh } = useApi<AdminMobileSubPayload>('/api/admin/mobile-subscription');

  const isZhTW = locale === 'zh-TW';
  const isZhCN = locale === 'zh-CN';

  const visibleSeries = useMemo(() => {
    if (!data?.series) return [];
    const q = query.trim().toLowerCase();
    return data.series.filter(item => {
      if (filter === 'included' && !item.mobile_subscription_free) return false;
      if (filter === 'excluded' && item.mobile_subscription_free) return false;
      if (q && !`${item.title} ${item.creator_name} ${item.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data?.series, filter, query]);

  const toggleSeries = async (series: Series) => {
    const nextIncluded = !series.mobile_subscription_free;
    setBusyId(series.id);
    try {
      await api(`/api/admin/mobile-subscription/series/${encodeURIComponent(series.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ included: nextIncluded }),
      });
      toast(
        nextIncluded
          ? isZhTW ? `已加入手機會員免費片單：${series.title}` : isZhCN ? `已加入手机会员免费片单：${series.title}` : `Included in Mobile Pass: ${series.title}`
          : isZhTW ? `已移出手機會員免費片單：${series.title}` : isZhCN ? `已移出手机会员免费片单：${series.title}` : `Removed from Mobile Pass: ${series.title}`,
      );
      refresh();
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setBusyId('');
    }
  };

  const toggleUserSub = async (userId: string, active: boolean) => {
    setBusyId(userId);
    try {
      await post(`/api/admin/mobile-subscription/users/${encodeURIComponent(userId)}`, { active, days: 30 });
      toast(active ? 'Mobile Pass granted (30 days).' : 'Mobile Pass revoked.');
      refresh();
    } catch (caught) {
      toast((caught as Error).message, true);
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <Loading />;
  if (error || !data) return <ErrorState error={error || new Error('Failed to load')} retry={refresh} />;

  return (
    <div className="admin-mobile-sub">
      <div className="panel mobile-sub-admin-summary">
        <div className="mobile-sub-admin-header">
          <div>
            <h2>
              <Crown size={18} aria-hidden="true" />{' '}
              {isZhTW ? '手機月費通行證（HK$88 / 月）' : isZhCN ? '手机月费通行证（HK$88 / 月）' : 'Mobile Subscription Plan (HK$88 / month)'}
            </h2>
            <p className="muted">
              {isZhTW
                ? '系統不會預先勾選劇集。請從現有已上架劇集中指派「本月手機 App 會員專屬免費」劇集（建議指派 20 部）；網頁版及未訂閱用戶維持單集解鎖。'
                : isZhCN
                  ? '系统不会预先勾选剧集。请从现有已上架剧集中指派“本月手机 App 会员专属免费”剧集（建议指派 20 部）；网页版及未订阅用户维持单集解锁。'
                  : 'No series are pre-selected. Assign from existing published dramas which series belong in this month’s Mobile-Exclusive Free section (target 20 series; web and non-subscribers still pay per episode).'}
            </p>
          </div>
          <div className="mobile-sub-admin-metrics">
            <span className={`status-pill ${data.meets_minimum ? 'status-approved' : 'status-pending'}`}>
              {data.selected_count} / {data.min_series}+ {isZhTW ? '已選劇集' : isZhCN ? '已选剧集' : 'selected'}
            </span>
            <span className="status-pill">
              <Users size={13} aria-hidden="true" /> {data.active_subscribers} {isZhTW ? '有效訂閱者' : isZhCN ? '有效订阅者' : 'active subscribers'}
            </span>
            <span className="status-pill">HK${(data.price_hkd_cents / 100).toFixed(0)} / mo</span>
          </div>
        </div>
        {!data.meets_minimum && (
          <p className="form-error" role="status">
            {isZhTW
              ? `目前僅選取 ${data.selected_count} 部劇集，建議至少選取 ${data.min_series} 部以符合手機會員方案承諾。`
              : isZhCN
                ? `当前仅选取 ${data.selected_count} 部剧集，建议至少选取 ${data.min_series} 部以符合手机会员方案承诺。`
                : `Currently ${data.selected_count} series selected. Select at least ${data.min_series} series to meet the Mobile Pass catalog target.`}
          </p>
        )}
      </div>

      <section className="panel">
        <div className="admin-toolbar-row">
          <div className="search-field">
            <Search size={16} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={isZhTW ? '搜尋劇名或創作者…' : isZhCN ? '搜索剧名或创作者…' : 'Search series or creator…'}
            />
          </div>
          <div className="admin-filter-pills">
            {(['all', 'included', 'excluded'] as const).map(item => (
              <button
                key={item}
                type="button"
                className={`button small ${filter === item ? 'primary' : 'secondary'}`}
                onClick={() => setFilter(item)}
              >
                {item === 'all'
                  ? `${isZhTW ? '全部' : isZhCN ? '全部' : 'All'} (${data.series.length})`
                  : item === 'included'
                    ? `${isZhTW ? '會員免費' : isZhCN ? '会员免费' : 'Included'} (${data.selected_count})`
                    : `${isZhTW ? '未包含' : isZhCN ? '未包含' : 'Not included'} (${data.series.length - data.selected_count})`}
              </button>
            ))}
          </div>
        </div>

        {visibleSeries.length ? (
          <div className="mobile-sub-series-list">
            {visibleSeries.map(series => {
              const included = !!series.mobile_subscription_free;
              return (
                <div className={`mobile-sub-series-row ${included ? 'is-included' : ''}`} key={series.id}>
                  <CoverThumbnail src={series.cover} alt={series.title} loading="lazy" />
                  <div className="mobile-sub-series-meta">
                    <strong>{series.title}</strong>
                    <small className="muted">
                      {series.creator_name} · {series.episode_count} eps · US${(series.price_cents / 100).toFixed(2)}/ep · {series.views} views
                    </small>
                  </div>
                  <Button
                    type="button"
                    className={`button small ${included ? 'primary' : 'secondary'}`}
                    busy={busyId === series.id}
                    onClick={() => toggleSeries(series)}
                  >
                    {included && <Check size={14} />}
                    {included
                      ? isZhTW ? '已包含（會員免費）' : isZhCN ? '已包含（会员免费）' : 'Included (Free for Pass)'
                      : isZhTW ? '加入會員免費' : isZhCN ? '加入会员免费' : 'Add to Mobile Pass'}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <Empty title={isZhTW ? '沒有符合條件的劇集' : 'No matching series'} />
        )}
      </section>

      <section className="panel">
        <h2>{isZhTW ? '手機訂閱會員名單' : isZhCN ? '手机订阅会员名单' : 'Mobile Pass Subscribers'}</h2>
        {data.subscribers.length ? (
          <div className="admin-list">
            {data.subscribers.map(sub => (
              <div className="admin-row" key={sub.user_id}>
                <div>
                  <strong>{sub.name}</strong>
                  <small className="muted">
                    {sub.email} · {sub.provider} · {sub.status}
                    {sub.current_period_end ? ` · until ${new Date(sub.current_period_end).toLocaleDateString()}` : ''}
                  </small>
                </div>
                <Button
                  type="button"
                  className="button small secondary"
                  busy={busyId === sub.user_id}
                  onClick={() => toggleUserSub(sub.user_id, sub.status !== 'active')}
                >
                  {sub.status === 'active' ? 'Revoke' : 'Grant 30d'}
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            {isZhTW ? '目前尚無手機訂閱會員。' : isZhCN ? '目前暂无手机订阅会员。' : 'No mobile subscribers yet.'}
          </p>
        )}
        <div className="admin-grant-hint">
          <small className="muted">
            Google Play Product ID: <code>{data.product_id}</code> · Price: <strong>HK$88 / month</strong>
            {grantEmail ? ` (${grantEmail})` : ''}
          </small>
        </div>
      </section>
    </div>
  );
}
