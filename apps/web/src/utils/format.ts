import { type Order, orderStatusLabel, tokenWindow, normalizeMobile } from '../../../../packages/shared/src/index';
import { getLanguage, t } from '../i18n';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
});

const istDateTimeFormatter = () => new Intl.DateTimeFormat(getLanguage() === 'hi' ? 'hi-IN' : 'en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istDayFormatter = () => new Intl.DateTimeFormat(getLanguage() === 'hi' ? 'hi-IN' : 'en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function dayIST(iso:string): string { return istDateFormatter.format(new Date(iso)); }

export function todayIST(): string {
  return istDateFormatter.format(new Date());
}

export function formatIST(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${istDateTimeFormatter().format(d)} IST`;
}

export function formatDateShort(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00+05:30` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return istDayFormatter().format(d);
}

export function relativeDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const diffMs = Date.now() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMs < 0) return formatDateShort(iso);
  if (diffMin < 1) return t('Just now');
  if (diffMin < 60) return getLanguage()==='hi'?`${diffMin} मिनट पहले`:`${diffMin}m ${t('ago')}`;

  const diffHours = Math.floor(diffMin / 60);
  const today = todayIST();
  const targetDay = istDateFormatter.format(d);
  if (targetDay === today) {
    return getLanguage()==='hi'?`${diffHours} घंटे पहले`:`${diffHours}h ${t('ago')}`;
  }

  const yesterday = istDateFormatter.format(new Date(Date.now() - 86400000));
  if (targetDay === yesterday) return t('Yesterday');

  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays <= 6) return getLanguage()==='hi'?`${diffDays} दिन पहले`:`${diffDays}d ${t('ago')}`;
  if (diffDays <= 13) return t('Last week');

  return formatDateShort(iso);
}

export function dateGroupLabel(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  const targetDay = istDateFormatter.format(d);
  const today = todayIST();
  if (targetDay === today) return t('Today');
  const yesterday = istDateFormatter.format(new Date(Date.now() - 86400000));
  if (targetDay === yesterday) return t('Yesterday');
  return istDayFormatter().format(d);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function exportCsv(name: string, rows: Record<string, unknown>[]): void {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) =>
    '"' + String(v ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
  const content =
    '\ufeff' +
    [keys, ...rows.map((r) => keys.map((k) => r[k]))]
      .map((r) => r.map(esc).join(','))
      .join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function compressImageToDataUrl(file: File, options: { maxSizeMB?: number; maxWidthOrHeight?: number; fileType?: string } = {}): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw Error(t('Please choose a JPEG, PNG, or WebP image.'));
  }
  if (file.size > 15 * 1024 * 1024) {
    throw Error(t('Image is too large. Choose a file under 15 MB.'));
  }
  const compress = (await import('browser-image-compression')).default;
  const blob = await compress(file, { maxSizeMB: options.maxSizeMB ?? 1.5, maxWidthOrHeight: options.maxWidthOrHeight ?? 1600, fileType: options.fileType, useWebWorker: false });
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error(t('Could not read image. Please try again.')));
    reader.readAsDataURL(blob);
  });
}

export function buildWhatsappOrderLink(o: Order, invoiceUrl?: string, mobile?: string): string {
 const lines = [`Falgu’s / फाल्गु (${o.number})`, o.farmerName, `${t('Status')}: ${orderStatusLabel(o,t)}`];
 const approved=['Approved','Picked up'].includes(o.status);
 lines.push(`${t(approved?'Billed quantity':'Requested')}: ${approved?o.kg:o.requestedKg} kg · ${formatDateShort(approved?o.date:o.requestedDate)}`);
 if(o.status==='Approved'&&o.token){
  const window=tokenWindow(o.date);
  lines.push(`${t('Gate token')}: ${o.token}`,`${t('Valid pickup window')}: ${formatDateShort(window.from)} – ${formatDateShort(new Date(Date.parse(window.until)-1).toISOString())}`);
 }
 if(o.vehicle)lines.push(`${t('vehicle')}: ${o.vehicle}`);
 if(invoiceUrl)lines.push(`${t('Invoice')}: ${invoiceUrl}`);
 const recipient=mobile?normalizeMobile(mobile):'';
 return `https://wa.me/${/^\d{10}$/.test(recipient)?'91'+recipient:''}?text=${encodeURIComponent(lines.join('\n'))}`;
}
