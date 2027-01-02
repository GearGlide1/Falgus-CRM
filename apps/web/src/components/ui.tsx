import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, X, RotateCcw, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { due, isRejectedStatus, money, orderStatusLabel, type Order } from '../../../../packages/shared/src/index';
import { getLanguage, t } from '../i18n';
import { formatIST, initials, relativeDate } from '../utils/format';

export function Card({
  children,
  className = '',
  flush = false,
}: {
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return <section className={`card ${flush ? 'card-flush' : ''} ${className}`}>{children}</section>;
}

export function PageHeader({
  title,
  backTo,
  onBack,
  badge,
  meta,
  action,
}: {
  title: string;
  backTo?: string;
  onBack?: () => void;
  badge?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  const hasBack = Boolean(backTo || onBack);
  return (
    <div className="page-header">
      <div className={`page-header-left ${hasBack ? 'has-back' : ''}`}>
        <div className="page-header-title-row">
          {backTo ? (
            <Link to={backTo} className="back-link" aria-label={t('Back')}>
              <ArrowLeft size={20} strokeWidth={1.75} />
            </Link>
          ) : onBack ? (
            <button type="button" onClick={onBack} className="back-link" aria-label={t('Back')}>
              <ArrowLeft size={20} strokeWidth={1.75} />
            </button>
          ) : null}
          <div className="page-header-copy">
            <div className="page-header-heading">
              <h1>{title}</h1>
              {badge}
            </div>
            {meta && <div className="page-header-meta">{meta}</div>}
          </div>
        </div>
      </div>
      {action && <div className="page-header-actions">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  meta,
  icon,
}: {
  label: string;
  value: string | number;
  meta?: string;
  icon: ReactNode;
}) {
  return (
    <section className="card kpi-card">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <span className="kpi-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="kpi-value tabular">{value}</div>
      {meta && <span className="kpi-meta">{meta}</span>}
    </section>
  );
}

export function getOrderStatusMeta(order: Order): {
  label: string;
  tone: 'requested' | 'approved' | 'picked-up' | 'rejected' | 'cancelled' | 'due' | 'partial';
} {
  const label = orderStatusLabel(order, t);
  if (order.status === 'Requested') return { label, tone: 'requested' };
  if (isRejectedStatus(order.status)) return { label, tone: order.status === 'Rejected' ? 'rejected' : 'cancelled' };
  if (order.status === 'Picked up') return { label, tone: due(order) > 0 ? 'due' : 'picked-up' };
  return { label, tone: due(order) === 0 ? 'picked-up' : order.received > 0 ? 'partial' : 'approved' };
}

function dueOfLabel(totalPaise: number): string {
  return getLanguage() === 'hi'
    ? `${money(totalPaise)} में से बकाया`
    : `due of ${money(totalPaise)}`;
}

export function getOrderAmountDisplay(order: Order): {
  primary: string;
  secondary?: string;
} | null {
  if (isRejectedStatus(order.status)) return null;
  const remaining = due(order);
  if (order.status === 'Requested') {
    return { primary: money(order.total), secondary: t('Estimate') };
  }
  if (order.status === 'Picked up') {
    // Full unpaid pickup: show total ONCE (status already says "Picked up · Payment pending")
    if (order.received === 0 && remaining > 0) {
      return { primary: money(order.total) };
    }
    // Partial payment: show genuine balance due with total context (no duplicate value)
    if (order.received > 0 && remaining > 0) {
      return { primary: money(remaining), secondary: dueOfLabel(order.total) };
    }
    // Fully paid: show order value once
    return { primary: money(order.total) };
  }
  // Approved
  if (order.received > 0 && remaining > 0) {
    return { primary: money(remaining), secondary: dueOfLabel(order.total) };
  }
  return { primary: money(order.total) };
}

export function StatusChip({ order }: { order: Order }) {
  const { tone } = getOrderStatusMeta(order);
  const label = orderStatusLabel(order, t);
  return <span className={`chip chip-${tone}`}>{label}</span>;
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'sm' ? 'avatar avatar-sm' : size === 'lg' ? 'avatar avatar-lg' : 'avatar';
  return (
    <span className={cls} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function RelativeTime({ iso, showExact = false }: { iso?: string; showExact?: boolean }) {
  if (!iso) return <span>—</span>;
  const exact = formatIST(iso);
  return (
    <time dateTime={iso} title={exact}>
      {showExact ? exact : relativeDate(iso)}
    </time>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ height = 140 }: { height?: number }) {
  return <div className="skeleton-block" style={{ height }} aria-busy="true" aria-label={t('Loading')} />;
}

export function Banner({
  tone = 'info',
  children,
  onDismiss,
}: {
  tone?: 'info' | 'warn' | 'error' | 'ok';
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const cls =
    tone === 'error'
      ? 'banner banner-error'
      : tone === 'warn'
        ? 'banner banner-warn'
        : tone === 'ok'
          ? 'banner banner-ok'
          : 'banner';
  const Icon = tone === 'error' || tone === 'warn' ? AlertCircle : tone === 'ok' ? CheckCircle2 : Info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cls}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
        <span>{children}</span>
      </span>
      {onDismiss && (
        <button type="button" className="btn-icon" onClick={onDismiss} aria-label={t('Dismiss')}>
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<() => void>(() => {});

  useEffect(() => {
    closeRef.current = () => {
      if (panelRef.current?.querySelector('form[data-dirty="true"]') && !window.confirm(t('You have unsaved changes. Leave this page?'))) return;
      onClose();
    };
  });

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLButtonElement>('.sheet-head button')?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = panel.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div
        ref={panelRef}
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn-icon" onClick={() => closeRef.current()} aria-label={t('Close')}>
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel = t('Confirm'),
  danger = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy}>
            {t('Cancel')}
          </button>
          <button
            type="button"
            className={danger ? 'btn-danger' : 'primary'}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? t('Saving…') : confirmLabel}
          </button>
        </>
      }
    >
      <p>{description}</p>
    </Sheet>
  );
}

export function PhotoViewer({ src, alt, onClose }: { src: string | null; alt?: string; onClose: () => void }) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="photo-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={alt || t('Photo preview')}
      onClick={onClose}
    >
      <img src={src} alt={alt || t('Photo preview')} onClick={(e) => e.stopPropagation()} />
      <button type="button" onClick={onClose}>
        <X size={18} />
        {t('Close')}
      </button>
    </div>
  );
}

export function ResetFilterButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn-reset" onClick={onClick}>
      <RotateCcw size={14} strokeWidth={1.75} />
      {t('Reset')}
    </button>
  );
}

export function FilePicker({ id, onChange, ...props }: InputHTMLAttributes<HTMLInputElement> & { id: string }) {
  const [name, setName] = useState('');
  return <div className="file-picker">
    <input {...props} id={id} type="file" className="file-input-hidden" onChange={e => { setName(e.target.files?.[0]?.name || ''); onChange?.(e); }} />
    <label className="btn file-picker-button" htmlFor={id}>{t('Choose file')}</label>
    <span className="file-name" title={name}>{name || t('No file selected')}</span>
  </div>;
}
