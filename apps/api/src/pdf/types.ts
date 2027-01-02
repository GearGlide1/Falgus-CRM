import type { InvoiceStatus, LegacyStatus } from '../../../../packages/shared/src/index.js';

export interface PdfLineItem {
  description: string;
  sublabel?: string;
  hsnSac?: string;
  quantity: number;
  unit: string;
  rate: number; // paise
  discount?: number; // paise
  amount: number; // paise (pre-tax line total)
}

export interface PdfPaymentRow {
  id: string;
  date: string;
  mode: string;
  reverses?: string;
  reference: string;
  amount: number; // paise
}

export interface PdfBusinessInfo {
  name: string;
  legalName: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  pan: string;
  logoSrc: string;
  bank: string;
  upi: string;
  paymentNote: string;
}

export interface PdfInvoiceData {
  invoiceNumber: string;
  invoiceDate: string;
  revisedAt?: string;
  orderNumber: string;
  orderDate: string;
  loadedKg?: number;
  status: LegacyStatus;
  statusLabel: string;
  paymentStatus: InvoiceStatus;
  voided: boolean;
  paidInFull: boolean;
  business: PdfBusinessInfo;
  farmerName: string;
  farmerLocation: string;
  items: PdfLineItem[];
  subtotal: number; // paise
  discountTotal: number; // paise
  gstPercent: number;
  taxAmount: number; // paise
  total: number; // paise
  received: number; // paise
  balance: number; // paise
  payments: PdfPaymentRow[];
}
