import { z } from 'zod';

export type Role = 'Sales' | 'Ops' | 'Admin';
export type Status = 'Requested' | 'Approved' | 'Picked up' | 'Rejected';
export type LegacyStatus = Status | 'Cancelled';
export type InvoiceStatus = 'Paid' | 'Partially Paid' | 'Unpaid';
export type InvoiceDateRange = 'all' | 'month' | 'quarter' | 'fy' | 'custom';

export const INVOICE_LINK_TTL_DAYS = 20;
export const INVOICE_LINK_TTL_MS = INVOICE_LINK_TTL_DAYS * 86_400_000;
export const INVOICE_EXPORT_MAX_IDS = 200;

export interface User {
  id: string;
  name: string;
  mobile: string;
  role: Role;
  active: boolean;
  passwordHash?: string;
  tokenVersion?: number;
  failedLogins?: number;
  lockedUntil?: string;
}

export interface Farmer {
  id: string;
  name: string;
  mobile: string;
  village: string;
  address: string;
  district: string;
  by: string;
}

export interface OrderInvoice {
  number: string;
  business: Settings;
  revisedAt?: string;
  publicUrl?: string;
  publicPdfPath?: string;
}

export interface Order {
  id: string;
  number: string;
  farmerId: string;
  farmerName: string;
  by: string;
  kg: number;
  date: string;
  requestedKg: number;
  requestedDate: string;
  rate: number;
  gst: number;
  total: number;
  received: number;
  status: Status;
  key: string;
  token: string;
  remarks: string;
  vehicle: string;
  vehicleType: string;
  driver: string;
  driverMobile: string;
  varianceReason?: string;
  varianceApprovedBy?: string;
  loadedKg?: number;
  photo?: string;
  reason?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  /** Retained solely to read legacy unmigrated Cancelled records during rollout. */
  cancelledBy?: string;
  pickedAt?: string;
  recordOpen?: boolean;
  recordOpenedBy?: string;
  recordOpenedAt?: string;
  invoice?: OrderInvoice;
}

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  mode: string;
  reference: string;
  note: string;
  photo: string;
  by: string;
  at: string;
  key: string;
  reverses?: string;
}

export interface Settings {
  name: string;
  legalName: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  logo: string;
  bank: string;
  upi: string;
  paymentNote: string;
  price: number;
  gst: number;
  minKg: number;
  maxKg: number;
  orderPrefix: string;
  invoicePrefix: string;
  recipients: string;
  pickupTolerancePct?: number;
}

export interface ActivityChange {
  field: string;
  kind: 'added' | 'changed' | 'removed';
  before?: string | number | boolean | null;
  after?: string | number | boolean | null;
}

export interface ActivityItem {
  by: string;
  at: string;
  action: string;
  record: string;
  changes: ActivityChange[];
}

export interface State {
  users: User[];
  farmers: Farmer[];
  orders: Order[];
  payments: Payment[];
  settings: Settings;
  counters?: { order: number; invoice: number };
  activity: { by: string; at: string; action: string; record: string; before: unknown; after: unknown }[];
  activityView?: ActivityItem[];
  prices: { price: number; by: string; at: string }[];
  emails: { orderId: string; at: string; status: string }[];
}

export interface PublicInvoicePayload {
  invoiceNumber: string;
  invoiceDate: string;
  revisedAt?: string;
  orderNumber: string;
  orderDate: string;
  pickedAt?: string;
  loadedKg?: number;
  status: LegacyStatus;
  kg: number;
  rate: number;
  gst: number;
  total: number;
  received: number;
  balance: number;
  invoiceStatus: InvoiceStatus;
  voided: boolean;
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
  farmer: { name: string; village: string; district: string };
  payments: { id: string; amount: number; mode: string; reference: string; at: string; reverses?: string }[];
  pdfPath: string;
  expiresAt: string;
}

export interface InvoiceRow {
  id: string;
  orderId: string;
  invoiceNumber: string;
  date: string;
  day: string;
  partyName: string;
  village: string;
  orderNumber: string;
  kg: number;
  rate: number;
  gst: number;
  amount: number;
  received: number;
  balance: number;
  status: InvoiceStatus;
  orderStatus: LegacyStatus;
  voided: boolean;
}

export interface InvoiceKpis {
  totalSales: number;
  amountPaid: number;
  amountDue: number;
  totalCompostKg: number;
}

export const defaults: Settings = {
  name: 'Falgu’s',
  legalName: 'Swadesh Agro Solution Private Limited',
  address: '',
  phone: '',
  email: '',
  gstin: '',
  pan: '',
  logo: '/logo.png',
  bank: '',
  upi: '',
  paymentNote: 'Thank you for growing with us.',
  price: 1200,
  gst: 0,
  minKg: 1,
  maxKg: 100000,
  orderPrefix: 'FG',
  invoicePrefix: 'INV',
  recipients: '',
};

export const empty = (): State => ({
  users: [],
  farmers: [],
  orders: [],
  payments: [],
  settings: { ...defaults },
  activity: [],
  prices: [],
  emails: [],
});

export const money = (p: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100);

const istDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

export function dayIST(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return istDateFormatter.format(d);
}

export function todayIST(now: Date = new Date()): string {
  return istDateFormatter.format(now);
}

/** Treats legacy unmigrated Cancelled records consistently with Rejected during rollout. */
export const isRejectedStatus = (status: string): boolean =>
  status === 'Rejected' || status === 'Cancelled';

export const isOpsVisibleOrder = (o: Pick<Order, 'status'>): boolean =>
  o.status === 'Requested' || o.status === 'Approved';

export const due = (o: Order) =>
  ['Approved', 'Picked up'].includes(o.status) ? Math.max(0, o.total - o.received) : 0;

export function selectKpis(orders: Order[]) {
  const active = orders.filter((o) => !isRejectedStatus(o.status));
  return {
    awaitingApproval: active.filter((o) => o.status === 'Requested').length,
    approvedCount: active.filter((o) => o.status === 'Approved').length,
    orderedKg: active.reduce((n, o) => n + o.kg, 0),
    pickedUpKg: active.filter((o) => o.status === 'Picked up').reduce((n, o) => n + (o.loadedKg ?? 0), 0),
    dueAmount: active.reduce((n, o) => n + due(o), 0),
    dueOrderCount: active.filter((o) => due(o) > 0).length,
  };
}

export function orderStatusLabel(o: Order, translate: (s: string) => string = (s) => s) {
  if (isRejectedStatus(o.status)) return translate(o.status);
  if (!['Approved', 'Picked up'].includes(o.status)) return translate(o.status);
  return `${translate(o.status)} · ${translate(
    due(o) === 0 ? 'Paid' : o.received > 0 ? 'Partially paid' : 'Payment pending',
  )}`;
}

/**
 * Payment status of an issued invoice.
 * Distinguishes payment status from order lifecycle: a rejected/legacy-cancelled
 * invoice with zero collectible due is NEVER relabelled Paid unless full payment
 * was actually received.
 */
export function invoiceStatus(order: Pick<Order, 'status' | 'total' | 'received'>): InvoiceStatus {
  const voided = isRejectedStatus(order.status);
  if (order.received >= order.total && (order.total > 0 || !voided)) return 'Paid';
  if (order.received > 0) return 'Partially Paid';
  return 'Unpaid';
}

export function invoiceRows(orders: Order[], farmers: Farmer[] = []): InvoiceRow[] {
  const farmerMap = new Map(farmers.map((f) => [f.id, f]));
  return orders
    .filter((o) => Boolean(o.invoice))
    .map((o) => {
      const date = o.pickedAt || o.date;
      const farmer = farmerMap.get(o.farmerId);
      const voided = isRejectedStatus(o.status);
      return {
        id: o.id,
        orderId: o.id,
        invoiceNumber: o.invoice!.number,
        date,
        day: dayIST(date),
        partyName: o.farmerName,
        village: farmer?.village || '',
        orderNumber: o.number,
        kg: o.kg,
        rate: o.rate,
        gst: o.gst,
        amount: o.total,
        received: o.received,
        balance: due(o),
        status: invoiceStatus(o),
        orderStatus: o.status as LegacyStatus,
        voided,
      };
    })
    .sort((a, b) => {
      if (a.day !== b.day) return a.day < b.day ? 1 : -1;
      const ta = Date.parse(a.date) || 0;
      const tb = Date.parse(b.date) || 0;
      if (ta !== tb) return tb - ta;
      return b.invoiceNumber.localeCompare(a.invoiceNumber, 'en', { numeric: true });
    });
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Computes inclusive YYYY-MM-DD bounds in Asia/Kolkata (FY = 1 Apr to 31 Mar). */
export function invoiceDateBounds(
  range: InvoiceDateRange,
  options: { from?: string; to?: string; now?: Date } = {},
): { from: string; to: string } {
  const today = todayIST(options.now);
  const [y, m] = today.split('-').map(Number);
  switch (range) {
    case 'all':
      return { from: '', to: '' };
    case 'month':
      return {
        from: `${y}-${pad2(m)}-01`,
        to: `${y}-${pad2(m)}-${pad2(lastDayOfMonth(y, m))}`,
      };
    case 'quarter': {
      // Indian financial quarters: Q1 Apr-Jun, Q2 Jul-Sep, Q3 Oct-Dec, Q4 Jan-Mar
      const qStartMonth = m >= 4 ? Math.floor((m - 4) / 3) * 3 + 4 : 1;
      const qEndMonth = qStartMonth + 2;
      return {
        from: `${y}-${pad2(qStartMonth)}-01`,
        to: `${y}-${pad2(qEndMonth)}-${pad2(lastDayOfMonth(y, qEndMonth))}`,
      };
    }
    case 'fy': {
      const startYear = m >= 4 ? y : y - 1;
      return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
    }
    case 'custom':
      return { from: options.from || '', to: options.to || '' };
  }
}

export function filterInvoiceRows(
  rows: InvoiceRow[],
  range: InvoiceDateRange,
  status: 'All' | InvoiceStatus,
  custom: { from?: string; to?: string; now?: Date } = {},
): InvoiceRow[] {
  const { from, to } = invoiceDateBounds(range, custom);
  return rows.filter((r) => {
    if (from && r.day < from) return false;
    if (to && r.day > to) return false;
    if (status !== 'All' && r.status !== status) return false;
    return true;
  });
}

/**
 * Reconciles integer-paise KPIs over active (non-voided) issued invoices so
 * Total Sales, Amount Paid, and Amount Due stay internally consistent.
 * Legacy voided invoices remain visible in the table and retain receipts.
 */
export function invoiceKpis(rows: InvoiceRow[]): InvoiceKpis {
  let totalSales = 0;
  let amountPaid = 0;
  let amountDue = 0;
  let totalCompostKg = 0;
  for (const r of rows) {
    if (r.voided) continue;
    totalSales += r.amount;
    amountPaid += r.received;
    amountDue += r.balance;
    totalCompostKg += r.kg;
  }
  return { totalSales, amountPaid, amountDue, totalCompostKg };
}

export const normalizeMobile = (value: string) => {
  const digits = value.replace(/[\s()+-]/g, '');
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
};

export const autoPassword = (mobile: string) => `${normalizeMobile(mobile)}@falgus`;

export const normalizeToken = (value: string) => {
  const raw = value.trim();
  const match = /\/gate\/([^/?#\s]+)/i.exec(raw);
  let extracted = match ? match[1] : raw;
  try {
    extracted = decodeURIComponent(extracted);
  } catch {
    /* Treat malformed scans as an unknown token. */
  }
  return extracted.replace(/[\s-]/g, '').toUpperCase();
};

export function tokenWindow(date: string) {
  const center = new Date(`${date}T00:00:00+05:30`).getTime();
  return {
    from: new Date(center - 86400000).toISOString(),
    until: new Date(center + 2 * 86400000).toISOString(),
  };
}

export function pickupVariance(o: Order, loadedKg: number, tolerance = 2) {
  return Math.abs(loadedKg - o.kg) > (o.kg * tolerance) / 100 + 1e-9;
}

export function humanizeError(error: unknown): string {
  if (error instanceof z.ZodError)
    return error.issues
      .map((i) => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`)
      .join('; ');
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Something went wrong. Please try again.';
  try {
    const parsed = JSON.parse(message);
    if (Array.isArray(parsed)) return parsed.map((i) => i.message || 'Invalid value').join('; ');
  } catch {
    /* ordinary message */
  }
  return message;
}

export const bill = (kg: number, rate: number, gst: number) =>
  Math.round(kg * rate) + Math.round((Math.round(kg * rate) * gst) / 100);

export const statuses: Status[] = ['Requested', 'Approved', 'Picked up', 'Rejected'];

export type Action =
  | 'farmer.create'
  | 'farmer.edit'
  | 'order.create'
  | 'order.edit'
  | 'order.vehicle'
  | 'order.approve'
  | 'order.reject'
  | 'order.pickup'
  | 'order.record.open'
  | 'payment.create'
  | 'payment.edit'
  | 'payment.reverse'
  | 'price.set'
  | 'settings.save'
  | 'user.create'
  | 'user.toggle'
  | 'user.reset';

export interface Command {
  action: Action;
  id?: string;
  data: Record<string, unknown>;
  key?: string;
}

export interface Gate {
  name: string;
  kg: number;
  date: string;
  vehicle: string;
  verdict: string;
  farmerPhone?: string;
  driverPhone?: string;
  id?: string;
}

export interface Api {
  invoice(id: string): Promise<Blob>;
  publicInvoice(token: string): Promise<PublicInvoicePayload>;
  exportInvoices(ids: string[], format: 'pdf' | 'xlsx'): Promise<{ blob: Blob; filename: string }>;
  login(role: Role, mobile: string, password: string): Promise<User>;
  logout(): Promise<void>;
  me(): Promise<User | null>;
  read(signal?: AbortSignal): Promise<State>;
  execute(c: Command): Promise<string>;
  gate(token: string): Promise<Gate>;
  lookup(mobile: string): Promise<Pick<Farmer, 'id' | 'name' | 'village'> | null>;
}

export function check(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}

export const phone = z
  .string()
  .transform(normalizeMobile)
  .pipe(z.string().regex(/^\d{10}$/, 'Enter a 10-digit mobile number'));

const text = z.string().trim(),
  required = z.string({ error: 'Required' }).trim().min(1, 'Required'),
  qty = z.coerce
    .number()
    .int('Enter whole kilograms')
    .positive('Enter a quantity greater than zero')
    .max(1000000),
  date = z.iso.date();

const farmer = z.object({
  name: required,
  mobile: phone,
  village: required,
  address: text.default(''),
  district: text.default(''),
});

export function actor(s: State, id: string) {
  const u = s.users.find((x) => x.id === id && x.active);
  check(u, 'Session expired');
  return u;
}

function buildActivityView(s: State): ActivityItem[] {
  const userName = (id: unknown) =>
    typeof id === 'string' ? s.users.find((x) => x.id === id)?.name || 'Unknown user' : 'Unknown user';
  const farmerName = (id: unknown) =>
    typeof id === 'string'
      ? s.farmers.find((x) => x.id === id)?.name || 'Unknown farmer'
      : 'Unknown farmer';
  const orderLabel = (o?: Order) => (o ? `${o.number} · ${o.farmerName}` : 'Unknown order');
  const isObj = (v: unknown): v is Record<string, unknown> =>
    Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const norm = (v: unknown) => (v === undefined || v === null ? '' : v);
  const pushDiff = (
    out: ActivityChange[],
    field: string,
    b: unknown,
    a: unknown,
    isCreate: boolean,
  ) => {
    const bn = norm(b),
      an = norm(a);
    if (isCreate) {
      if (an !== '') out.push({ field, kind: 'added', after: an as string | number | boolean });
      return;
    }
    if (String(bn) === String(an)) return;
    if (bn === '' && an !== '')
      out.push({ field, kind: 'added', after: an as string | number | boolean });
    else if (bn !== '' && an === '')
      out.push({ field, kind: 'removed', before: bn as string | number | boolean });
    else
      out.push({
        field,
        kind: 'changed',
        before: bn as string | number | boolean,
        after: an as string | number | boolean,
      });
  };
  return s.activity.map((ev) => {
    const before = isObj(ev.before) ? ev.before : null;
    const after = isObj(ev.after) ? ev.after : {};
    const changes: ActivityChange[] = [];
    let record = '';
    const by = userName(ev.by);
    switch (ev.action) {
      case 'farmer.create':
      case 'farmer.edit': {
        const f = s.farmers.find((x) => x.id === ev.record);
        record = f ? f.name : typeof after.name === 'string' ? after.name : 'Unknown farmer';
        const isCreate = ev.action === 'farmer.create' || !before;
        for (const k of ['name', 'mobile', 'village', 'district', 'address'])
          pushDiff(changes, k, before?.[k], after[k], isCreate);
        break;
      }
      case 'order.create': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        const fn = o?.farmerName || farmerName(after.farmerId);
        changes.push({ field: 'farmer', kind: 'added', after: fn });
        for (const k of ['kg', 'date', 'remarks']) pushDiff(changes, k, null, after[k], true);
        break;
      }
      case 'order.edit': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        for (const k of ['kg', 'date', 'remarks'])
          if (k in after) pushDiff(changes, k, before?.[k], after[k], !before);
        break;
      }
      case 'order.vehicle': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        for (const k of ['vehicle', 'vehicleType', 'driver', 'driverMobile'])
          if (k in after) pushDiff(changes, k, before?.[k], after[k], !before);
        break;
      }
      case 'order.approve': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        pushDiff(changes, 'status', before?.status || 'Requested', 'Approved', false);
        for (const k of ['kg', 'date', 'remarks'])
          if (k in after) pushDiff(changes, k, before?.[k], after[k], false);
        break;
      }
      case 'order.token.rotate':
      case 'order.token.revoke': {
        record = orderLabel(s.orders.find((o) => o.id === ev.record));
        changes.push({
          field: 'gatePass',
          kind: 'changed',
          before: 'Previous pass',
          after: ev.action === 'order.token.rotate' ? 'Replaced' : 'Revoked',
        });
        break;
      }
      case 'order.reject': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        pushDiff(changes, 'status', before?.status || 'Requested', 'Rejected', false);
        if (after.reason) pushDiff(changes, 'reason', null, after.reason, true);
        pushDiff(changes, 'rejectedBy', null, by, true);
        break;
      }
      case 'order.cancel': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        pushDiff(changes, 'status', before?.status || 'Requested', 'Cancelled', false);
        if (after.reason) pushDiff(changes, 'reason', null, after.reason, true);
        pushDiff(changes, 'cancelledBy', null, by, true);
        break;
      }
      case 'order.pickup': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        pushDiff(changes, 'status', before?.status || 'Approved', 'Picked up', false);
        if (after.loadedKg !== undefined) pushDiff(changes, 'loadedKg', before?.loadedKg, after.loadedKg, true);
        if (after.varianceReason) pushDiff(changes, 'varianceReason', null, after.varianceReason, true);
        if (after.varianceOverride) pushDiff(changes, 'varianceApprovedBy', null, by, true);
        if (after.reason) pushDiff(changes, 'reason', null, after.reason, true);
        if (after.photo) pushDiff(changes, 'photo', null, 'attached', true);
        break;
      }
      case 'order.record.open': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        changes.push({ field: 'recordOpen', kind: 'added', after: 'Opened (read-only)' });
        break;
      }
      case 'payment.create': {
        const p = s.payments.find((x) => x.id === ev.record);
        const o = p
          ? s.orders.find((x) => x.id === p.orderId)
          : s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        if (o) changes.push({ field: 'farmer', kind: 'added', after: o.farmerName });
        for (const k of ['amount', 'mode', 'reference', 'note'])
          pushDiff(changes, k, null, after[k] ?? p?.[k as keyof Payment], true);
        if (after.photo || p?.photo) pushDiff(changes, 'photo', null, 'attached', true);
        break;
      }
      case 'payment.edit': {
        const p = s.payments.find((x) => x.id === ev.record);
        const o = p ? s.orders.find((x) => x.id === p.orderId) : undefined;
        record = orderLabel(o);
        for (const k of ['mode', 'reference', 'note'])
          if (k in after) pushDiff(changes, k, before?.[k], after[k], !before);
        break;
      }
      case 'payment.reverse': {
        const orig = s.payments.find((x) => x.id === ev.record)?.reverses
          ? s.payments.find((x) => x.id === s.payments.find((y) => y.id === ev.record)?.reverses)
          : s.payments.find((x) => x.id === ev.record);
        const o = orig ? s.orders.find((x) => x.id === orig.orderId) : undefined;
        record = orderLabel(o);
        if (orig) changes.push({ field: 'amount', kind: 'removed', before: Math.abs(orig.amount) });
        if (orig?.mode) changes.push({ field: 'mode', kind: 'removed', before: orig.mode });
        if (orig?.reference)
          changes.push({ field: 'reference', kind: 'removed', before: orig.reference });
        if (after.reason) changes.push({ field: 'reason', kind: 'added', after: String(after.reason) });
        break;
      }
      case 'price.set': {
        record = 'Price per kg';
        if (after.price !== undefined)
          changes.push({ field: 'price', kind: 'added', after: after.price as number });
        break;
      }
      case 'settings.save': {
        record = 'Business settings';
        for (const k of [
          'name',
          'legalName',
          'address',
          'phone',
          'email',
          'gstin',
          'pan',
          'bank',
          'upi',
          'paymentNote',
          'price',
          'gst',
          'minKg',
          'maxKg',
          'orderPrefix',
          'invoicePrefix',
          'recipients',
        ]) {
          if (k in after) pushDiff(changes, k, before?.[k], after[k], true);
        }
        if (after.logo) changes.push({ field: 'logo', kind: 'added', after: 'updated' });
        break;
      }
      case 'user.create': {
        const target = s.users.find((x) => x.id === ev.record);
        record = target?.name || 'Unknown user';
        if (target) {
          changes.push({ field: 'name', kind: 'added', after: target.name });
          changes.push({ field: 'role', kind: 'added', after: target.role });
          changes.push({ field: 'mobile', kind: 'added', after: target.mobile });
        }
        break;
      }
      case 'user.toggle': {
        const target = s.users.find((x) => x.id === ev.record);
        record = target?.name || 'Unknown user';
        if (target) changes.push({ field: 'active', kind: 'added', after: target.active });
        break;
      }
      case 'user.reset': {
        const target = s.users.find((x) => x.id === ev.record);
        record = target?.name || 'Unknown user';
        if (target) changes.push({ field: 'role', kind: 'added', after: target.role });
        break;
      }
      case 'invoice.resend': {
        const o = s.orders.find((x) => x.id === ev.record);
        record = orderLabel(o);
        if (o?.invoice?.number)
          changes.push({ field: 'invoiceNumber', kind: 'added', after: o.invoice.number });
        break;
      }
      default: {
        record = '';
      }
    }
    return { by, at: ev.at, action: ev.action, record, changes };
  });
}

export function visible(s: State, u: User): State {
  const orders = s.orders.filter((o) =>
    u.role === 'Sales' ? o.by === u.id : u.role === 'Ops' ? isOpsVisibleOrder(o) : true,
  );
  const orderIds = new Set(orders.map((o) => o.id));
  const opsFarmerIds = new Set(orders.map((o) => o.farmerId));
  const farmers =
    u.role === 'Sales'
      ? s.farmers.filter((f) => f.by === u.id)
      : u.role === 'Ops'
        ? s.farmers
          .filter((f) => opsFarmerIds.has(f.id))
          .map((f) => ({
            id: f.id,
            name: f.name,
            mobile: f.mobile,
            village: f.village,
            address: '',
            district: '',
            by: '',
          }))
        : s.farmers;
  const { counters: _, ...rest } = s;
  return {
    ...rest,
    users: s.users
      .filter((x) => u.role !== 'Sales' || x.id === u.id)
      .map(({ passwordHash: __, tokenVersion: ___, failedLogins: ____, lockedUntil: _____, ...x }) => x),
    farmers,
    orders,
    payments: s.payments.filter((p) => orderIds.has(p.orderId)),
    settings: u.role === 'Admin' ? s.settings : { ...s.settings, recipients: '' },
    activity: [],
    activityView: u.role === 'Admin' ? buildActivityView(s) : [],
    emails: [],
  };
}

export function gate(s: State, token: string, u?: User): Gate {
  const normalized = normalizeToken(token);
  check(normalized, 'Enter a gate token.');
  const o = s.orders.find((x) => x.token && normalizeToken(x.token) === normalized);
  check(o, 'Token not found');
  const f = s.farmers.find((x) => x.id === o.farmerId);
  check(f, 'Farmer record not found');
  const window = tokenWindow(o.date),
    now = Date.now();
  const verdict =
    o.status === 'Picked up'
      ? 'Already collected'
      : isRejectedStatus(o.status)
        ? 'Do not load — rejected'
        : o.status === 'Approved'
          ? now >= Date.parse(window.from) && now < Date.parse(window.until)
            ? 'Clear to load'
            : 'Do not load — outside pickup window'
          : 'Do not load';
  const includeOrderId = Boolean(u && (u.role === 'Admin' || (u.role === 'Ops' && isOpsVisibleOrder(o))));
  return {
    name: f.name,
    kg: o.kg,
    date: o.date,
    vehicle: o.vehicle,
    verdict,
    ...(u && u.role !== 'Sales'
      ? {
        farmerPhone: f.mobile,
        driverPhone: o.driverMobile,
        ...(includeOrderId ? { id: o.id } : {}),
      }
      : {}),
  };
}

function issueToken(s: State, o: Order) {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let token = '';
  do {
    token = '';
    while (token.length < 8) {
      for (const n of crypto.getRandomValues(new Uint8Array(16))) {
        if (n >= Math.floor(256 / alphabet.length) * alphabet.length) continue;
        token += alphabet[n % alphabet.length];
        if (token.length === 8) break;
      }
    }
  } while (s.orders.some((x) => x.token === token));
  o.token = token;
}

function nextCounter(s: State, kind: 'order' | 'invoice'): number {
  const extract = (val?: string) => {
    if (!val) return 0;
    const m = /-(\d+)$/.exec(val);
    return m ? Number(m[1]) : 0;
  };
  if (!s.counters) s.counters = { order: 0, invoice: 0 };
  const maxExisting =
    kind === 'order'
      ? s.orders.reduce((max, o) => Math.max(max, extract(o.number)), s.orders.length)
      : s.orders.reduce(
        (max, o) => Math.max(max, extract(o.invoice?.number)),
        s.orders.filter((x) => x.invoice).length,
      );
  s.counters[kind] = Math.max(s.counters[kind] || 0, maxExisting) + 1;
  return s.counters[kind];
}

export function apply(s: State, userId: string, c: Command): string {
  const u = actor(s, userId),
    d = c.data,
    now = new Date().toISOString();
  let id = c.id || crypto.randomUUID();
  const ops = () => check(u.role !== 'Sales', 'Access restricted'),
    admin = () => check(u.role === 'Admin', 'Access restricted');
  const order = () => {
    const o = s.orders.find((x) => x.id === c.id);
    check(o && (u.role !== 'Sales' || o.by === u.id), 'Order not found');
    return o;
  };
  const revise = (o: Order) => {
    if (o.invoice) {
      o.invoice.revisedAt = now;
    }
  };
  const before = structuredClone(
    s.orders.find((x) => x.id === c.id) ||
    s.payments.find((x) => x.id === c.id) ||
    s.farmers.find((x) => x.id === c.id) ||
    null,
  );
  switch (c.action) {
    case 'farmer.create': {
      check(u.role !== 'Ops', 'Access restricted');
      const v = farmer.parse(d),
        old = s.farmers.find((f) => f.mobile === v.mobile);
      check(
        !old,
        old && u.role === 'Sales' && old.by !== u.id
          ? 'This mobile number is already registered. Ask Ops or Admin for help.'
          : `This mobile number is already registered to ${old?.name}`,
      );
      s.farmers.push({ ...v, id, by: u.id });
      break;
    }
    case 'farmer.edit': {
      check(u.role !== 'Ops', 'Access restricted');
      const f = s.farmers.find((x) => x.id === c.id);
      check(f && (u.role !== 'Sales' || f.by === u.id), 'Access restricted');
      const v = farmer.parse(d);
      check(
        !s.farmers.some((x) => x.mobile === v.mobile && x.id !== f.id),
        'Mobile already registered',
      );
      Object.assign(f, v);
      break;
    }
    case 'order.create': {
      check(u.role !== 'Ops', 'Access restricted');
      check(c.key, 'Request key required');
      const old = s.orders.find((o) => o.key === c.key);
      if (old) {
        check(old.by === u.id, 'Request key already used');
        return old.id;
      }
      const v = z.object({ farmerId: required, kg: qty, date, remarks: text.default('') }).parse(d);
      const f = s.farmers.find((x) => x.id === v.farmerId);
      check(f && (u.role !== 'Sales' || f.by === u.id), 'Farmer not found');
      check(s.settings.price > 0, 'Set a price first');
      check(v.kg >= s.settings.minKg && v.kg <= s.settings.maxKg, 'Quantity outside limits');
      s.orders.push({
        ...v,
        id,
        number: `${s.settings.orderPrefix}-${String(nextCounter(s, 'order')).padStart(5, '0')}`,
        farmerName: f.name,
        by: u.id,
        requestedKg: v.kg,
        requestedDate: v.date,
        rate: s.settings.price,
        gst: s.settings.gst,
        total: bill(v.kg, s.settings.price, s.settings.gst),
        received: 0,
        status: 'Requested',
        key: c.key,
        token: '',
        vehicle: '',
        vehicleType: '',
        driver: '',
        driverMobile: '',
      });
      break;
    }
    case 'order.edit': {
      ops();
      const o = order();
      check(isOpsVisibleOrder(o), 'Cannot edit closed order');
      const v = z.object({ kg: qty, date, remarks: text.default('') }).parse(d);
      check(v.kg >= s.settings.minKg && v.kg <= s.settings.maxKg, 'Quantity outside limits');
      const nextTotal = bill(v.kg, o.rate, o.gst);
      check(nextTotal >= o.received, 'Cannot reduce order below money already received');
      Object.assign(o, v, { total: nextTotal });
      revise(o);
      break;
    }
    case 'order.vehicle': {
      const o = order();
      check(isOpsVisibleOrder(o), 'Order closed');
      Object.assign(
        o,
        z
          .object({
            vehicle: text,
            vehicleType: text,
            driver: text,
            driverMobile: z.union([phone, z.literal('')]),
          })
          .parse(d),
      );
      break;
    }
    case 'order.approve': {
      ops();
      const o = order();
      check(o.status === 'Requested', 'Order already reviewed');
      if (Object.keys(d).length) {
        const v = z.object({ kg: qty, date, remarks: text.default('') }).parse(d);
        check(v.kg >= s.settings.minKg && v.kg <= s.settings.maxKg, 'Quantity outside limits');
        Object.assign(o, v, { total: bill(v.kg, o.rate, o.gst) });
      }
      o.status = 'Approved';
      issueToken(s, o);
      break;
    }
    case 'order.reject': {
      const o = s.orders.find((x) => x.id === c.id);
      check(o, 'Order not found');
      if (u.role === 'Sales') {
        check(o.by === u.id && o.status === 'Requested', 'Access restricted');
      }
      check(isOpsVisibleOrder(o), 'Cannot reject closed order');
      o.reason = required.parse(d.reason);
      o.rejectedBy = u.id;
      o.rejectedAt = now;
      o.status = 'Rejected';
      break;
    }
    case 'order.pickup': {
      ops();
      const o = order();
      check(o.status === 'Approved', 'Only approved orders can be released');
      const loadedKg = z.coerce
        .number()
        .positive('Enter a positive loaded weight')
        .max(1000000)
        .parse(d.loadedKg);
      const unpaidReason = z
        .string({ error: 'Enter a reason why the balance is still unpaid' })
        .trim()
        .min(1, 'Enter a reason why the balance is still unpaid');
      const reason = due(o) > 0 ? unpaidReason.parse(d.reason) : text.parse(d.reason || '');
      const variance = pickupVariance(o, loadedKg, s.settings.pickupTolerancePct ?? 2);
      const varianceReason = variance
        ? z
          .string({ error: 'Enter a reason for the weight variance' })
          .trim()
          .min(1, 'Enter a reason for the weight variance')
          .parse(d.varianceReason)
        : '';
      check(
        !variance || (u.role === 'Admin' && d.varianceOverride === true),
        'Weight variance requires an Admin override and reason',
      );
      Object.assign(o, {
        loadedKg,
        photo: '',
        reason,
        varianceReason,
        varianceApprovedBy: variance ? u.id : undefined,
      });
      o.status = 'Picked up';
      o.pickedAt = now;
      o.invoice = {
        number: `${s.settings.invoicePrefix}-${String(nextCounter(s, 'invoice')).padStart(5, '0')}`,
        business: structuredClone(s.settings),
      };
      break;
    }
    case 'order.record.open': {
      admin();
      const o = order();
      check(o.status === 'Picked up', 'Only picked-up orders can be opened as historical records');
      o.recordOpen = true;
      o.recordOpenedBy = u.id;
      o.recordOpenedAt = now;
      break;
    }
    case 'payment.create': {
      ops();
      check(c.key, 'Request key required');
      const old = s.payments.find((p) => p.key === c.key);
      if (old) {
        check(old.by === u.id, 'Request key already used');
        return old.id;
      }
      const o = order();
      if (u.role === 'Ops') check(isOpsVisibleOrder(o), 'Access restricted');
      check(['Approved', 'Picked up'].includes(o.status), 'Order must be approved before payment');
      const v = z
        .object({
          amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
          mode: z.enum(['Cash', 'UPI', 'Bank']),
          reference: text.default(''),
          note: text.default(''),
        })
        .parse(d);
      check(v.amount <= due(o), 'Payment exceeds balance');
      check(v.mode === 'Cash' || v.reference, 'Reference required for UPI and Bank payments');
      id = crypto.randomUUID();
      s.payments.push({ ...v, photo: '', id, orderId: o.id, by: u.id, at: now, key: c.key });
      o.received += v.amount;
      revise(o);
      break;
    }
    case 'payment.edit': {
      ops();
      const p = s.payments.find((x) => x.id === c.id);
      check(p && !p.reverses, 'Payment not found');
      const o = s.orders.find((x) => x.id === p.orderId);
      check(o, 'Order not found');
      if (u.role === 'Ops') check(isOpsVisibleOrder(o), 'Access restricted');
      const v = z
        .object({ mode: z.enum(['Cash', 'UPI', 'Bank']), reference: text, note: text })
        .parse(d);
      check(v.mode === 'Cash' || v.reference, 'Reference required for UPI and Bank payments');
      Object.assign(p, v);
      revise(o);
      break;
    }
    case 'payment.reverse': {
      ops();
      const p = s.payments.find((x) => x.id === c.id);
      check(p && p.amount > 0 && !s.payments.some((x) => x.reverses === p.id), 'Already reversed');
      const o = s.orders.find((x) => x.id === p.orderId);
      check(o, 'Order not found');
      if (u.role === 'Ops') check(isOpsVisibleOrder(o), 'Access restricted');
      id = crypto.randomUUID();
      s.payments.push({
        ...p,
        id,
        amount: -p.amount,
        reverses: p.id,
        note: required.parse(d.reason),
        by: u.id,
        at: now,
        key: c.key || id,
      });
      o.received -= p.amount;
      revise(o);
      break;
    }
    case 'price.set': {
      admin();
      s.settings.price = z.number().int().nonnegative().parse(d.price);
      s.prices.push({ price: s.settings.price, by: u.id, at: now });
      break;
    }
    case 'settings.save': {
      admin();
      const v = z
        .object({
          name: required,
          legalName: required,
          address: text,
          phone: text,
          email: text,
          gstin: text,
          pan: text,
          logo: text,
          bank: text,
          upi: text,
          paymentNote: text,
          price: z.number().int().nonnegative(),
          gst: z.number().min(0).max(100),
          minKg: qty,
          maxKg: qty,
          pickupTolerancePct: z.coerce.number().min(0).max(100).default(2),
          orderPrefix: required,
          invoicePrefix: required,
          recipients: text.default(''),
        })
        .parse(d);
      check(v.minKg <= v.maxKg, 'Invalid quantity limits');
      if (v.price !== s.settings.price) s.prices.push({ price: v.price, by: u.id, at: now });
      s.settings = v;
      break;
    }
    case 'user.create': {
      admin();
      const v = z
        .object({ name: required, mobile: phone, role: z.enum(['Sales', 'Ops', 'Admin']) })
        .parse(d);
      check(!s.users.some((x) => x.mobile === v.mobile), 'Login exists');
      s.users.push({ ...v, id, active: true, tokenVersion: 0 });
      break;
    }
    case 'user.toggle': {
      admin();
      const target = s.users.find((x) => x.id === c.id);
      check(target, 'User not found');
      check(
        !(
          target.active &&
          target.role === 'Admin' &&
          s.users.filter((x) => x.active && x.role === 'Admin').length === 1
        ),
        'Cannot disable last Admin',
      );
      target.active = !target.active;
      target.tokenVersion = (target.tokenVersion || 0) + 1;
      break;
    }
    case 'user.reset': {
      admin();
      const target = s.users.find((x) => x.id === c.id);
      check(target, 'User not found');
      target.tokenVersion = (target.tokenVersion || 0) + 1;
      target.failedLogins = 0;
      target.lockedUntil = undefined;
      break;
    }
    default:
      throw Error('Unknown action');
  }

  function redactAudit(value: unknown): unknown {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(redactAudit);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === 'password' || k === 'passwordHash') {
        continue;
      }
      if (k === 'photo' && typeof v === 'string' && v) {
        out[k] = '[photo]';
        continue;
      }
      if (k === 'logo' && typeof v === 'string' && v.startsWith('data:')) {
        out[k] = '[logo]';
        continue;
      }
      out[k] = redactAudit(v);
    }
    return out;
  }

  s.activity.push({
    by: u.id,
    at: now,
    action: c.action,
    record: id,
    before: redactAudit(before),
    after: c.action.startsWith('user.') ? { id } : redactAudit(d),
  });
  return id;
}
