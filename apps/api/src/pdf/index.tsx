import { renderToBuffer, renderToStream } from '@react-pdf/renderer';
import { check, type Order, type State } from '../../../../packages/shared/src/index.js';
import { buildPdfInvoiceData } from './data.js';
import { loadDefaultLogoDataUri, registerPdfFonts } from './fonts.js';
import { InvoicePdfDocument } from './components/InvoicePdfDocument.js';
import type { PdfInvoiceData } from './types.js';

export type {
  PdfBusinessInfo,
  PdfInvoiceData,
  PdfLineItem,
  PdfPaymentRow,
} from './types.js';
export { buildPdfInvoiceData, splitScriptRuns } from './data.js';
export { loadDefaultLogoDataUri, registerPdfFonts, resolveLogoDataUri } from './fonts.js';
export { InvoicePdfDocument } from './components/InvoicePdfDocument.js';

async function prepareInvoices(s: State, orders: Order[]): Promise<PdfInvoiceData[]> {
  check(orders.length > 0, 'No issued invoices found for export.');
  registerPdfFonts();
  const defaultLogoSrc = await loadDefaultLogoDataUri();
  return orders.map((o) => buildPdfInvoiceData(s, o, defaultLogoSrc));
}

export async function renderInvoicesDataPdfBuffer(invoices: PdfInvoiceData[]): Promise<Buffer> {
  check(invoices.length > 0, 'No issued invoices found for export.');
  registerPdfFonts();
  const buffer = await renderToBuffer(<InvoicePdfDocument invoices={invoices} />);
  return Buffer.from(buffer);
}

export async function renderInvoicesPdfBuffer(s: State, orders: Order[]): Promise<Buffer> {
  const invoices = await prepareInvoices(s, orders);
  return renderInvoicesDataPdfBuffer(invoices);
}

export async function renderInvoicePdfBuffer(s: State, o: Order): Promise<Buffer> {
  check(o.invoice, 'Invoice not issued');
  return renderInvoicesPdfBuffer(s, [o]);
}

export async function renderInvoicesPdfStream(
  s: State,
  orders: Order[],
): Promise<NodeJS.ReadableStream> {
  const invoices = await prepareInvoices(s, orders);
  return renderToStream(<InvoicePdfDocument invoices={invoices} />);
}

export async function renderInvoicePdfStream(
  s: State,
  o: Order,
): Promise<NodeJS.ReadableStream> {
  check(o.invoice, 'Invoice not issued');
  return renderInvoicesPdfStream(s, [o]);
}
