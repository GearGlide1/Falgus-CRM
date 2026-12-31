import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, Download, ChevronRight } from 'lucide-react';
import { money, due, type State, type User } from '../../../packages/shared/src/index';
import { t } from './i18n';
import { dateGroupLabel, formatIST } from './utils/format';
import {
  Avatar,
  Card,
  EmptyState,
  PageHeader,
  ResetFilterButton,
  SegmentedControl,
  Sheet,
} from './components/ui';

export default function PaymentLog({ s, user }: { s: State; user: User }) {
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState('All');
  const [tab, setTab] = useState<'all' | 'due'>('all');
  const [filterOpen, setFilterOpen] = useState(false);

  const hasFilters = Boolean(from || to || mode !== 'All');
  const resetFilters = () => {
    setFrom('');
    setTo('');
    setMode('All');
    setSearch('');
  };

  const payments = s.payments
    .filter((p) => {
      const order = s.orders.find((o) => o.id === p.orderId);
      const day = p.at.slice(0, 10);
      return (
        (!from || day >= from) &&
        (!to || day <= to) &&
        (mode === 'All' || p.mode === mode) &&
        `${order?.farmerName || ''} ${p.mode} ${p.reference}`
          .toLowerCase()
          .includes(search.toLowerCase())
      );
    })
    .slice()
    .reverse();

  const dueOrders = s.orders.filter(
    (o) =>
      o.status === 'Picked up' &&
      due(o) > 0 &&
      `${o.farmerName} ${o.number}`.toLowerCase().includes(search.toLowerCase()),
  );

  // Group payments by date label
  const grouped: { label: string; items: typeof payments }[] = [];
  for (const p of payments) {
    const label = dateGroupLabel(p.at);
    const last = grouped[grouped.length - 1];
    if (last && last.label === label) last.items.push(p);
    else grouped.push({ label, items: [p] });
  }

  return (
    <>
      <PageHeader
        title={t('Payments')}
        action={
          user.role === 'Admin' ? (
            <Link to="/reports" className="btn btn-sm">
              <Download size={16} />
              {t('Export records')}
            </Link>
          ) : undefined
        }
      />

      <SegmentedControl
        label={t('Payments')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'all', label: t('All payments') },
          { value: 'due', label: `${t('Payment due')} (${dueOrders.length})` },
        ]}
      />

      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input
            aria-label={t('Search farmer, mode, or reference')}
            placeholder={t('Search farmer, mode, or reference')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {tab === 'all' && (
          <button
            type="button"
            className="filter-trigger"
            aria-pressed={hasFilters}
            onClick={() => setFilterOpen(true)}
          >
            <SlidersHorizontal size={15} />
            {t('Filter')}
          </button>
        )}
        {(hasFilters || search) && <ResetFilterButton onClick={resetFilters} />}
      </div>

      <Card flush>
        {tab === 'due' ? (
          dueOrders.length ? (
            dueOrders.map((o) => (
              <Link className="list-row" key={o.id} to={`/pay/${o.id}`}>
                <Avatar name={o.farmerName} size="sm" />
                <div className="list-row-main">
                  <span className="list-row-title">{o.farmerName}</span>
                  <span className="list-row-sub">
                    {o.number} · {o.kg.toLocaleString('en-IN')} kg
                  </span>
                </div>
                <div className="list-row-end">
                  <strong className="tabular">{money(due(o))}</strong>
                  <span className="chip chip-due">{t('due')}</span>
                </div>
              </Link>
            ))
          ) : (
            <EmptyState title={t('No payments match these filters.')} />
          )
        ) : grouped.length ? (
          grouped.map((group) => (
            <div key={group.label}>
              <div className="date-group-header">{group.label}</div>
              {group.items.map((p) => {
                const order = s.orders.find((o) => o.id === p.orderId);
                return (
                  <Link className="list-row" key={p.id} to={`/order/${p.orderId}`}>
                    <Avatar name={order?.farmerName || '?'} size="sm" />
                    <div className="list-row-main">
                      <span className="list-row-title">{order?.farmerName || '—'}</span>
                      <span className="list-row-sub">
                        {t(p.mode)}
                        {p.reference ? ` · ${p.reference}` : ''}
                        {p.reverses ? ` · ${t('Reversal')}` : ''} · {formatIST(p.at)}
                      </span>
                    </div>
                    <div className="list-row-end">
                      <strong
                        className="tabular"
                        style={{ color: p.amount < 0 ? 'var(--danger)' : 'var(--text)' }}
                      >
                        {money(p.amount)}
                      </strong>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </div>
                  </Link>
                );
              })}
            </div>
          ))
        ) : (
          <EmptyState
            title={t('No payments match these filters.')}
            description={t('Try clearing your search or status filter.')}
          />
        )}
      </Card>

      <Sheet
        open={filterOpen}
        title={t('Filter')}
        onClose={() => setFilterOpen(false)}
        footer={
          <>
            <ResetFilterButton onClick={() => { setFrom(''); setTo(''); setMode('All'); }} />
            <button type="button" className="primary" onClick={() => setFilterOpen(false)}>
              {t('Apply')}
            </button>
          </>
        }
      >
        <div className="field">
          <label htmlFor="pay-from">{t('From')}</label>
          <input id="pay-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pay-to">{t('To')}</label>
          <input id="pay-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field">
          <span className="field-label">{t('Mode')}</span>
          <div className="filter-chips">
            {['All', 'Cash', 'UPI', 'Bank'].map((m) => (
              <button
                key={m}
                type="button"
                className="filter-pill"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {t(m)}
              </button>
            ))}
          </div>
        </div>
      </Sheet>
    </>
  );
}
