import { useState, type FormEvent } from 'react';
import {
  Search,
  Printer,
  Download,
  Sun,
  Moon,
  Languages,
  LogOut,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  due,
  money,
  type Command,
  type Order,
  type State,
  type User,
} from '../../../../packages/shared/src/index';
import { demo } from '../api';
import { t } from '../i18n';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { dateGroupLabel, formatDateShort, formatIST } from '../utils/format';
import {
  Avatar,
  Banner,
  Card,
  ConfirmSheet,
  EmptyState,
  PageHeader,
  RelativeTime,
  Sheet,
} from '../components/ui';

export function PricePage({
  s,
  run,
}: {
  s: State;
  run: (c: Command) => Promise<string | undefined>;
}) {
  const [nextPrice, setNextPrice] = useState(String(s.settings.price / 100));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const parsedPaise = Math.round(Number(nextPrice) * 100);

  async function confirmUpdate() {
    setBusy(true);
    setError('');
    try {
      await run({ action: 'price.set', data: { price: parsedPaise } });
      setConfirmOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('Price management')} />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <div className="detail-grid">
        <Card>
          <div className="form-stack">
            <small>{t('Current rate')}</small>
            <div className="money-due tabular">{money(s.settings.price)} / kg</div>
            <div className="field">
              <label htmlFor="price-input">{t('New price (₹ / kg)')}</label>
              <input
                id="price-input"
                className="input-lg"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={nextPrice}
                onChange={(e) => setNextPrice(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="primary"
              disabled={!Number.isFinite(parsedPaise) || parsedPaise < 0}
              onClick={() => setConfirmOpen(true)}
            >
              {t('Update price')}
            </button>
          </div>
        </Card>

        <Card flush>
          <div className="card-head" style={{ padding: '20px 20px 0' }}>
            <h2>{t('Price history')}</h2>
          </div>
          {s.prices.length ? (
            s.prices
              .slice()
              .reverse()
              .map((p, i) => (
                <div className="list-row" key={i}>
                  <div className="list-row-main">
                    <span className="list-row-title tabular">{money(p.price)} / kg</span>
                    <span className="list-row-sub">
                      {p.by} · <RelativeTime iso={p.at} showExact />
                    </span>
                  </div>
                </div>
              ))
          ) : (
            <EmptyState title={t('No activity yet.')} />
          )}
        </Card>
      </div>

      <ConfirmSheet
        open={confirmOpen}
        title={t('Confirm price change')}
        description={`${money(s.settings.price)} / kg → ${money(parsedPaise)} / kg`}
        confirmLabel={t('Confirm')}
        busy={busy}
        onConfirm={confirmUpdate}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}

export function ProfilePage({
  user,
  theme,
  hindi,
  onToggleTheme,
  onToggleLanguage,
  onLogout,
  onResetDemo,
}: {
  user: User;
  theme: 'light' | 'dark';
  hindi: boolean;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onLogout: () => void;
  onResetDemo?: () => Promise<void>;
}) {
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <PageHeader title={t('Profile')} />

      <Card>
        <div className="form-section">
          <span className="form-section-title">{t('Account')}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar name={user.name} size="lg" />
            <div>
              <h3>{user.name}</h3>
              <small>
                {t(user.role)} · {user.mobile}
              </small>
            </div>
          </div>
        </div>

        <div className="form-section">
          <span className="form-section-title">{t('Appearance')}</span>
          <div className="action-row">
            <button type="button" onClick={onToggleTheme}>
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              {theme === 'light' ? t('Dark theme') : t('Light theme')}
            </button>
            <button type="button" onClick={onToggleLanguage}>
              <Languages size={16} />
              {hindi ? 'English' : 'हिन्दी'}
            </button>
          </div>
        </div>

        <div className="form-section">
          <span className="form-section-title">{t('Session')}</span>
          <div className="action-row">
            <button type="button" onClick={onLogout}>
              <LogOut size={16} />
              {t('Log out')}
            </button>
            {demo && onResetDemo && (
              <button type="button" className="btn-danger" onClick={() => setResetOpen(true)}>
                <RotateCcw size={16} />
                {t('Reset demo data')}
              </button>
            )}
          </div>
        </div>
      </Card>

      <ConfirmSheet
        open={resetOpen}
        title={t('Reset demo data')}
        description={t('Reset all demo records?')}
        confirmLabel={t('Reset')}
        danger
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          await onResetDemo?.();
          setBusy(false);
          setResetOpen(false);
        }}
        onClose={() => setResetOpen(false)}
      />
    </>
  );
}

export function SettingsPage({
  s,
  run,
}: {
  s: State;
  run: (c: Command) => Promise<string | undefined>;
}) {
  const [logo, setLogo] = useState(s.settings.logo);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useUnsavedGuard(dirty);

  function handleLogo(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Logo must be under 5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setLogo(String(reader.result));
      setDirty(true);
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const data: Record<string, unknown> = { ...raw, logo };
    for (const k of ['price', 'gst', 'minKg', 'maxKg']) {
      data[k] = Number(raw[k]);
    }
    setBusy(true);
    setError('');
    try {
      await run({ action: 'settings.save', data });
      setDirty(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const st = s.settings;

  return (
    <>
      <PageHeader title={t('Business settings')} />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="form-stack">
        <Card>
          <div className="form-section">
            <span className="form-section-title">{t('Branding')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <img src={logo || '/logo.png'} alt={t('Business logo')} className="avatar avatar-lg" />
              <div style={{ flex: 1, minWidth: 200 }} className="file-drop">
                <Upload size={18} />
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label={t('Business logo')}
                  onChange={(e) => handleLogo(e.target.files?.[0])}
                />
              </div>
              <button
                type="button"
                className="btn-sm"
                onClick={() => {
                  setLogo('/logo.png');
                  setDirty(true);
                }}
              >
                {t('Reset logo')}
              </button>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="st-name">{t('name')}</label>
                <input id="st-name" name="name" defaultValue={st.name} required />
              </div>
              <div className="field">
                <label htmlFor="st-legal">{t('legalName')}</label>
                <input id="st-legal" name="legalName" defaultValue={st.legalName} required />
              </div>
            </div>
          </div>

          <div className="form-section">
            <span className="form-section-title">{t('Pricing & limits')}</span>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="st-price">{t('price')}</label>
                <input id="st-price" name="price" type="number" defaultValue={st.price} required />
              </div>
              <div className="field">
                <label htmlFor="st-gst">{t('gst')}</label>
                <input id="st-gst" name="gst" type="number" step="0.01" defaultValue={st.gst} required />
              </div>
              <div className="field">
                <label htmlFor="st-min">{t('minKg')}</label>
                <input id="st-min" name="minKg" type="number" defaultValue={st.minKg} required />
              </div>
              <div className="field">
                <label htmlFor="st-max">{t('maxKg')}</label>
                <input id="st-max" name="maxKg" type="number" defaultValue={st.maxKg} required />
              </div>
              <div className="field">
                <label htmlFor="st-oprefix">{t('orderPrefix')}</label>
                <input id="st-oprefix" name="orderPrefix" defaultValue={st.orderPrefix} required />
              </div>
              <div className="field">
                <label htmlFor="st-iprefix">{t('invoicePrefix')}</label>
                <input id="st-iprefix" name="invoicePrefix" defaultValue={st.invoicePrefix} required />
              </div>
            </div>
          </div>

          <div className="form-section">
            <span className="form-section-title">{t('Business details')}</span>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="st-phone">{t('phone')}</label>
                <input id="st-phone" name="phone" defaultValue={st.phone} />
              </div>
              <div className="field">
                <label htmlFor="st-email">{t('email')}</label>
                <input id="st-email" name="email" type="email" defaultValue={st.email} />
              </div>
              <div className="field">
                <label htmlFor="st-gstin">{t('gstin')}</label>
                <input id="st-gstin" name="gstin" defaultValue={st.gstin} />
              </div>
              <div className="field">
                <label htmlFor="st-pan">{t('pan')}</label>
                <input id="st-pan" name="pan" defaultValue={st.pan} />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="st-address">{t('address')}</label>
                <input id="st-address" name="address" defaultValue={st.address} />
              </div>
            </div>
          </div>

          <div className="form-section">
            <span className="form-section-title">{t('Bank & UPI')}</span>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="st-bank">{t('bank')}</label>
                <input id="st-bank" name="bank" defaultValue={st.bank} />
              </div>
              <div className="field">
                <label htmlFor="st-upi">{t('upi')}</label>
                <input id="st-upi" name="upi" defaultValue={st.upi} />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="st-pnote">{t('paymentNote')}</label>
                <input id="st-pnote" name="paymentNote" defaultValue={st.paymentNote} required />
              </div>
            </div>
          </div>

          <div className="form-section">
            <span className="form-section-title">{t('Email alerts')}</span>
            <div className="field">
              <label htmlFor="st-rec">{t('recipients')}</label>
              <input id="st-rec" name="recipients" defaultValue={st.recipients} placeholder="ops@example.com, accounts@example.com" />
            </div>
          </div>
        </Card>

        <div className="sticky-footer">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save settings')}
          </button>
        </div>
      </form>
    </>
  );
}

export function ActivityPage({ s }: { s: State }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<State['activity'][number] | null>(null);

  const items = s.activity
    .slice()
    .reverse()
    .filter((a) =>
      `${a.action} ${a.by} ${a.record}`.toLowerCase().includes(search.toLowerCase()),
    );

  const grouped: { label: string; rows: typeof items }[] = [];
  for (const a of items) {
    const label = dateGroupLabel(a.at);
    const last = grouped[grouped.length - 1];
    if (last && last.label === label) last.rows.push(a);
    else grouped.push({ label, rows: [a] });
  }

  return (
    <>
      <PageHeader title={t('Activity log')} />

      <div className="filter-bar">
        <div className="search-box">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input
            aria-label={t('Search activity')}
            placeholder={t('Search activity')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card flush>
        {grouped.length ? (
          grouped.map((g) => (
            <div key={g.label}>
              <div className="date-group-header">{g.label}</div>
              {g.rows.map((a, i) => (
                <div className="list-row" key={`${a.at}-${i}`}>
                  <div className="list-row-main">
                    <span className="list-row-title">{a.action}</span>
                    <span className="list-row-sub">
                      {a.by} · <RelativeTime iso={a.at} showExact />
                    </span>
                  </div>
                  <button type="button" className="btn-sm" onClick={() => setSelected(a)}>
                    {t('Changes')}
                  </button>
                </div>
              ))}
            </div>
          ))
        ) : (
          <EmptyState title={t('No activity yet.')} />
        )}
      </Card>

      <Sheet
        open={Boolean(selected)}
        title={selected?.action || t('Changes')}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="form-stack">
            <small>
              {selected.by} · {formatIST(selected.at)}
            </small>
            <pre className="diff-block">
              {JSON.stringify({ before: selected.before, after: selected.after }, null, 2)}
            </pre>
          </div>
        )}
      </Sheet>
    </>
  );
}

export function InvoicePage({ o, s }: { o: Order; s: State }) {
  if (!o.invoice) return null;
  const b = o.invoice.business;
  const payments = s.payments.filter((p) => p.orderId === o.id);

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={t('Invoice')}
          badge={<span className="chip tabular">{o.invoice.number}</span>}
          backTo={`/order/${o.id}`}
          action={
            <>
              {!demo && (
                <a className="btn primary" href={`/api/invoices/${o.id}`} target="_blank" rel="noreferrer">
                  <Download size={16} />
                  {t('Download PDF')}
                </a>
              )}
              <button type="button" className={demo ? 'primary' : ''} onClick={() => window.print()}>
                <Printer size={16} />
                {t('Print / Save PDF')}
              </button>
            </>
          }
        />
      </div>

      <article className="invoice-paper">
        {demo && <div className="invoice-watermark">{t('DEMO')}</div>}
        <div className="invoice-top">
          <img src={b.logo || '/logo.png'} alt="Logo" />
          <div>
            <h2>{b.legalName}</h2>
            {b.address && <p>{b.address}</p>}
            <small>GSTIN: {b.gstin || '—'}</small>
          </div>
        </div>

        <div className="kv-grid">
          <div className="kv-item">
            <span className="kv-label">INVOICE / चालान</span>
            <span className="kv-val tabular">{o.invoice.number}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">{t('Date')}</span>
            <span className="kv-val">{formatDateShort(o.date)}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">{t('Farmer')}</span>
            <span className="kv-val">{o.farmerName}</span>
          </div>
          <div className="kv-item">
            <span className="kv-label">{t('Order')}</span>
            <span className="kv-val tabular">{o.number}</span>
          </div>
        </div>

        <table className="invoice-table">
          <thead>
            <tr>
              <th>Description / विवरण</th>
              <th>Qty / मात्रा</th>
              <th>Rate / दर</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Mushroom compost / मशरूम कम्पोस्ट</td>
              <td className="tabular">{o.kg.toLocaleString('en-IN')} kg</td>
              <td className="tabular">{money(o.rate)}</td>
            </tr>
          </tbody>
        </table>

        <div>
          <p>GST / जीएसटी: {o.gst}%</p>
          <h2 className="tabular" style={{ marginTop: 6 }}>
            Total / कुल: {money(o.total)}
          </h2>
          <p className="tabular" style={{ marginTop: 4 }}>
            Received / प्राप्त: {money(o.received)} · Due / बकाया: {money(due(o))}
          </p>
        </div>

        {payments.length > 0 && (
          <table className="invoice-table">
            <thead>
              <tr>
                <th>{t('Date')}</th>
                <th>{t('Mode')}</th>
                <th>{t('Amount (₹)')}</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="tabular">{p.at.slice(0, 10)}</td>
                  <td>
                    {t(p.mode)} {p.reverses ? '(reversal)' : ''}
                  </td>
                  <td className="tabular">{money(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div>
          {(b.bank || b.upi) && (
            <p>
              {b.bank}
              {b.bank && b.upi ? ' · ' : ''}
              {b.upi ? `UPI: ${b.upi}` : ''}
            </p>
          )}
          {b.paymentNote && <p>{b.paymentNote}</p>}
          {o.invoice.revisedAt && <small>Revised: {formatIST(o.invoice.revisedAt)}</small>}
          {demo && <small style={{ display: 'block', marginTop: 8 }}>{t('Email: simulated · No email is sent in demo mode.')}</small>}
        </div>
      </article>
    </>
  );
}
