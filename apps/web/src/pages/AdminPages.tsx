import { Form } from '../components/Form';
import { api } from '../api';
import { humanizeError } from '../../../../packages/shared/src/index';
import { useState, type FormEvent } from 'react';
import {
  Search,
  Printer,
  Download,
  Sun,
  Moon,
  Languages,
  LogOut,
} from 'lucide-react';
import {
  due,
  money,
  type Command,
  type Order,
  type State,
  type User,
} from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { dateGroupLabel, formatDateShort, formatIST, compressImageToDataUrl } from '../utils/format';
import { formatActivityChange, getActivityTitle } from '../utils/activity';
import { Pagination, usePagination } from '../components/Pagination';
import {
  Avatar,
  Banner,
  Card,
  ConfirmSheet,
  EmptyState,
  PageHeader,
  RelativeTime,
  Sheet, FilePicker, StatusChip,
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

  useUnsavedGuard(nextPrice !== String(s.settings.price / 100));
  const parsedPaise = Math.round(Number(nextPrice) * 100);
  const priceHistory = s.prices.slice().reverse();
  const historyPager = usePagination(priceHistory, String(priceHistory.length));

  async function confirmUpdate() {
    setBusy(true);
    setError('');
    try {
      await run({ action: 'price.set', data: { price: parsedPaise } });
      setConfirmOpen(false);
    } catch (e) {
      setError(humanizeError(e));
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
            {(!nextPrice.trim() || !Number.isFinite(parsedPaise) || parsedPaise < 0) && <small className="field-error">{t('Enter a non-negative price.')}</small>}
            <button
              type="button"
              className="primary"
              disabled={busy || !nextPrice.trim() || !Number.isFinite(parsedPaise) || parsedPaise < 0}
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
          {priceHistory.length ? (
            <>
              {historyPager.pageItems.map((p, i) => {
                const actorName = s.users.find((u) => u.id === p.by)?.name || p.by;
                return (
                  <div className="list-row" key={`${p.at}-${i}`}>
                    <div className="list-row-main">
                      <span className="list-row-title tabular">{money(p.price)} / kg</span>
                      <span className="list-row-sub">
                        {actorName} · <RelativeTime iso={p.at} showExact />
                      </span>
                    </div>
                  </div>
                );
              })}
              <Pagination
                page={historyPager.page}
                pageSize={historyPager.pageSize}
                total={historyPager.total}
                totalPages={historyPager.totalPages}
                start={historyPager.start}
                end={historyPager.end}
                onPageChange={historyPager.setPage}
                onPageSizeChange={historyPager.setPageSize}
              />
            </>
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
}: {
  user: User;
  theme: 'light' | 'dark';
  hindi: boolean;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onLogout: () => void;
}) {
  return (
    <>
      <PageHeader title={t('Profile')} />

      <Card className="profile-card">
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
          </div>
        </div>
      </Card>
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

  async function handleLogo(file?: File) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {setError(t('Please choose a JPEG, PNG, or WebP image.'));return;}
    if (file.size > 5 * 1024 * 1024) {
      setError('Logo must be under 5 MB');
      return;
    }
    try {
      const optimized = await compressImageToDataUrl(file, { maxSizeMB: 0.1, maxWidthOrHeight: 200, fileType: 'image/webp' });
      setLogo(optimized);
      setDirty(true);
    } catch (cause) {
      setError(humanizeError(cause));
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const data: Record<string, unknown> = { ...raw, logo };
    for (const k of ['gst', 'minKg', 'maxKg', 'pickupTolerancePct']) {
      data[k] = Number(raw[k]);
    }
    data.price = Math.round(Number(raw.price) * 100);
    setBusy(true);
    setError('');
    try {
      await run({ action: 'settings.save', data });
      setDirty(false);
    } catch (err) {
      setError(humanizeError(err));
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

      <Form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="form-stack">
        <Card>
          <div className="form-section">
            <span className="form-section-title">{t('Branding')}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <img src={logo || '/logo.png'} alt={t('Business logo')} className="avatar avatar-lg" />
              <div style={{ flex: 1, minWidth: 200 }} className="file-drop">
                <FilePicker
                  id="business-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  aria-label={t('Business logo')}
                  onChange={(e) => handleLogo(e.target.files?.[0])}
                />
              </div>
              {logo && logo !== '/logo.png' && <button
                type="button"
                className="btn"
                onClick={() => {
                  setLogo('/logo.png');
                  setDirty(true);
                }}
              >
                {t('Reset logo')}
              </button>}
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
                <input id="st-price" name="price" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={st.price / 100} required />
              </div>
              <div className="field">
                <label htmlFor="st-gst">{t('gst')}</label>
                <input id="st-gst" name="gst" type="number" min="0" max="100" step="0.01" defaultValue={st.gst} required />
              </div>
              <div className="field">
                <label htmlFor="st-min">{t('minKg')}</label>
                <input id="st-min" name="minKg" type="number" min="1" defaultValue={st.minKg} required />
              </div>
              <div className="field">
                <label htmlFor="st-max">{t('maxKg')}</label>
                <input id="st-max" name="maxKg" type="number" min="1" defaultValue={st.maxKg} required />
              </div>
              <div className="field"><label htmlFor="st-tolerance">{t('Pickup weight tolerance (%)')}</label><input id="st-tolerance" name="pickupTolerancePct" type="number" min="0" max="100" step="0.1" defaultValue={st.pickupTolerancePct ?? 2} required /></div>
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

        </Card>

        <div className="sticky-footer">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save settings')}
          </button>
        </div>
      </Form>
    </>
  );
}

export function ActivityPage({ s }: { s: State }) {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [selected, setSelected] = useState<NonNullable<State['activityView']>[number] | null>(null);

  const source = s.activityView || [];
  const items = source
    .slice()
    .reverse()
    .filter((a) => {
      const title = getActivityTitle(a.action);
      return `${title} ${a.by} ${a.record}`
        .toLowerCase()
        .includes(debouncedSearch.trim().toLowerCase());
    });

  const pager = usePagination(items, debouncedSearch.trim().toLowerCase());

  const grouped: { label: string; rows: typeof items }[] = [];
  for (const a of pager.pageItems) {
    const label = dateGroupLabel(a.at);
    const last = grouped[grouped.length - 1];
    if (last && last.label === label) last.rows.push(a);
    else grouped.push({ label, rows: [a] });
  }

  const formattedChanges = selected
    ? selected.changes
        .map((c) => formatActivityChange(c))
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
    : [];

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
          <>
            {grouped.map((g) => (
              <div key={g.label}>
                <div className="date-group-header">{g.label}</div>
                {g.rows.map((a, i) => (
                  <div className="list-row" key={`${a.at}-${i}`}>
                    <div className="list-row-main">
                      <span className="list-row-title">{getActivityTitle(a.action)}</span>
                      <span className="list-row-sub truncate" title={`${a.record} · ${a.by} · ${formatIST(a.at)}`}>
                        {a.record ? `${a.record} · ` : ''}
                        {a.by === 'Unknown user' ? t('Unknown user') : a.by} ·{' '}
                        <RelativeTime iso={a.at} />
                      </span>
                    </div>
                    {a.changes.length > 0 && <button type="button" className="btn-ghost" onClick={() => setSelected(a)}>{t('View diff')} ›</button>}
                  </div>
                ))}
              </div>
            ))}
            <Pagination
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              totalPages={pager.totalPages}
              start={pager.start}
              end={pager.end}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
            />
          </>
        ) : (
          <EmptyState title={t('No activity yet.')} />
        )}
      </Card>

      <Sheet
        open={Boolean(selected)}
        title={selected ? getActivityTitle(selected.action) : t('Changes')}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="form-stack">
            <div className="activity-sheet-meta">
              {selected.record && (
                <strong className="activity-sheet-subject">{selected.record}</strong>
              )}
              <small>
                {selected.by === 'Unknown user' ? t('Unknown user') : selected.by} ·{' '}
                {formatIST(selected.at)}
              </small>
            </div>

            {formattedChanges.length > 0 ? (
              <dl className="activity-diff-list">
                {formattedChanges.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className="activity-diff-row">
                    <dt>{row.label}</dt>
                    <dd>
                      {row.kind === 'changed' ? (
                        <span className="activity-diff-change">
                          <span className="activity-diff-old">{row.before}</span>
                          <span className="activity-diff-arrow" aria-hidden="true">→</span>
                          <span className="activity-diff-new">{row.after}</span>
                        </span>
                      ) : row.kind === 'removed' ? (
                        <span className="activity-diff-removed">
                          {row.before} ({t('Removed')})
                        </span>
                      ) : (
                        <span className="activity-diff-new">{row.after}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="activity-empty">{t('No details available')}</p>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}

export function InvoicePage({ o, s }: { o: Order; s: State }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  async function downloadInvoice() {
    setDownloading(true);
    setDownloadError('');
    try {
      const blob = await api.invoice(o.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${o.invoice!.number}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setDownloadError(humanizeError(e));
    } finally {
      setDownloading(false);
    }
  }

  if (!o.invoice) return null;
  const b = o.invoice.business;
  const farmer = s.farmers.find((f) => f.id === o.farmerId);
  const payments = s.payments.filter((p) => p.orderId === o.id);
  const subtotal = Math.round(o.kg * o.rate);
  const taxAmount = Math.max(0, o.total - subtotal);
  const balance = due(o);

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={t('Invoice')}
          backTo={`/order/${o.id}`}
          meta={
            <span className="order-header-number tabular">{o.invoice.number}</span>
          }
        />
      </div>

      <article className="invoice-paper">
        {/* 1. Invoice header and invoice number */}
        <header className="invoice-section invoice-head-row">
          <div>
            <span className="invoice-eyebrow">INVOICE / चालान</span>
            <h2 className="invoice-number tabular">{o.invoice.number}</h2>
          </div>
          <div className="invoice-date-meta">
            <span className="kv-label">{t('Date')}</span>
            <strong className="tabular">{formatDateShort(o.pickedAt || o.date)}</strong>
          </div>
        </header>

        {/* 2. Company information */}
        <section className="invoice-section invoice-company">
          <img src={b.logo || '/logo.png'} alt={b.legalName} />
          <div className="invoice-company-copy">
            <h3>{b.legalName}</h3>
            {b.address && <p>{b.address}</p>}
            <small className="tabular">
              {[
                b.gstin ? `GSTIN: ${b.gstin}` : '',
                b.pan ? `PAN: ${b.pan}` : '',
                b.phone ? b.phone : '',
                b.email ? b.email : '',
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </small>
          </div>
        </section>

        {/* 3. Farmer and order information */}
        <section className="invoice-section invoice-parties">
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">{t('Farmer')}</span>
              <span className="kv-val">{o.farmerName}</span>
              {farmer && (
                <small>
                  {[farmer.village, farmer.district].filter(Boolean).join(', ')}
                </small>
              )}
            </div>
            <div className="kv-item">
              <span className="kv-label">{t('Order')}</span>
              <span className="kv-val tabular">{o.number}</span>
              <small className="tabular">
                {t('Pickup date')}: {formatDateShort(o.date)}
                {o.loadedKg ? ` · ${t('Loaded')}: ${o.loadedKg.toLocaleString('en-IN')} kg` : ''}
              </small>
            </div>
          </div>
        </section>

        <StatusChip order={o} />
        <p>{t('Billed quantity')}: {o.kg} kg</p>
        {/* 4. Product and quantity details */}
        <section className="invoice-section">
          <div className="invoice-table-wrap">
            <table className="invoice-table invoice-line-item">
              <thead>
                <tr>
                  <th>
                    {t('Description')}
                    <span className="col-sub">विवरण</span>
                  </th>
                  <th className="num-col">
                    Qty
                    <span className="col-sub">मात्रा</span>
                  </th>
                  <th className="num-col">
                    {t('Rate')}
                    <span className="col-sub">दर</span>
                  </th>
                  <th className="num-col">
                    {t('Amount')}
                    <span className="col-sub">राशि</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Mushroom compost / मशरूम कम्पोस्ट</td>
                  <td className="num-col tabular">{o.kg.toLocaleString('en-IN')} kg</td>
                  <td className="num-col tabular">{money(o.rate)}</td>
                  <td className="num-col tabular">{money(subtotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. Tax and financial summary */}
        <section className="invoice-section invoice-summary">
          <div className="invoice-summary-box">
            {['Cancelled','Rejected'].includes(o.status) ? <strong>{t('Cancelled — nothing due')}</strong> : balance === 0 && <strong className="paid-stamp">{t('PAID IN FULL')}</strong>}
            <div className="invoice-summary-row">
              <span>{t('Subtotal')} / उप-कुल</span>
              <span className="tabular">{money(subtotal)}</span>
            </div>
            <div className="invoice-summary-row">
              <span>
                GST / जीएसटी ({o.gst}%)
              </span>
              <span className="tabular">{money(taxAmount)}</span>
            </div>
            <div className="invoice-summary-row invoice-summary-total">
              <span>{t('Total')} / कुल</span>
              <span className="tabular">{money(o.total)}</span>
            </div>
            <div className="invoice-summary-row">
              <span>{t('Received')} / प्राप्त</span>
              <span className="tabular">{money(o.received)}</span>
            </div>
            <div className="invoice-summary-row invoice-summary-balance">
              <span>{t('Balance due')} / बकाया</span>
              <span className="tabular">{money(balance)}</span>
            </div>
          </div>
        </section>

        {/* 6. Payment history */}
        {payments.length > 0 && (
          <section className="invoice-section">
            <h3 className="invoice-subheading">{t('Payment history')}</h3>
            <div className="invoice-table-wrap">
              <table className="invoice-table">
                <thead>
                  <tr>
                    <th>{t('Date')}</th>
                    <th>{t('Mode')}</th>
                    <th>{t('Reference')}</th>
                    <th className="num-col">{t('Amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="tabular nowrap-col">{formatDateShort(p.at)}</td>
                      <td>
                        {t(p.mode)} {p.reverses ? `(${t('Reversal')})` : ''}
                      </td>
                      <td className="tabular">{p.reference || '—'}</td>
                      <td className="num-col tabular">{money(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 7. Bank and payment information */}
        {(b.bank || b.upi || b.paymentNote || o.invoice.revisedAt) && (
          <section className="invoice-section invoice-footer-notes">
            {(b.bank || b.upi) && (
              <p>
                <strong>{t('Bank & payment details')}:</strong>{' '}
                {[b.bank, b.upi ? `UPI: ${b.upi}` : ''].filter(Boolean).join(' · ')}
              </p>
            )}
            {b.paymentNote && <p>{b.paymentNote}</p>}
            {o.invoice.revisedAt && (
              <small>
                {t('Revised')}: {formatIST(o.invoice.revisedAt)}
              </small>
            )}
          </section>
        )}

        {/* 8. Print / Save PDF action at the bottom */}
        {downloadError && <div className="no-print"><Banner tone="error">{downloadError}</Banner></div>}
        <footer className="invoice-actions no-print">
          <button type="button" className="btn" disabled={downloading} onClick={downloadInvoice}>
            <Download size={16} />
            {t(downloading ? 'Loading' : 'Download PDF')}
          </button>
          <button type="button" className="primary" onClick={() => window.print()}>
            <Printer size={16} />
            {t('Print / Save PDF')}
          </button>
        </footer>
      </article>
    </>
  );
}
