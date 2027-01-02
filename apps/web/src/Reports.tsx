import { useState } from 'react';
import { Package, Truck, Wallet, AlertCircle, Download } from 'lucide-react';
import { money, due, isRejectedStatus, selectKpis, type State } from '../../../packages/shared/src/index';
import { todayIST, dayIST } from './utils/format';
import { t } from './i18n';
import { Card, KpiCard, PageHeader, ResetFilterButton } from './components/ui';
import { DatePicker } from './components/DatePicker';
import { Pagination, usePagination } from './components/Pagination';

export default function Reports({
  s,
  csv,
}: {
  s: State;
  csv: (name: string, rows: Record<string, unknown>[]) => void;
}) {
  const [from, setFrom] = useState(() => todayIST().slice(0, 7) + '-01');
  const [to, setTo] = useState(todayIST);

  const orders = s.orders.filter(
    (o) => { const date = o.status === 'Picked up' && o.pickedAt ? dayIST(o.pickedAt) : o.date; return (!from || date >= from) && (!to || date <= to); },
  );
  const payments = s.payments.filter(
    (p) => (!from || dayIST(p.at) >= from) && (!to || dayIST(p.at) <= to),
  );

  const kpis = selectKpis(orders);
  const report = s.users.map((u) => {
    const userOrders = orders.filter((o) => o.by === u.id && !isRejectedStatus(o.status));
    const userPayments = payments.filter((p) => s.orders.some(o => o.id === p.orderId && o.by === u.id));
    return {
      name: u.name,
      role: u.role,
      orders: userOrders.length,
      kg: userOrders.reduce((n, o) => n + o.kg, 0),
      collectedPaise: userPayments.reduce((n, p) => n + p.amount, 0),
    };
  }).filter(r => r.orders > 0 || r.collectedPaise !== 0);

  const activityDates = new Set([
    ...s.orders.map((o) => o.date),
    ...s.payments.map((p) => p.at.slice(0, 10)),
  ]);
  const rejections = orders.filter((o) => isRejectedStatus(o.status));
  const rejectionsPager = usePagination(rejections, `${from}|${to}`);

  return (
    <>
      <PageHeader title={t('Reports and exports')} />

      <div className="filter-bar filter-bar-dates">
        <div className="field" style={{ flex: '1 1 160px' }}>
          <label htmlFor="rep-from">{t('From')}</label>
          <DatePicker
            id="rep-from"
            value={from}
            onChange={setFrom}
            max={to || undefined}
            activityDates={activityDates}
          />
        </div>
        <div className="field" style={{ flex: '1 1 160px' }}>
          <label htmlFor="rep-to">{t('To')}</label>
          <DatePicker
            id="rep-to"
            value={to}
            onChange={setTo}
            min={from || undefined}
            activityDates={activityDates}
          />
        </div>
        {(from || to) && (
          <ResetFilterButton
            onClick={() => {
              setFrom('');
              setTo('');
            }}
          />
        )}
      </div>

      <p>{t('Weights by pickup date · receipts by payment date · current balances for selected orders. Rejected orders excluded.')}</p>
      <div className="kpi-grid">
        <KpiCard
          label={t('Ordered')}
          value={`${kpis.orderedKg.toLocaleString('en-IN')} kg`}
          icon={<Package size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Picked up')}
          value={`${kpis.pickedUpKg.toLocaleString('en-IN')} kg`}
          icon={<Truck size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Received')}
          value={money(payments.reduce((n, p) => n + p.amount, 0))}
          icon={<Wallet size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Payment due')}
          value={money(
            kpis.dueAmount,
          )}
          icon={<AlertCircle size={22} strokeWidth={1.75} />}
        />
      </div>

      <Card>
        <div className="card-head">
          <h2>{t('Team performance')}</h2><small>{t('Receipts attributed to the order owner')}</small>
        </div>
        <div className="form-stack">
          {report.map((r, i) => {
            const pct = Math.round((r.orders / Math.max(1, orders.length)) * 100);
            return (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>
                    {r.name} · {t(r.role)}
                  </strong>
                  <small className="tabular">
                    {r.orders} {t(r.orders === 1 ? 'order' : 'orders')} · {r.kg.toLocaleString('en-IN')} kg · {money(r.collectedPaise)}
                  </small>
                </div>
                <div className="bar-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="action-row" style={{ marginTop: 24 }}>
          <button type="button" onClick={() => csv('orders', orders as unknown as Record<string, unknown>[])}>
            <Download size={16} />
            {t('Export orders')}
          </button>
          <button type="button" onClick={() => csv('payments', payments as unknown as Record<string, unknown>[])}>
            <Download size={16} />
            {t('Export payments')}
          </button>
          <button type="button" onClick={() => csv('farmers', s.farmers as unknown as Record<string, unknown>[])}>
            <Download size={16} />
            {t('Export farmers')}
          </button>
          <button type="button" onClick={() => csv('money-due-by-farmer', s.farmers.map(f => ({ farmer: f.name, mobile: f.mobile, duePaise: orders.filter(o => o.farmerId === f.id).reduce((n, o) => n + due(o), 0) })).filter(f => f.duePaise > 0))}>{t('Export dues by farmer')}</button>
          <button type="button" onClick={() => csv('team-report', report)}>
            <Download size={16} />
            {t('Export team')}
          </button>
        </div>
      </Card>

      {rejections.length > 0 && (
        <Card flush>
          <div className="card-head" style={{ padding: '20px 20px 0' }}>
            <h2>{t('Rejections')}</h2>
          </div>
          <div style={{ padding: '0 20px 16px' }} className="payment-history-list">
            {rejectionsPager.pageItems.map((o) => (
              <div key={o.id} className="payment-history-item">
                <strong className="tabular">
                  {o.number} · {o.farmerName}
                </strong>
                <p>{o.reason}</p>
              </div>
            ))}
          </div>
          <Pagination
            page={rejectionsPager.page}
            pageSize={rejectionsPager.pageSize}
            total={rejectionsPager.total}
            totalPages={rejectionsPager.totalPages}
            start={rejectionsPager.start}
            end={rejectionsPager.end}
            onPageChange={rejectionsPager.setPage}
            onPageSizeChange={rejectionsPager.setPageSize}
          />
        </Card>
      )}
    </>
  );
}
