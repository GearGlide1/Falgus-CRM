import { useCallback, useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import { humanizeError, type PublicInvoicePayload } from '../../../../packages/shared/src/index';
import { api } from '../api';
import { fetchPublicInvoicePdf, PublicInvoiceError } from '../live';
import { setLanguage, t, useLanguage } from '../i18n';
import { InvoiceDocument } from '../components/InvoiceDocument';
import { Card, EmptyState, Skeleton } from '../components/ui';

export default function PublicInvoicePage({ token }: { token: string }) {
  const lang = useLanguage();
  const hindi = lang === 'hi';
  const [payload, setPayload] = useState<PublicInvoicePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ kind: 'expired' | 'invalid' | 'network'; message: string } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setError({ kind: 'invalid', message: t('Invoice link is invalid or unavailable.') });
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.publicInvoice(token);
      setPayload(data);
    } catch (e) {
      if (e instanceof PublicInvoiceError) {
        if (e.status === 410) {
          setError({ kind: 'expired', message: t('This invoice link has expired.') });
        } else {
          setError({ kind: 'invalid', message: t('Invoice link is invalid or unavailable.') });
        }
      } else {
        setError({ kind: 'network', message: humanizeError(e) });
      }
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void load();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [load]);

  async function handleDownload() {
    if (!payload) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const blob = await fetchPublicInvoicePdf(payload.pdfPath);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${payload.invoiceNumber}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setDownloadError(humanizeError(e));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="public-invoice-shell">
      <div className="public-invoice-bar no-print">
        <div className="topbar-brand-mobile">
          <img src="/logo.png" alt="Falgu’s" />
          <span>Falgu’s</span>
        </div>
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => setLanguage(!hindi)}
          aria-label={hindi ? 'Switch to English' : 'हिन्दी में बदलें'}
        >
          <Languages size={16} strokeWidth={1.75} />
          <span>{hindi ? 'EN' : 'हिं'}</span>
        </button>
      </div>

      <main className="public-invoice-main">
        {loading ? (
          <div role="status" aria-label={t('Loading')} aria-busy="true" className="form-stack">
            <Skeleton height={80} />
            <Skeleton height={380} />
          </div>
        ) : error ? (
          <Card>
            <EmptyState
              title={
                error.kind === 'expired'
                  ? t('Invoice link expired')
                  : error.kind === 'invalid'
                    ? t('Invoice unavailable')
                    : t('Could not load invoice')
              }
              description={error.message}
              action={
                error.kind === 'network' ? (
                  <button type="button" className="primary" onClick={() => void load()}>
                    {t('Retry')}
                  </button>
                ) : undefined
              }
            />
          </Card>
        ) : payload ? (
          <InvoiceDocument
            data={{
              invoiceNumber: payload.invoiceNumber,
              invoiceDate: payload.invoiceDate,
              revisedAt: payload.revisedAt,
              orderNumber: payload.orderNumber,
              orderDate: payload.orderDate,
              loadedKg: payload.loadedKg,
              status: payload.status,
              kg: payload.kg,
              rate: payload.rate,
              gst: payload.gst,
              total: payload.total,
              received: payload.received,
              balance: payload.balance,
              business: payload.business,
              farmerName: payload.farmer.name,
              farmerLocation: [payload.farmer.village, payload.farmer.district]
                .filter(Boolean)
                .join(', '),
              payments: payload.payments,
            }}
            downloading={downloading}
            downloadError={downloadError}
            onDownload={() => void handleDownload()}
          />
        ) : null}
      </main>
    </div>
  );
}
