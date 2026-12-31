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
  Mail,
  Upload,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import {
  money,
  due,
  type State,
  type Order,
  type User,
  type Command,
  type Payment,
} from '../../../../packages/shared/src/index';
import { demo } from '../api';
import { t } from '../i18n';
import {
  buildWhatsappOrderLink,
  compressImageToDataUrl,
  formatDateShort,
  formatIST,
} from '../utils/format';
import {
  Banner,
  Card,
  PageHeader,
  PhotoViewer,
  RelativeTime,
  SegmentedControl,
  Sheet,
  StatusChip,
} from '../components/ui';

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
  const [viewerSrc, setViewerSrc] = useState<string | null>(null);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editPayment, setEditPayment] = useState<Payment | null>(null);
  const [reversePayment, setReversePayment] = useState<Payment | null>(null);
  const [pickupPhoto, setPickupPhoto] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const payments = s.payments.filter((p) => p.orderId === o.id);
  const remaining = due(o);
  const qtyChanged = o.requestedKg !== o.kg;
  const dateChanged = o.requestedDate !== o.date;

  async function handlePickupPhoto(file?: File) {
    if (!file) return;
    setError('');
    try {
      setPickupPhoto(await compressImageToDataUrl(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handlePickupSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await run({
        action: 'order.pickup',
        id: o.id,
        data: {
          loadedKg: Number(d.loadedKg),
          reason: String(d.reason || ''),
          photo: pickupPhoto,
        },
      });
      setPickupPhoto('');
      setPickupOpen(false);
    } catch (err) {
      setError((err as Error).message);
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
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get('reason') || '');
    setBusy(true);
    setError('');
    try {
      await run({ action: 'order.cancel', id: o.id, data: { reason } });
      setCancelOpen(false);
    } catch (err) {
      setError((err as Error).message);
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
      setError((err as Error).message);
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
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const canCancel =
    o.status === 'Requested' || (o.status === 'Approved' && user.role !== 'Sales');

  return (
    <>
      <PageHeader
        title={o.farmerName}
        backTo="/home"
        badge={<StatusChip order={o} />}
        action={<span className="chip tabular">{o.number}</span>}
      />

      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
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
                  <div className="ticket-token">{o.token}</div>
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
                  <span className="money-due tabular">{money(remaining)}</span>
                </div>
              </div>

              <div className="action-stack">
                {user.role !== 'Sales' && o.status === 'Requested' && (
                  <Link className="btn primary" to={`/review/${o.id}`}>
                    <Pencil size={16} />
                    {t('Review order')}
                  </Link>
                )}
                {user.role !== 'Sales' &&
                  remaining > 0 &&
                  ['Requested', 'Approved', 'Picked up'].includes(o.status) && (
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
                <a
                  className="btn"
                  target="_blank"
                  rel="noreferrer"
                  href={buildWhatsappOrderLink(
                    o,
                    !demo && o.invoice ? `${window.location.origin}/invoice/${o.id}` : undefined,
                  )}
                >
                  <Share2 size={16} />
                  {t('Share on WhatsApp')}
                </a>
                {user.role !== 'Sales' && o.invoice && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => run({ action: 'invoice.resend', id: o.id, data: {} })}
                  >
                    <Mail size={16} />
                    {t('Resend email')} {demo ? `(${t('DEMO')})` : ''}
                  </button>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Right details column */}
        <div className="detail-col">
          <Card>
            <div className="card-head">
              <h2>{t('Order details')}</h2>
              {user.role !== 'Sales' && ['Requested', 'Approved'].includes(o.status) && (
                <Link to={`/review/${o.id}`} className="btn btn-sm">
                  <Pencil size={14} />
                  {t('Review order')}
                </Link>
              )}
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
                <span className="kv-val tabular">
                  {money(o.rate)} / kg · GST {o.gst}%
                </span>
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
                  <span className="kv-label">{t('Note')}</span>
                  <span className="kv-val">{o.reason}</span>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h2>{t('Vehicle and driver')}</h2>
              {['Requested', 'Approved'].includes(o.status) && (
                <button type="button" className="btn-sm" onClick={() => setVehicleOpen(true)}>
                  <Pencil size={14} />
                  {t('Assign vehicle')}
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

          {(o.pickedAt || o.photo || o.loadedKg) && (
            <Card>
              <div className="card-head">
                <h2>{t('Pickup details')}</h2>
              </div>
              <div className="kv-grid">
                <div className="kv-item">
                  <span className="kv-label">{t('Loaded weight (kg)')}</span>
                  <span className="kv-val tabular">{o.loadedKg ? `${o.loadedKg} kg` : '—'}</span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">{t('Picked up')}</span>
                  <span className="kv-val">
                    <RelativeTime iso={o.pickedAt} showExact />
                  </span>
                </div>
              </div>
              {o.photo && (
                <div style={{ marginTop: 14 }}>
                  <img
                    className="photo-thumb"
                    src={o.photo}
                    alt={t('Pickup details')}
                    onClick={() => setViewerSrc(o.photo!)}
                  />
                </div>
              )}
            </Card>
          )}

          <Card>
            <div className="card-head">
              <h2>{t('Payment history')}</h2>
            </div>
            {payments.length ? (
              <div className="form-stack">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      paddingBottom: 14,
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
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
                      {p.photo && (
                        <img
                          className="photo-thumb"
                          src={p.photo}
                          alt={t('Payment photo')}
                          onClick={() => setViewerSrc(p.photo)}
                        />
                      )}
                    </div>
                    {user.role !== 'Sales' &&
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

          {canCancel && (
            <Card>
              <button
                type="button"
                className="btn-danger"
                onClick={() => setCancelOpen(true)}
              >
                <X size={16} />
                {t('Cancel order')}
              </button>
            </Card>
          )}
        </div>
      </div>

      {/* Focused Pickup Sheet */}
      <Sheet open={pickupOpen} title={t('Mark picked up')} onClose={() => setPickupOpen(false)}>
        <form onSubmit={handlePickupSubmit} className="form-stack">
          <div className="field">
            <label htmlFor="pickup-kg">{t('Loaded weight (kg)')}</label>
            <input
              id="pickup-kg"
              name="loadedKg"
              type="number"
              inputMode="decimal"
              step="0.001"
              defaultValue={o.kg}
              required
            />
          </div>
          {remaining > 0 && (
            <div className="field">
              <label htmlFor="pickup-reason">{t('Reason for credit release')}</label>
              <input id="pickup-reason" name="reason" required />
            </div>
          )}
          <div className="field">
            <label htmlFor="pickup-photo">{t('Vehicle photo (optional)')}</label>
            <div className="file-drop">
              <Upload size={18} />
              <input
                id="pickup-photo"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handlePickupPhoto(e.target.files?.[0])}
              />
            </div>
            {pickupPhoto && (
              <img src={pickupPhoto} className="photo-preview" alt={t('Photo preview')} />
            )}
          </div>
          <button type="submit" className="primary" disabled={busy}>
            <Check size={16} />
            {busy ? t('Saving…') : t('Confirm pickup')}
          </button>
        </form>
      </Sheet>

      {/* Vehicle Sheet */}
      <Sheet
        open={vehicleOpen}
        title={t('Vehicle and driver')}
        onClose={() => setVehicleOpen(false)}
      >
        <form onSubmit={handleVehicleSubmit} className="form-stack">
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
        </form>
      </Sheet>

      {/* Cancel Order Sheet */}
      <Sheet open={cancelOpen} title={t('Cancel order')} onClose={() => setCancelOpen(false)}>
        <form onSubmit={handleCancelSubmit} className="form-stack">
          {o.received > 0 && (
            <Banner tone="warn">
              {t('Money has been received. Cancelling does not issue a refund.')}
            </Banner>
          )}
          <div className="field">
            <label htmlFor="cancel-reason">{t('Cancellation reason')}</label>
            <input id="cancel-reason" name="reason" required />
          </div>
          <button type="submit" className="btn-danger" disabled={busy}>
            {busy ? t('Saving…') : t('Confirm cancellation')}
          </button>
        </form>
      </Sheet>

      {/* Edit Payment Sheet */}
      <Sheet
        open={Boolean(editPayment)}
        title={t('Edit payment')}
        onClose={() => setEditPayment(null)}
      >
        {editPayment && (
          <form onSubmit={handleEditPayment} className="form-stack">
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
          </form>
        )}
      </Sheet>

      {/* Reverse Payment Sheet */}
      <Sheet
        open={Boolean(reversePayment)}
        title={t('Reverse payment')}
        onClose={() => setReversePayment(null)}
      >
        {reversePayment && (
          <form onSubmit={handleReversePayment} className="form-stack">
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
          </form>
        )}
      </Sheet>

      <PhotoViewer src={viewerSrc} onClose={() => setViewerSrc(null)} />
    </>
  );
}

export function ReviewOrderPage({
  o,
  run,
}: {
  o: Order;
  run: (c: Command, destination?: string) => Promise<string | undefined>;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await run({
        action: 'order.edit',
        id: o.id,
        data: { kg: Number(d.kg), date: d.date, remarks: d.remarks || '' },
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    setBusy(true);
    setError('');
    try {
      await run({ action: 'order.approve', id: o.id, data: {} }, '/order/:id');
    } catch (err) {
      setError((err as Error).message);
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
      await run({ action: 'order.reject', id: o.id, data: { reason } }, '/order/:id');
      setRejectOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('Review order')} backTo={`/order/${o.id}`} badge={<StatusChip order={o} />} />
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
          <form onSubmit={handleSave} className="form-stack">
            <h2>{t('Approved values')}</h2>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rev-kg">{t('Approved quantity (kg)')}</label>
                <input
                  id="rev-kg"
                  name="kg"
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  defaultValue={o.kg}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="rev-date">{t('Pickup date')}</label>
                <input id="rev-date" name="date" type="date" defaultValue={o.date} required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="rev-remarks">{t('Remarks')}</label>
              <input id="rev-remarks" name="remarks" defaultValue={o.remarks} />
            </div>
            <div className="action-row">
              <button type="submit" disabled={busy}>
                {busy ? t('Saving…') : t('Save details')}
              </button>
              {o.status === 'Requested' && (
                <>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={handleApprove}
                  >
                    <Check size={16} />
                    {t('Approve order')}
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={busy}
                    onClick={() => setRejectOpen(true)}
                  >
                    <X size={16} />
                    {t('Reject order')}
                  </button>
                </>
              )}
            </div>
          </form>
        </Card>
      </div>

      <Sheet open={rejectOpen} title={t('Reject order')} onClose={() => setRejectOpen(false)}>
        <form onSubmit={handleReject} className="form-stack">
          <div className="field">
            <label htmlFor="reject-reason">{t('Rejection reason')}</label>
            <input id="reject-reason" name="reason" required />
          </div>
          <button type="submit" className="btn-danger" disabled={busy}>
            {busy ? t('Saving…') : t('Confirm rejection')}
          </button>
        </form>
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
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(file?: File) {
    if (!file) return;
    setError('');
    try {
      setPhoto(await compressImageToDataUrl(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const paise = Math.round(Number(amount) * 100);
    if (!Number.isFinite(paise) || paise <= 0) {
      setError('Enter a valid amount.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await run(
        {
          action: 'payment.create',
          id: o.id,
          data: { amount: paise, mode, reference, note, photo },
        },
        `/order/${o.id}`,
      );
      setPhoto('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title={t('Record payment')} backTo={`/order/${o.id}`} />
      {error && (
        <Banner tone="error" onDismiss={() => setError('')}>
          {error}
        </Banner>
      )}

      <form onSubmit={handleSubmit} className="form-stack">
        <Card>
          <div className="form-stack">
            <div>
              <h3>{o.farmerName}</h3>
              <small className="tabular">
                {o.number} · {t('Balance due')}: {money(remaining)}
              </small>
            </div>

            <div className="field">
              <label htmlFor="pay-amount">{t('Amount (₹)')}</label>
              <input
                id="pay-amount"
                className="input-lg"
                type="number"
                inputMode="decimal"
                step="0.01"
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
                  placeholder="Optional UTR / receipt #"
                />
              </div>
              <div className="field">
                <label htmlFor="pay-note">{t('Note')}</label>
                <input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>

            <div className="field">
              <label htmlFor="pay-photo">
                {t('Payment photo')} {mode === 'UPI' ? '*' : ''}
              </label>
              <div className="file-drop">
                <Upload size={18} />
                <input
                  id="pay-photo"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
              </div>
              {photo && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
                  <img src={photo} className="photo-preview" alt={t('Photo preview')} />
                  <button type="button" className="btn-sm" onClick={() => setPhoto('')}>
                    {t('Retry photo')}
                  </button>
                </div>
              )}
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
      </form>
    </>
  );
}
