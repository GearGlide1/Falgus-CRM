import { Form } from '../components/Form';
import { humanizeError, isRejectedStatus } from '../../../../packages/shared/src/index';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  X,
  Wallet,
  Truck,
  FileText,
  Share2,
  Pencil,
  RotateCcw,
  Lock,
  FolderOpen,
} from 'lucide-react';
import {
  money,
  due,
  type State,
  type Order,
  type User,
  type Command,
  type Payment,
  type Settings,
  pickupVariance,
  tokenWindow,
} from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import {
  buildWhatsappOrderLink,
  formatDateShort,
  formatIST,
} from '../utils/format';
import {
  Banner,
  Card,
  PageHeader,
  RelativeTime,
  SegmentedControl,
  Sheet,
  StatusChip,
} from '../components/ui';
import { useUnsavedGuard } from '../hooks/useUnsavedGuard';
import { DatePicker } from '../components/DatePicker';

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  el.remove();
}

export function OrderDetailPage({
  o,
  s,
  user,
  run,
}: {
  o: Order;
  s: State;
  user: User;
  run: (c: Command, destination?: string) => Promise<string | undefined>;
}) {
  const [pickupOpen, setPickupOpen] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [editPayment, setEditPayment] = useState<Payment | null>(null);
  const [reversePayment, setReversePayment] = useState<Payment | null>(null);
  const [loadedKg, setLoadedKg] = useState(String(o.kg));
  const [copied, setCopied] = useState(false);

  // Approved values form state (locked once Picked up or Rejected, including for Admin)
  const [approvedKg, setApprovedKg] = useState(String(o.kg));
  const [approvedDate, setApprovedDate] = useState(o.date);
  const [approvedRemarks, setApprovedRemarks] = useState(o.remarks);

  const isPickedUp = o.status === 'Picked up';
  const isClosedAdminRecord = isPickedUp && user.role === 'Admin' && !o.recordOpen;
  const canEditApproved = user.role !== 'Sales' && ['Requested', 'Approved'].includes(o.status);
  const canEditVehicle = ['Requested', 'Approved'].includes(o.status);
  const isDirtyApproved =
    canEditApproved &&
    (approvedDate !== o.date || Number(approvedKg) !== o.kg || approvedRemarks !== o.remarks);
  useUnsavedGuard(isDirtyApproved);

  const variance = pickupVariance(o, Number(loadedKg), s.settings.pickupTolerancePct ?? 2);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const payments = s.payments.filter((p) => p.orderId === o.id);
  const remaining = due(o);
  const qtyChanged = o.requestedKg !== o.kg;
  const dateChanged = o.requestedDate !== o.date;
  const canShareWhatsapp = ['Approved', 'Picked up'].includes(o.status);
  const activityDates = new Set(s.orders.map((x) => x.date));
  const canManagePayments =
    user.role === 'Admin' || (user.role === 'Ops' && ['Requested', 'Approved'].includes(o.status));
  const canReject =
    o.status === 'Requested' || (o.status === 'Approved' && user.role !== 'Sales');
  const rejected = isRejectedStatus(o.status);
  const rejectedActorId = o.rejectedBy || o.cancelledBy;

  async function handleApprovedValuesSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitterValue = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const approve = submitterValue === 'approve';
    const kgNum = Number(approvedKg);
    setBusy(true);
    setError('');
    try {
      await run({
        action: approve ? 'order.approve' : 'order.edit',
        id: o.id,
        data: { kg: kgNum, date: approvedDate, remarks: approvedRemarks },
      });
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason') || '');
    setBusy(true);
    setError('');
    try {
      await run(
        { action: 'order.reject', id: o.id, data: { reason } },
        user.role === 'Ops' ? '/home' : undefined,
      );
      setRejectOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePickupSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await run(
        {
          action: 'order.pickup',
          id: o.id,
          data: {
            loadedKg: Number(d.loadedKg),
            reason: String(d.reason || ''),
            varianceReason: String(d.varianceReason || ''),
            varianceOverride: d.varianceOverride === 'on',
          },
        },
        user.role === 'Ops' ? '/home' : undefined,
      );
      setPickupOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenRecord() {
    setBusy(true);
    setError('');
    try {
      await run({ action: 'order.record.open', id: o.id, data: {} });
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleVehicleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await run({ action: 'order.vehicle', id: o.id, data: d });
      setVehicleOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleEditPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editPayment) return;
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await run({ action: 'payment.edit', id: editPayment.id, data: d });
      setEditPayment(null);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReversePayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reversePayment) return;
    const reason = String(new FormData(e.currentTarget).get('reason') || '');
    setBusy(true);
    setError('');
    try {
      await run({ action: 'payment.reverse', id: reversePayment.id, data: { reason } });
      setReversePayment(null);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={o.farmerName}
        backTo="/home"
        meta={
          <div className="order-header-meta">
            <span className="order-header-number tabular">{o.number}</span>
            <StatusChip order={o} />
          </div>
        }
      />

      {error &&
        !pickupOpen &&
        !vehicleOpen &&
        !rejectOpen &&
        !editPayment &&
        !reversePayment && (
          <Banner tone="error" onDismiss={() => setError('')}>
            {error}
          </Banner>
        )}

      {isPickedUp && user.role === 'Admin' && (
        <Card>
          <div className="closed-record-bar">
            <div className="closed-record-copy">
              <div className="closed-record-heading">
                {o.recordOpen ? <FolderOpen size={18} strokeWidth={1.75} /> : <Lock size={18} strokeWidth={1.75} />}
                <strong>{o.recordOpen ? t('Historical record opened (read-only)') : t('Closed record')}</strong>
              </div>
              <p>
                {o.recordOpen
                  ? `${t('Operational editing remains locked. Payment settlement and corrections are still available.')}${
                      o.recordOpenedAt
                        ? ` · ${s.users.find((u) => u.id === o.recordOpenedBy)?.name || t('Admin')} · ${formatIST(o.recordOpenedAt)}`
                        : ''
                    }`
                  : t('This order has been picked up and is closed for operational editing. Open the record to inspect historical details in read-only mode.')}
              </p>
            </div>
            {!o.recordOpen && (
              <button type="button" onClick={() => void handleOpenRecord()} disabled={busy}>
                <FolderOpen size={16} />
                {busy ? t('Loading') : t('Open Record')}
              </button>
            )}
          </div>
        </Card>
      )}

      <div className="detail-grid">
        {/* Left summary column */}
        <div className="detail-col">
          <Card>
            <div className="form-stack">
              {o.status === 'Approved' && o.token && (
                <div className="ticket-box">
                  <div className="ticket-qr">
                    <QRCodeSVG value={o.token} size={156} />
                  </div>
                  <div className="ticket-token">{o.token.match(/.{1,4}/g)?.join('-')}</div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await copyText(o.token);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      } catch {
                        setError(t('Could not copy. Select the token and copy it.'));
                      }
                    }}
                  >
                    {t(copied ? 'Copied' : 'Copy token')}
                  </button>
                  <small>
                    {t('Valid pickup window')}: {formatDateShort(tokenWindow(o.date).from)} –{' '}
                    {formatDateShort(new Date(Date.parse(tokenWindow(o.date).until) - 1).toISOString())}
                  </small>
                  <small>{t('Show this pass at the gate')}</small>
                </div>
              )}

              <div>
                <div className="money-row">
                  <span>{t('Total')}</span>
                  <strong className="tabular">{money(o.total)}</strong>
                </div>
                <div className="money-row">
                  <span>{t('Received')}</span>
                  <strong className="tabular">{money(o.received)}</strong>
                </div>
                <div
                  className="money-row"
                  style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 6 }}
                >
                  <span>{t('Balance due')}</span>
                  <span className="money-due tabular">
                    {rejected
                      ? t('Rejected — nothing due')
                      : o.status === 'Requested'
                        ? t('Estimate — awaiting approval')
                        : money(remaining)}
                  </span>
                </div>
              </div>

              <div className="action-stack">
                {user.role !== 'Sales' && o.status === 'Requested' && (
                  <button
                    type="submit"
                    form="approved-values-form"
                    value="approve"
                    className="btn primary"
                    disabled={busy}
                  >
                    <Check size={16} />
                    {busy ? t('Saving…') : t('Approve order')}
                  </button>
                )}

                {canManagePayments &&
                  remaining > 0 &&
                  ['Approved', 'Picked up'].includes(o.status) && (
                    <Link className="btn primary" to={`/pay/${o.id}`}>
                      <Wallet size={16} />
                      {t('Record payment')}
                    </Link>
                  )}

                {user.role !== 'Sales' && o.status === 'Approved' && (
                  <button type="button" className="btn" onClick={() => setPickupOpen(true)}>
                    <Truck size={16} />
                    {t('Mark picked up')}
                  </button>
                )}

                {o.invoice && (
                  <Link className="btn" to={`/invoice/${o.id}`}>
                    <FileText size={16} />
                    {t('View invoice')}
                  </Link>
                )}

                {canShareWhatsapp && (
                  <a
                    className="btn"
                    target="_blank"
                    rel="noreferrer"
                    href={buildWhatsappOrderLink(
                      o,
                      o.invoice?.publicUrl,
                      s.farmers.find((f) => f.id === o.farmerId)?.mobile,
                    )}
                  >
                    <Share2 size={16} />
                    {t('Share on WhatsApp')}
                  </a>
                )}

                {canReject && (
                  <div className="detail-danger-zone">
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ width: '100%' }}
                      onClick={() => setRejectOpen(true)}
                    >
                      <X size={16} />
                      {t('Reject order')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Right details column */}
        <div className="detail-col">
          {!isClosedAdminRecord && (
            <>
              {/* Approved values form — editable only on Requested/Approved by Ops/Admin */}
              <Card>
                <Form
                  id="approved-values-form"
                  onSubmit={handleApprovedValuesSubmit}
                  className="form-stack"
                >
                  <h2>{t('Approved values')}</h2>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="ord-approved-kg">{t('Approved quantity (kg)')}</label>
                      <input
                        id="ord-approved-kg"
                        name="kg"
                        type="number"
                        inputMode="decimal"
                        step="1"
                        min={s.settings.minKg}
                        max={s.settings.maxKg}
                        value={approvedKg}
                        onChange={(e) => setApprovedKg(e.target.value)}
                        disabled={!canEditApproved}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="ord-approved-date">{t('Pickup date')}</label>
                      <DatePicker
                        id="ord-approved-date"
                        name="date"
                        value={approvedDate}
                        onChange={setApprovedDate}
                        activityDates={activityDates}
                        disabled={!canEditApproved}
                        required
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="ord-approved-remarks">{t('Remarks')}</label>
                    <input
                      id="ord-approved-remarks"
                      name="remarks"
                      value={approvedRemarks}
                      onChange={(e) => setApprovedRemarks(e.target.value)}
                      disabled={!canEditApproved}
                    />
                  </div>
                  {canEditApproved && (
                    <>
                      <button type="submit" value="save" disabled={busy}>
                        {busy ? t('Saving…') : t('Save details')}
                      </button>
                      <small>
                        {t('Whole kilograms within settings limits')}: {s.settings.minKg}–{s.settings.maxKg} kg
                      </small>
                    </>
                  )}
                  {user.role !== 'Sales' && o.status === 'Requested' && (
                    <div className="review-actions">
                      <div className="review-actions-main" style={{ marginLeft: 'auto' }}>
                        <button
                          type="button"
                          className="btn-danger"
                          disabled={busy}
                          onClick={() => setRejectOpen(true)}
                        >
                          <X size={16} />
                          {t('Reject order')}
                        </button>
                        <button
                          type="submit"
                          value="approve"
                          className="primary"
                          disabled={busy}
                        >
                          <Check size={16} />
                          {busy ? t('Saving…') : t('Approve order')}
                        </button>
                      </div>
                    </div>
                  )}
                </Form>
              </Card>

              <Card>
                <div className="card-head">
                  <h2>{t('Order details')}</h2>
                </div>
                <div className="kv-grid">
                  <div className="kv-item">
                    <span className="kv-label">{t('Quantity')}</span>
                    <span className={`kv-val tabular ${qtyChanged ? 'kv-changed' : ''}`}>
                      {o.kg.toLocaleString('en-IN')} kg
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t('Pickup date')}</span>
                    <span className={`kv-val ${dateChanged ? 'kv-changed' : ''}`}>
                      {formatDateShort(o.date)}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t('Rate locked')}</span>
                    <span className="kv-val tabular">{money(o.rate)} / kg</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">GST</span>
                    <span className="kv-val">{o.gst}%</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">{t('Original request')}</span>
                    <span className="kv-val tabular">
                      {o.requestedKg.toLocaleString('en-IN')} kg · {formatDateShort(o.requestedDate)}
                    </span>
                  </div>
                  {o.remarks && (
                    <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                      <span className="kv-label">{t('Remarks')}</span>
                      <span className="kv-val">{o.remarks}</span>
                    </div>
                  )}
                  {o.reason && (
                    <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
                      <span className="kv-label">{t('Reason')}</span>
                      <span className="kv-val">{o.reason}</span>
                    </div>
                  )}
                  {rejected && rejectedActorId && (
                    <div className="kv-item">
                      <span className="kv-label">{t('Rejected by')}</span>
                      <span className="kv-val">
                        {s.users.find((u) => u.id === rejectedActorId)?.name || t('Unknown user')}
                      </span>
                    </div>
                  )}
                  {rejected && o.rejectedAt && (
                    <div className="kv-item">
                      <span className="kv-label">{t('Rejected at')}</span>
                      <span className="kv-val">
                        <RelativeTime iso={o.rejectedAt} showExact />
                      </span>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <div className="card-head">
                  <h2>{t('Vehicle and driver')}</h2>
                  {canEditVehicle && (
                    <button type="button" className="btn-sm" onClick={() => setVehicleOpen(true)}>
                      <Pencil size={14} />
                      {t('Add vehicle details')}
                    </button>
                  )}
                </div>
                {o.vehicle || o.driver ? (
                  <div className="kv-grid">
                    <div className="kv-item">
                      <span className="kv-label">{t('vehicle')}</span>
                      <span className="kv-val">{o.vehicle || '—'}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{t('vehicleType')}</span>
                      <span className="kv-val">{o.vehicleType || '—'}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{t('driver')}</span>
                      <span className="kv-val">{o.driver || '—'}</span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{t('driverMobile')}</span>
                      <span className="kv-val tabular">{o.driverMobile || '—'}</span>
                    </div>
                  </div>
                ) : (
                  <p>{t('No vehicle assigned')}</p>
                )}
              </Card>

              {(o.pickedAt || o.loadedKg) && (
                <Card>
                  <div className="card-head">
                    <h2>{t('Pickup details')}</h2>
                  </div>
                  <div className="kv-grid">
                    <div className="kv-item">
                      <span className="kv-label">{t('Loaded weight (kg)')}</span>
                      <span className="kv-val tabular">
                        {o.loadedKg ? `${o.loadedKg.toLocaleString('en-IN')} kg` : '—'}
                      </span>
                    </div>
                    <div className="kv-item">
                      <span className="kv-label">{t('Picked up')}</span>
                      <span className="kv-val">
                        <RelativeTime iso={o.pickedAt} showExact />
                      </span>
                    </div>
                  </div>
                </Card>
              )}
            </>
          )}

          <Card>
            <div className="card-head">
              <h2>{t('Payment history')}</h2>
            </div>
            {payments.length ? (
              <div className="payment-history-list">
                {payments.map((p) => (
                  <div key={p.id} className="payment-history-item">
                    <div>
                      <strong
                        className="tabular"
                        style={{ color: p.amount < 0 ? 'var(--danger)' : 'var(--text)' }}
                      >
                        {money(p.amount)} · {t(p.mode)}
                      </strong>
                      <small style={{ display: 'block' }}>
                        {formatIST(p.at)}
                        {p.reference ? ` · ${p.reference}` : ''}
                        {p.reverses ? ` · ${t('Reversal')}` : ''}
                      </small>
                      {p.note && <p style={{ marginTop: 4 }}>{p.note}</p>}
                    </div>
                    {canManagePayments &&
                      p.amount > 0 &&
                      !payments.some((r) => r.reverses === p.id) && (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button type="button" className="btn-sm" onClick={() => setEditPayment(p)}>
                            <Pencil size={14} />
                            {t('Edit payment')}
                          </button>
                          <button
                            type="button"
                            className="btn-sm btn-danger"
                            onClick={() => setReversePayment(p)}
                          >
                            <RotateCcw size={14} />
                            {t('Reverse payment')}
                          </button>
                        </div>
                      )}
                  </div>
                ))}
              </div>
            ) : (
              <p>{t('No payments recorded yet.')}</p>
            )}
          </Card>
        </div>
      </div>

      {/* Focused Pickup Sheet */}
      <Sheet open={pickupOpen} title={t('Mark picked up')} onClose={() => setPickupOpen(false)}>
        <Form onSubmit={handlePickupSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="pickup-kg">{t('Loaded weight (kg)')}</label>
            <input
              id="pickup-kg"
              name="loadedKg"
              type="number"
              inputMode="decimal"
              step="0.001"
              value={loadedKg}
              onChange={(e) => setLoadedKg(e.target.value)}
              min="0.001"
              required
            />
          </div>
          <p>
            {t('Billed quantity')}: {o.kg} kg · {money(o.total)}
          </p>
          {variance && (
            <Banner tone="warn">
              {t('Loaded weight differs from approved quantity')}: {Number(loadedKg) - o.kg} kg (
              {(((Number(loadedKg) - o.kg) / o.kg) * 100).toFixed(1)}%).{' '}
              {t('Admin override required.')}
            </Banner>
          )}
          {variance && (
            <div className="field">
              <label htmlFor="variance-reason">{t('Weight variance reason')}</label>
              <input id="variance-reason" name="varianceReason" required />
              {user.role === 'Admin' && (
                <label>
                  <input type="checkbox" name="varianceOverride" required />{' '}
                  {t('Approve weight variance')}
                </label>
              )}
            </div>
          )}
          {error && <Banner tone="error">{error}</Banner>}
          {remaining > 0 && (
            <div className="field">
              <label htmlFor="pickup-reason">{t('Reason for credit release')}</label>
              <input id="pickup-reason" name="reason" required />
            </div>
          )}
          <button type="submit" className="primary" disabled={busy || (variance && user.role !== 'Admin')}>
            <Check size={16} />
            {busy ? t('Saving…') : t('Confirm pickup')}
          </button>
        </Form>
      </Sheet>

      {/* Unified Reject Order Sheet */}
      <Sheet open={rejectOpen} title={t('Reject order')} onClose={() => setRejectOpen(false)}>
        <Form onSubmit={handleRejectSubmit} className="form-stack">
          {error && <Banner tone="error">{error}</Banner>}
          {o.received > 0 && (
            <Banner tone="warn">
              {t('Money has been received. Rejecting does not issue a refund.')}
            </Banner>
          )}
          <div className="field">
            <label htmlFor="reject-reason">{t('Rejection reason')}</label>
            <input id="reject-reason" name="reason" required />
          </div>
          <button type="submit" className="btn-danger" disabled={busy}>
            {busy ? t('Saving…') : t('Confirm rejection')}
          </button>
        </Form>
      </Sheet>

      {/* Vehicle Sheet */}
      <Sheet open={vehicleOpen} title={t('Vehicle and driver')} onClose={() => setVehicleOpen(false)}>
        <Form onSubmit={handleVehicleSubmit} className="form-stack">
          {error && <Banner tone="error">{error}</Banner>}
          {(['vehicle', 'vehicleType', 'driver', 'driverMobile'] as const).map((k) => (
            <div className="field" key={k}>
              <label htmlFor={`veh-${k}`}>{t(k)}</label>
              <input
                id={`veh-${k}`}
                name={k}
                type={k === 'driverMobile' ? 'tel' : 'text'}
                inputMode={k === 'driverMobile' ? 'numeric' : undefined}
                defaultValue={o[k]}
              />
            </div>
          ))}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? t('Saving…') : t('Save')}
          </button>
        </Form>
      </Sheet>

      {/* Edit Payment Sheet */}
      <Sheet open={Boolean(editPayment)} title={t('Edit payment')} onClose={() => setEditPayment(null)}>
        {editPayment && (
          <Form onSubmit={handleEditPayment} className="form-stack">
            {error && <Banner tone="error">{error}</Banner>}
            <div className="field">
              <label htmlFor="ep-mode">{t('Mode')}</label>
              <select id="ep-mode" name="mode" defaultValue={editPayment.mode}>
                <option value="Cash">{t('Cash')}</option>
                <option value="UPI">{t('UPI')}</option>
                <option value="Bank">{t('Bank')}</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ep-ref">{t('Reference')}</label>
              <input id="ep-ref" name="reference" defaultValue={editPayment.reference} />
            </div>
            <div className="field">
              <label htmlFor="ep-note">{t('Note')}</label>
              <input id="ep-note" name="note" defaultValue={editPayment.note} />
            </div>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? t('Saving…') : t('Save')}
            </button>
          </Form>
        )}
      </Sheet>

      {/* Reverse Payment Sheet */}
      <Sheet
        open={Boolean(reversePayment)}
        title={t('Reverse payment')}
        onClose={() => setReversePayment(null)}
      >
        {reversePayment && (
          <Form onSubmit={handleReversePayment} className="form-stack">
            {error && <Banner tone="error">{error}</Banner>}
            <p>
              <strong className="tabular">{money(reversePayment.amount)}</strong> ·{' '}
              {t(reversePayment.mode)}
            </p>
            <div className="field">
              <label htmlFor="rev-reason">{t('Reversal reason')}</label>
              <input id="rev-reason" name="reason" required />
            </div>
            <button type="submit" className="btn-danger" disabled={busy}>
              {busy ? t('Saving…') : t('Confirm reversal')}
            </button>
          </Form>
        )}
      </Sheet>
    </>
  );
}

export function ReviewOrderPage({
  o,
  user,
  run,
  activityDates,
  settings,
}: {
  o: Order;
  user: User;
  run: (c: Command, destination?: string) => Promise<string | undefined>;
  activityDates?: Set<string>;
  settings: Settings;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reviewDate, setReviewDate] = useState(o.date);
  const [reviewKg, setReviewKg] = useState(String(o.kg));
  const [remarks, setRemarks] = useState(o.remarks);
  useUnsavedGuard(reviewDate !== o.date || Number(reviewKg) !== o.kg || remarks !== o.remarks);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    const approve = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'approve';
    setBusy(true);
    setError('');
    try {
      await run(
        {
          action: approve ? 'order.approve' : 'order.edit',
          id: o.id,
          data: { kg: Number(d.kg), date: reviewDate || d.date, remarks: d.remarks || '' },
        },
        approve ? '/order/:id' : undefined,
      );
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason') || '');
    setBusy(true);
    setError('');
    try {
      await run(
        { action: 'order.reject', id: o.id, data: { reason } },
        user.role === 'Ops' ? '/home' : '/order/:id',
      );
      setRejectOpen(false);
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t('Approve order')}
        backTo={`/order/${o.id}`}
        meta={
          <div className="order-header-meta">
            <span className="order-header-number tabular">
              {o.number} · {o.farmerName}
            </span>
            <StatusChip order={o} />
          </div>
        }
      />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <div className="detail-grid">
        <Card>
          <div className="form-stack">
            <h2>{t('Original request')}</h2>
            <div className="kv-grid">
              <div className="kv-item">
                <span className="kv-label">{t('Farmer')}</span>
                <span className="kv-val">{o.farmerName}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">{t('Order')}</span>
                <span className="kv-val tabular">{o.number}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">{t('Quantity')}</span>
                <span className="kv-val tabular">{o.requestedKg.toLocaleString('en-IN')} kg</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">{t('Pickup date')}</span>
                <span className="kv-val">{formatDateShort(o.requestedDate)}</span>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <Form id="review-form" onSubmit={handleSave} className="form-stack">
            <h2>{t('Approved values')}</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rev-kg">{t('Approved quantity (kg)')}</label>
                <input
                  id="rev-kg"
                  name="kg"
                  type="number"
                  inputMode="decimal"
                  step="1"
                  min={settings.minKg}
                  max={settings.maxKg}
                  value={reviewKg}
                  onChange={(e) => setReviewKg(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="rev-date">{t('Pickup date')}</label>
                <DatePicker
                  id="rev-date"
                  name="date"
                  value={reviewDate}
                  onChange={setReviewDate}
                  activityDates={activityDates}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="rev-remarks">{t('Remarks')}</label>
              <input
                id="rev-remarks"
                name="remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
            <button type="submit" disabled={busy}>
              {busy ? t('Saving…') : t('Save details')}
            </button>
            <small>
              {t('Whole kilograms within settings limits')}: {settings.minKg}–{settings.maxKg} kg
            </small>
          </Form>
        </Card>
      </div>

      {o.status === 'Requested' && (
        <div className="sticky-footer">
          <button
            type="button"
            className="btn-danger"
            disabled={busy}
            onClick={() => setRejectOpen(true)}
          >
            <X size={16} />
            {t('Reject order')}
          </button>
          <button type="submit" form="review-form" value="approve" className="primary" disabled={busy}>
            <Check size={16} />
            {busy ? t('Saving…') : t('Approve order')}
          </button>
        </div>
      )}

      <Sheet open={rejectOpen} title={t('Reject order')} onClose={() => setRejectOpen(false)}>
        <Form onSubmit={handleReject} className="form-stack">
          {error && <Banner tone="error">{error}</Banner>}
          {o.received > 0 && (
            <Banner tone="warn">
              {t('Money has been received. Rejecting does not issue a refund.')}
            </Banner>
          )}
          <div className="field">
            <label htmlFor="reject-reason">{t('Rejection reason')}</label>
            <input id="reject-reason" name="reason" required />
          </div>
          <button type="submit" className="btn-danger" disabled={busy}>
            {busy ? t('Saving…') : t('Confirm rejection')}
          </button>
        </Form>
      </Sheet>
    </>
  );
}

export function RecordPaymentPage({
  o,
  run,
}: {
  o: Order;
  run: (c: Command, destination?: string) => Promise<string | undefined>;
}) {
  const remaining = due(o);
  const [amount, setAmount] = useState(String(remaining / 100));
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Bank'>('Cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useUnsavedGuard(amount !== String(remaining / 100) || Boolean(reference || note) || mode !== 'Cash');

  if (!['Approved', 'Picked up'].includes(o.status)) {
    return (
      <>
        <PageHeader
          title={t('Record payment')}
          backTo={`/order/${o.id}`}
          meta={
            <span className="order-header-number tabular">
              {o.farmerName} · {o.number}
            </span>
          }
        />
        <Card>
          <div className="empty-state">
            <h3>{t('Record payment unavailable until approved')}</h3>
            <Link to={`/order/${o.id}`} className="btn primary">
              {t('Back')}
            </Link>
          </div>
        </Card>
      </>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const paise = Math.round(Number(amount) * 100);
    if (!Number.isFinite(paise) || paise <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    if (paise > remaining) {
      setError('Payment exceeds balance due.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await run(
        {
          action: 'payment.create',
          id: o.id,
          data: { amount: paise, mode, reference: reference.trim(), note: note.trim() },
        },
        `/order/${o.id}`,
      );
    } catch (err) {
      setError(humanizeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t('Record payment')}
        backTo={`/order/${o.id}`}
        meta={
          <span className="order-header-number tabular">
            {o.farmerName} · {o.number}
          </span>
        }
      />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <Form onSubmit={handleSubmit} className="form-stack">
        <Card>
          <div className="form-stack">
            <div className="payment-due-banner">
              <small>{t('Balance due')}</small>
              <div className="money-due tabular">{money(remaining)}</div>
            </div>

            <div className="field">
              <label htmlFor="pay-amount">{t('Amount (₹)')}</label>
              <input
                id="pay-amount"
                className="input-lg"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                max={remaining / 100}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              <div className="filter-chips" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="filter-pill"
                  aria-pressed={Number(amount) === remaining / 100}
                  onClick={() => setAmount(String(remaining / 100))}
                >
                  {t('Full due')} ({money(remaining)})
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">{t('Mode')}</span>
              <SegmentedControl
                label={t('Mode')}
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'Cash', label: t('Cash') },
                  { value: 'UPI', label: t('UPI') },
                  { value: 'Bank', label: t('Bank') },
                ]}
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="pay-ref">{t('Reference')}</label>
                <input
                  id="pay-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  required={mode !== 'Cash'}
                  placeholder={t(mode === 'Cash' ? 'Optional receipt number' : 'Required UTR / reference')}
                />
              </div>
              <div className="field">
                <label htmlFor="pay-note">{t('Note')}</label>
                <input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
          </div>
        </Card>

        <div className="sticky-footer">
          <Link to={`/order/${o.id}`} className="btn">
            {t('Cancel')}
          </Link>
          <button type="submit" className="primary" disabled={busy}>
            <Check size={16} />
            {busy ? t('Saving…') : t('Save payment')}
          </button>
        </div>
      </Form>
    </>
  );
}
