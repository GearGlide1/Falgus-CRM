import { createHmac, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import ExcelJS from 'exceljs';
import {
  INVOICE_LINK_TTL_DAYS,
  check,
  dayIST,
  due,
  invoiceStatus,
  isRejectedStatus,
  type Order,
  type PublicInvoicePayload,
  type State,
} from '../../../packages/shared/src/index.js';
import {
  renderInvoicePdfBuffer,
  renderInvoicePdfStream,
  renderInvoicesPdfBuffer,
  renderInvoicesPdfStream,
} from './pdf/index.js';

function getSigningSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.JWT_SECRET || '';
  check(secret.length >= 16, 'Invoice signing secret is not configured');
  return secret;
}

// ─── Legacy query-signed invoice links (retained for backwards compatibility) ───
const signLegacy = (id: string, expiry: number) =>
  createHmac('sha256', getSigningSecret()).update(`${id}.${expiry}`).digest('hex');

export function invoiceLink(id: string, apiOrigin?: string) {
  const expiry = Date.now() + 30 * 86400000;
  const base = (
    process.env.API_ORIGIN ||
    apiOrigin ||
    `http://localhost:${process.env.PORT || 4000}`
  )
    .trim()
    .replace(/\/+$/, '');
  return `${base}/api/invoices/${encodeURIComponent(id)}?expires=${expiry}&signature=${signLegacy(id, expiry)}`;
}

export function verifyLink(id: string, expiry: number, signature: string) {
  if (!Number.isFinite(expiry) || !signature) return false;
  const expected = Buffer.from(signLegacy(id, expiry));
  const received = Buffer.from(signature);
  return expiry > Date.now() && received.length === expected.length && timingSafeEqual(expected, received);
}

// ─── Public, signed, 20-day expiring invoice tokens ───
interface PublicInvoiceClaims {
  typ: 'public-invoice';
  oid: string;
  exp?: number;
}

export function createPublicInvoiceToken(orderId: string): { token: string; expiresAt: string } {
  const token = jwt.sign(
    { typ: 'public-invoice', oid: orderId } satisfies Omit<PublicInvoiceClaims, 'exp'>,
    getSigningSecret(),
    { algorithm: 'HS256', expiresIn: `${INVOICE_LINK_TTL_DAYS}d` },
  );
  const decoded = jwt.decode(token) as { exp: number };
  return { token, expiresAt: new Date(decoded.exp * 1000).toISOString() };
}

export function verifyPublicInvoiceToken(
  token: string,
): { orderId: string; expiresAt: string; expired: boolean } | null {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, getSigningSecret(), {
      algorithms: ['HS256'],
    }) as PublicInvoiceClaims;
    if (decoded?.typ !== 'public-invoice' || typeof decoded.oid !== 'string' || !decoded.oid) {
      return null;
    }
    return {
      orderId: decoded.oid,
      expiresAt: decoded.exp ? new Date(decoded.exp * 1000).toISOString() : '',
      expired: false,
    };
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return { orderId: '', expiresAt: '', expired: true };
    }
    return null;
  }
}

export function publicInvoiceUrl(token: string, frontendOrigin: string): string {
  return `${frontendOrigin.replace(/\/+$/, '')}/i/${encodeURIComponent(token)}`;
}

export function publicInvoicePdfPath(token: string): string {
  return `/api/public/invoices/${encodeURIComponent(token)}/pdf`;
}

/**
 * Minimal unauthenticated invoice projection.
 * Intentionally excludes staff records, internal activity, email recipients,
 * request keys, gate tokens, farmer mobile/address, and unrelated records.
 */
export function buildPublicInvoicePayload(
  s: State,
  o: Order,
  token: string,
  expiresAt: string,
): PublicInvoicePayload {
  check(o.invoice, 'Invoice not issued');
  const b = o.invoice.business;
  const farmer = s.farmers.find((f) => f.id === o.farmerId);
  const payments = s.payments
    .filter((p) => p.orderId === o.id)
    .map((p) => ({
      id: p.id,
      amount: p.amount,
      mode: p.mode,
      reference: p.reference,
      at: p.at,
      ...(p.reverses ? { reverses: p.reverses } : {}),
    }));

  return {
    invoiceNumber: o.invoice.number,
    invoiceDate: o.pickedAt || o.date,
    ...(o.invoice.revisedAt ? { revisedAt: o.invoice.revisedAt } : {}),
    orderNumber: o.number,
    orderDate: o.date,
    ...(o.pickedAt ? { pickedAt: o.pickedAt } : {}),
    ...(o.loadedKg !== undefined ? { loadedKg: o.loadedKg } : {}),
    status: o.status,
    kg: o.kg,
    rate: o.rate,
    gst: o.gst,
    total: o.total,
    received: o.received,
    balance: due(o),
    invoiceStatus: invoiceStatus(o),
    voided: isRejectedStatus(o.status),
    business: {
      name: b.name,
      legalName: b.legalName,
      address: b.address,
      phone: b.phone,
      email: b.email,
      gstin: b.gstin,
      pan: b.pan,
      logo: b.logo,
      bank: b.bank,
      upi: b.upi,
      paymentNote: b.paymentNote,
    },
    farmer: {
      name: o.farmerName,
      village: farmer?.village || '',
      district: farmer?.district || '',
    },
    payments,
    pdfPath: publicInvoicePdfPath(token),
    expiresAt,
  };
}

// ─── Server-side PDF rendering via @react-pdf/renderer (no browser required) ───
export async function bulkPdf(s: State, orders: Order[]): Promise<Buffer> {
  return renderInvoicesPdfBuffer(s, orders);
}

export async function pdf(s: State, o: Order): Promise<Buffer> {
  return renderInvoicePdfBuffer(s, o);
}

export async function bulkPdfStream(s: State, orders: Order[]): Promise<NodeJS.ReadableStream> {
  return renderInvoicesPdfStream(s, orders);
}

export async function pdfStream(s: State, o: Order): Promise<NodeJS.ReadableStream> {
  return renderInvoicePdfStream(s, o);
}

export async function bulkXlsx(s: State, orders: Order[]): Promise<Buffer> {
  check(orders.length > 0, 'No issued invoices found for export.');
  const farmerMap = new Map(s.farmers.map((f) => [f.id, f]));

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Falgus CRM';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Sales Invoices', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Invoice Number', key: 'invoiceNumber', width: 18 },
    { header: 'Party Name', key: 'partyName', width: 26 },
    { header: 'Village', key: 'village', width: 18 },
    { header: 'Order Number', key: 'orderNumber', width: 16 },
    { header: 'KG', key: 'kg', width: 12 },
    { header: 'Rate', key: 'rate', width: 12 },
    { header: 'Amount', key: 'amount', width: 16 },
    { header: 'Received', key: 'received', width: 16 },
    { header: 'Balance', key: 'balance', width: 16 },
    { header: 'Status', key: 'status', width: 20 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: 'middle' };
  headerRow.height = 24;

  let totalKg = 0;
  let totalAmount = 0;
  let totalReceived = 0;
  let totalBalance = 0;

  for (const o of orders) {
    if (!o.invoice) continue;
    const farmer = farmerMap.get(o.farmerId);
    const voided = isRejectedStatus(o.status);
    const payStatus = invoiceStatus(o);
    const balancePaise = due(o);

    const amountRupees = Number((o.total / 100).toFixed(2));
    const receivedRupees = Number((o.received / 100).toFixed(2));
    const balanceRupees = Number((balancePaise / 100).toFixed(2));
    const rateRupees = Number((o.rate / 100).toFixed(2));

    if (!voided) {
      totalKg += o.kg;
      totalAmount += o.total;
      totalReceived += o.received;
      totalBalance += balancePaise;
    }

    sheet.addRow({
      date: dayIST(o.pickedAt || o.date),
      invoiceNumber: o.invoice.number,
      partyName: o.farmerName,
      village: farmer?.village || '',
      orderNumber: o.number,
      kg: o.kg,
      rate: rateRupees,
      amount: amountRupees,
      received: receivedRupees,
      balance: balanceRupees,
      status: voided ? `${payStatus} (${o.status})` : payStatus,
    });
  }

  const lastDataRow = sheet.rowCount;
  for (let r = 2; r <= lastDataRow; r++) {
    sheet.getCell(`F${r}`).numFmt = '#,##0';
    sheet.getCell(`G${r}`).numFmt = '#,##0.00';
    sheet.getCell(`H${r}`).numFmt = '#,##0.00';
    sheet.getCell(`I${r}`).numFmt = '#,##0.00';
    sheet.getCell(`J${r}`).numFmt = '#,##0.00';
  }

  const totalsRow = sheet.addRow({
    date: '',
    invoiceNumber: '',
    partyName: 'Totals',
    village: '',
    orderNumber: '',
    kg: totalKg,
    rate: '',
    amount: Number((totalAmount / 100).toFixed(2)),
    received: Number((totalReceived / 100).toFixed(2)),
    balance: Number((totalBalance / 100).toFixed(2)),
    status: '',
  });
  totalsRow.font = { bold: true };
  totalsRow.getCell('F').numFmt = '#,##0';
  totalsRow.getCell('H').numFmt = '#,##0.00';
  totalsRow.getCell('I').numFmt = '#,##0.00';
  totalsRow.getCell('J').numFmt = '#,##0.00';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
