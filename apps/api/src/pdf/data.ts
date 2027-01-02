import {
  check,
  dayIST,
  due,
  invoiceStatus,
  isRejectedStatus,
  orderStatusLabel,
  type Order,
  type State,
} from '../../../../packages/shared/src/index.js';
import { resolveLogoDataUri } from './fonts.js';
import type { PdfInvoiceData } from './types.js';

export interface ScriptRun {
  text: string;
  script: 'latin' | 'devanagari';
}

const DEVANAGARI_RE = /([\u0900-\u097F\uA8E0-\uA8FF]+)/g;

/**
 * Splits mixed English/Hindi text into contiguous script runs so each run can
 * be rendered with its matching TTF font while keeping numerals and ₹ in Nunito Sans.
 */
export function splitScriptRuns(text: string): ScriptRun[] {
  if (!text) return [];
  const runs: ScriptRun[] = [];
  let lastIndex = 0;
  DEVANAGARI_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DEVANAGARI_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ text: text.slice(lastIndex, match.index), script: 'latin' });
    }
    runs.push({ text: match[0], script: 'devanagari' });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    runs.push({ text: text.slice(lastIndex), script: 'latin' });
  }
  return runs;
}

/**
 * Builds the normalized PDF invoice data model from CRM state and order while
 * preserving existing calculations, rounding, GST, and currency values verbatim.
 */
export function buildPdfInvoiceData(
  s: State,
  o: Order,
  defaultLogoSrc: string,
): PdfInvoiceData {
  check(o.invoice, 'Invoice not issued');
  const b = o.invoice.business;
  const farmer = s.farmers.find((f) => f.id === o.farmerId);
  const payments = s.payments
    .filter((p) => p.orderId === o.id)
    .map((p) => ({
      id: p.id,
      date: dayIST(p.at),
      mode: p.mode,
      ...(p.reverses ? { reverses: p.reverses } : {}),
      reference: p.reference || '',
      amount: p.amount,
    }));

  const subtotal = Math.round(o.kg * o.rate);
  const taxAmount = Math.max(0, o.total - subtotal);
  const balance = due(o);
  const voided = isRejectedStatus(o.status);

  return {
    invoiceNumber: o.invoice.number,
    invoiceDate: dayIST(o.pickedAt || o.date),
    ...(o.invoice.revisedAt ? { revisedAt: o.invoice.revisedAt } : {}),
    orderNumber: o.number,
    orderDate: o.date,
    ...(o.loadedKg !== undefined ? { loadedKg: o.loadedKg } : {}),
    status: o.status,
    statusLabel: orderStatusLabel(o),
    paymentStatus: invoiceStatus(o),
    voided,
    paidInFull: !voided && balance === 0,
    business: {
      name: b.name,
      legalName: b.legalName,
      address: b.address,
      phone: b.phone,
      email: b.email,
      gstin: b.gstin,
      pan: b.pan,
      logoSrc: resolveLogoDataUri(b.logo, defaultLogoSrc),
      bank: b.bank,
      upi: b.upi,
      paymentNote: b.paymentNote,
    },
    farmerName: o.farmerName,
    farmerLocation: farmer ? [farmer.village, farmer.district].filter(Boolean).join(', ') : '',
    items: [
      {
        description: 'Mushroom compost / मशरूम कम्पोस्ट',
        sublabel: 'Billed quantity / बिल की मात्रा',
        quantity: o.kg,
        unit: 'kg',
        rate: o.rate,
        amount: subtotal,
      },
    ],
    subtotal,
    discountTotal: 0,
    gstPercent: o.gst,
    taxAmount,
    total: o.total,
    received: o.received,
    balance,
    payments,
  };
}
