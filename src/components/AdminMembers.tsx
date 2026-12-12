import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { AdminUsersPage } from '../../shared/content-reports-schema';
import { bytes } from '../../shared/config';
import { useApi } from '../api';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Avatar, Empty, ErrorState, Loading } from '../ui';

type RoleFilter = 'all' | 'viewer' | 'publisher' | 'admin';

export function AdminMembers() {
  const { t } = useI18n();
  const { user } = useApp();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('all');
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ q: query, role, page: String(page), limit: '25' });
  const list = useApi<AdminUsersPage>(user?.role === 'admin' ? `/api/admin/users?${params}` : undefined);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };

  if (user?.role !== 'admin') return null;

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>{t('users')}</h2>
        {list.data && <span className="muted">{list.data.total}</span>}
      </div>
      <form className="admin-filter-row" onSubmit={submit} role="search">
        <label className="field admin-search-field">
          <span>{t('adminUserSearch')}</span>
          <div className="search-field">
            <Search size={17} aria-hidden="true" />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              maxLength={120}
              placeholder={t('adminUserSearch')}
              aria-label={t('adminUserSearch')}
            />
          </div>
        </label>
        <label className="field">
          <span>{t('adminRoleAll')}</span>
          <select
            aria-label={t('adminRoleAll')}
            value={role}
            onChange={event => { setRole(event.target.value as RoleFilter); setPage(1); }}
          >
            <option value="all">{t('adminRoleAll')}</option>
            <option value="viewer">{t('adminRoleViewer')}</option>
            <option value="publisher">{t('adminRolePublisher')}</option>
            <option value="admin">{t('adminRoleAdmin')}</option>
          </select>
        </label>
        <button type="submit" className="button secondary"><Search size={15} />{t('contentSearchAction')}</button>
      </form>

      {list.loading && !list.data ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} retry={list.refresh} />
      ) : list.data?.users.length ? (
        <>
          {list.data.users.map(member => (
            <div className="member-row" key={member.id}>
              <Avatar name={member.name} size="small" />
              <div>
                <strong>{member.name}</strong>
                <small>{member.email}</small>
              </div>
              <span className="status">{member.role}</span>
              <span>
                {bytes(member.used_bytes)} / {member.storage_unlimited ? t('storageUnlimited') : bytes(member.quota_bytes)}
              </span>
            </div>
          ))}
          {list.data.total_pages > 1 && (
            <nav className="content-admin-pagination" aria-label={t('contentPage')}>
              <button type="button" className="button secondary small" disabled={page <= 1 || list.loading} onClick={() => setPage(p => Math.max(1, p - 1))}>
                <ChevronLeft size={16} />{t('contentPrevious')}
              </button>
              <span>{t('contentPage')} {list.data.page} / {list.data.total_pages}</span>
              <button type="button" className="button secondary small" disabled={page >= list.data.total_pages || list.loading} onClick={() => setPage(p => p + 1)}>
                {t('contentNext')}<ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      ) : (
        <Empty title={t('adminNoUsers')} />
      )}
    </section>
  );
}
