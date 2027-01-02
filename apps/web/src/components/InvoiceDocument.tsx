import { Download, Printer } from 'lucide-react';
import {
  isRejectedStatus,
  money,
  orderStatusLabel,
  type LegacyStatus,
  type Order,
  type Settings,
} from '../../../../packages/shared/src/index';
import { t } from '../i18n';
import { formatDateShort, formatIST } from '../utils/format';
import { Banner } from './ui';

export interface InvoiceDocumentData {
  invoiceNumber: string;
  invoiceDate: string;
  revisedAt?: string;
  orderNumber: string;
  orderDate: string;
  loadedKg?: number;
  status: LegacyStatus;
  kg: number;
  rate: number;
  gst: number;
  total: number;
  received: number;
  balance: number;
  business: Pick<
    Settings,
    | 'name'
    | 'legalName'
    | 'address'
    | 'phone'
    | 'email'
    | 'gstin'
    | 'pan'
    | 'logo'
    | 'bank'
    | 'upi'
    | 'paymentNote'
  >;
  farmerName: string;
  farmerLocation?: string;
  payments: {
    id: string;
    amount: number;
    mode: string;
    reference: string;
    at: string;
    reverses?: string;
  }[];
}

function chipToneFor(data: InvoiceDocumentData): string {
  if (data.status === 'Requested') return 'requested';
  if (isRejectedStatus(data.status)) return 'rejected';
  if (data.status === 'Picked up') return data.balance > 0 ? 'due' : 'picked-up';
  return data.balance === 0 ? 'picked-up' : data.received > 0 ? 'partial' : 'approved';
}

export function InvoiceDocument({
  data,
  downloading = false,
  downloadError = '',
  onDownload,
}: {
  data: InvoiceDocumentData;
  downloading?: boolean;
  downloadError?: string;
  onDownload: () => void;
}) {
  const b = data.business;
  const subtotal = Math.round(data.kg * data.rate);
  const taxAmount = Math.max(0, data.total - subtotal);
  const statusText = orderStatusLabel(
    {
      status: data.status as Order['status'],
      total: data.total,
      received: data.received,
    } as Order,
    t,
  );
  const rejected = isRejectedStatus(data.status);

  return (
    <article className="invoice-paper">
      {/* 1. Invoice header and invoice number */}
      <header className="invoice-section invoice-head-row">
        <div>
          <span className="invoice-eyebrow">INVOICE / चालान</span>
          <h2 className="invoice-number tabular">{data.invoiceNumber}</h2>
        </div>
        <div className="invoice-date-meta">
          <span className="kv-label">{t('Date')}</span>
          <strong className="tabular">{formatDateShort(data.invoiceDate)}</strong>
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
            <span className="kv-val">{data.farmerName}</span>
            {data.farmerLocation && <small>{data.farmerLocation}</small>}
          </div>
          <div className="kv-item">
            <span className="kv-label">{t('Order')}</span>
            <span className="kv-val tabular">{data.orderNumber}</span>
            <small className="tabular">
              {t('Pickup date')}: {formatDateShort(data.orderDate)}
              {data.loadedKg ? ` · ${t('Loaded')}: ${data.loadedKg.toLocaleString('en-IN')} kg` : ''}
            </small>
          </div>
        </div>
      </section>

      <span className={`chip chip-${chipToneFor(data)}`}>{statusText}</span>
      <p>
        {t('Billed quantity')}: {data.kg} kg
      </p>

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
                <td className="num-col tabular">{data.kg.toLocaleString('en-IN')} kg</td>
                <td className="num-col tabular">{money(data.rate)}</td>
                <td className="num-col tabular">{money(subtotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Tax and financial summary */}
      <section className="invoice-section invoice-summary">
        <div className="invoice-summary-box">
          {rejected ? (
            <strong>{t('Rejected — nothing due')}</strong>
          ) : (
            data.balance === 0 && <strong className="paid-stamp">{t('PAID IN FULL')}</strong>
          )}
          <div className="invoice-summary-row">
            <span>{t('Subtotal')} / उप-कुल</span>
            <span className="tabular">{money(subtotal)}</span>
          </div>
          <div className="invoice-summary-row">
            <span>GST / जीएसटी ({data.gst}%)</span>
            <span className="tabular">{money(taxAmount)}</span>
          </div>
          <div className="invoice-summary-row invoice-summary-total">
            <span>{t('Total')} / कुल</span>
            <span className="tabular">{money(data.total)}</span>
          </div>
          <div className="invoice-summary-row">
            <span>{t('Received')} / प्राप्त</span>
            <span className="tabular">{money(data.received)}</span>
          </div>
          <div className="invoice-summary-row invoice-summary-balance">
            <span>{t('Balance due')} / बकाया</span>
            <span className="tabular">{money(data.balance)}</span>
          </div>
        </div>
      </section>

      {/* 6. Payment history */}
      {data.payments.length > 0 && (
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
                {data.payments.map((p) => (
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
      {(b.bank || b.upi || b.paymentNote || data.revisedAt) && (
        <section className="invoice-section invoice-footer-notes">
          {(b.bank || b.upi) && (
            <p>
              <strong>{t('Bank & payment details')}:</strong>{' '}
              {[b.bank, b.upi ? `UPI: ${b.upi}` : ''].filter(Boolean).join(' · ')}
            </p>
          )}
          {b.paymentNote && <p>{b.paymentNote}</p>}
          {data.revisedAt && (
            <small>
              {t('Revised')}: {formatIST(data.revisedAt)}
            </small>
          )}
        </section>
      )}

      {/* 8. Print / Download PDF actions */}
      {downloadError && (
        <div className="no-print">
          <Banner tone="error">{downloadError}</Banner>
        </div>
      )}
      <footer className="invoice-actions no-print">
        <button type="button" className="btn" disabled={downloading} onClick={onDownload}>
          <Download size={16} />
          {t(downloading ? 'Loading' : 'Download PDF')}
        </button>
        <button type="button" className="primary" onClick={() => window.print()}>
          <Printer size={16} />
          {t('Print / Save PDF')}
        </button>
      </footer>
    </article>
  );
}
