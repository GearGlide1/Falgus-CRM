import { useState } from 'react';
import { Package, Truck, Wallet, AlertCircle, Download } from 'lucide-react';
import { money, due, type State } from '../../../packages/shared/src/index';
import { t } from './i18n';
import { Card, KpiCard, PageHeader, ResetFilterButton } from './components/ui';

export default function Reports({
  s,
  csv,
}: {
  s: State;
  csv: (name: string, rows: Record<string, unknown>[]) => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const orders = s.orders.filter(
    (o) => (!from || o.date >= from) && (!to || o.date <= to),
  );
  const payments = s.payments.filter(
    (p) => (!from || p.at.slice(0, 10) >= from) && (!to || p.at.slice(0, 10) <= to),
  );

  const report = s.users.map((u) => {
    const userOrders = orders.filter((o) => o.by === u.id);
    const userPayments = payments.filter((p) => p.by === u.id);
    return {
      name: u.name,
      role: u.role,
      orders: userOrders.length,
      kg: userOrders.reduce((n, o) => n + o.kg, 0),
      collectedPaise: userPayments.reduce((n, p) => n + p.amount, 0),
    };
  });

  const rejections = orders.filter((o) => o.status === 'Rejected');

  return (
    <>
      <PageHeader title={t('Reports and exports')} />

      <div className="filter-bar">
        <div className="field" style={{ flex: '1 1 140px' }}>
          <label htmlFor="rep-from">{t('From')}</label>
          <input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field" style={{ flex: '1 1 140px' }}>
          <label htmlFor="rep-to">{t('To')}</label>
          <input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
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

      <div className="kpi-grid">
        <KpiCard
          label={t('Ordered')}
          value={`${orders.reduce((n, o) => n + o.kg, 0).toLocaleString('en-IN')} kg`}
          icon={<Package size={22} strokeWidth={1.75} />}
        />
        <KpiCard
          label={t('Picked up')}
          value={`${orders.reduce((n, o) => n + (o.loadedKg || 0), 0).toLocaleString('en-IN')} kg`}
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
            orders
              .filter((o) => o.status === 'Picked up')
              .reduce((n, o) => n + due(o), 0),
          )}
          icon={<AlertCircle size={22} strokeWidth={1.75} />}
        />
      </div>

      <Card>
        <div className="card-head">
          <h2>{t('Team performance')}</h2>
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
                    {r.orders} · {r.kg.toLocaleString('en-IN')} kg · {money(r.collectedPaise)}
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
          <button type="button" onClick={() => csv('team-report', report)}>
            <Download size={16} />
            {t('Export team')}
          </button>
        </div>
      </Card>

      {rejections.length > 0 && (
        <Card>
          <div className="card-head">
            <h2>{t('Rejections')}</h2>
          </div>
          <div className="form-stack">
            {rejections.map((o) => (
              <div key={o.id}>
                <strong>
                  {o.number} · {o.farmerName}
                </strong>
                <p>{o.reason}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
