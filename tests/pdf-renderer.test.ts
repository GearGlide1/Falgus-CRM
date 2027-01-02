import { describe, expect, it } from 'vitest';
import { bill, empty, type Order, type State } from '../packages/shared/src/index.js';
import { bulkPdf, bulkPdfStream, pdf, pdfStream } from '../apps/api/src/invoices.js';
import {
  buildPdfInvoiceData,
  loadDefaultLogoDataUri,
  registerPdfFonts,
  renderInvoicesDataPdfBuffer,
  resolveLogoDataUri,
  splitScriptRuns,
} from '../apps/api/src/pdf/index.js';

function makeFixtureState(): { state: State; paidOrder: Order; rejectedOrder: Order; multiPayOrder: Order } {
  const s = empty();
  s.settings = {
    ...s.settings,
    name: "Falgu's",
    legalName: 'Swadesh Agro Solution Private Limited',
    address: 'Plot 12, Industrial Area, Patna, Bihar 800001',
    phone: '9876543210',
    email: 'accounts@falgus.example',
    gstin: '10AABCS1234F1Z5',
    pan: 'AABCS1234F',
    logo: '/logo.png',
    bank: 'HDFC Bank · A/C 50200012345678 · IFSC HDFC0001234',
    upi: 'falgus@hdfcbank',
    paymentNote: 'Thank you for growing with us. / हमारे साथ जुड़ने के लिए धन्यवाद।',
    gst: 5,
  };

  s.farmers.push(
    {
      id: 'f-1',
      name: 'रामेश्वर यादव (Rameshwar Yadav)',
      mobile: '9999900101',
      village: 'किशनपुर',
      district: 'Patna',
      address: 'Main Road',
      by: 'u-sales',
    },
    {
      id: 'f-2',
      name: 'Rajeshwari Verma',
      mobile: '9999900102',
      village: 'Bihta',
      district: 'Patna',
      address: '',
      by: 'u-sales',
    },
  );

  const paidTotal = bill(300, 1200, 5); // 360000 + 18000 = 378000 paise (₹3,780.00)
  const paidOrder: Order = {
    id: 'o-paid',
    number: 'FG-00001',
    farmerId: 'f-1',
    farmerName: 'रामेश्वर यादव (Rameshwar Yadav)',
    by: 'u-sales',
    kg: 300,
    date: '2026-06-10',
    requestedKg: 300,
    requestedDate: '2026-06-10',
    rate: 1200,
    gst: 5,
    total: paidTotal,
    received: paidTotal,
    status: 'Picked up',
    key: 'k-1',
    token: 'ABCD1234',
    remarks: '',
    vehicle: 'BR01AB1234',
    vehicleType: 'Pickup',
    driver: 'Raju',
    driverMobile: '9999900201',
    loadedKg: 302,
    pickedAt: '2026-06-10T09:30:00.000Z',
    invoice: {
      number: 'INV-00001',
      business: { ...s.settings },
      revisedAt: '2026-06-11T10:00:00.000Z',
    },
  };

  const rejTotal = bill(150, 1200, 18);
  const rejectedOrder: Order = {
    ...paidOrder,
    id: 'o-rej',
    number: 'FG-00002',
    farmerId: 'f-2',
    farmerName: 'Rajeshwari Verma',
    kg: 150,
    gst: 18,
    total: rejTotal,
    received: 50000,
    status: 'Rejected',
    loadedKg: undefined,
    invoice: {
      number: 'INV-00002',
      business: { ...s.settings },
    },
  };

  const multiTotal = bill(1000, 1500, 5);
  const multiPayOrder: Order = {
    ...paidOrder,
    id: 'o-multi',
    number: 'FG-00003',
    kg: 1000,
    rate: 1500,
    gst: 5,
    total: multiTotal,
    received: multiTotal,
    invoice: {
      number: 'INV-00003',
      business: { ...s.settings },
    },
  };

  s.orders.push(paidOrder, rejectedOrder, multiPayOrder);

  s.payments.push(
    {
      id: 'p-1',
      orderId: paidOrder.id,
      amount: 200000,
      mode: 'UPI',
      reference: 'UTR123456789',
      note: '',
      photo: '',
      by: 'u-ops',
      at: '2026-06-09T08:00:00.000Z',
      key: 'pk-1',
    },
    {
      id: 'p-2',
      orderId: paidOrder.id,
      amount: paidTotal - 200000,
      mode: 'Cash',
      reference: 'RCPT-09',
      note: '',
      photo: '',
      by: 'u-ops',
      at: '2026-06-10T09:15:00.000Z',
      key: 'pk-2',
    },
    {
      id: 'p-rej',
      orderId: rejectedOrder.id,
      amount: 50000,
      mode: 'Bank',
      reference: 'NEFT-88',
      note: '',
      photo: '',
      by: 'u-ops',
      at: '2026-06-10T09:15:00.000Z',
      key: 'pk-rej',
    },
  );

  // 45 payment rows to force multi-page pagination with repeating table header & page numbers
  for (let i = 1; i <= 45; i++) {
    s.payments.push({
      id: `pm-${i}`,
      orderId: multiPayOrder.id,
      amount: 35000,
      mode: i % 5 === 0 ? 'UPI' : 'Cash',
      reference: `PAY-REF-${String(i).padStart(3, '0')}`,
      note: '',
      photo: '',
      by: 'u-ops',
      at: `2026-06-${String(((i - 1) % 28) + 1).padStart(2, '0')}T08:00:00.000Z`,
      key: `pkm-${i}`,
      ...(i === 10 ? { reverses: 'pm-9' } : {}),
    });
  }

  return { state: s, paidOrder, rejectedOrder, multiPayOrder };
}

function countPages(buf: Buffer): number {
  return (buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('React-PDF invoice generation', () => {
  it('splits mixed Latin/Devanagari runs while preserving numerals and rupee symbols in Latin', () => {
    expect(splitScriptRuns('INVOICE / चालान')).toEqual([
      { text: 'INVOICE / ', script: 'latin' },
      { text: 'चालान', script: 'devanagari' },
    ]);
    expect(splitScriptRuns('GST / जीएसटी (5%) · ₹1,200.00')).toEqual([
      { text: 'GST / ', script: 'latin' },
      { text: 'जीएसटी', script: 'devanagari' },
      { text: ' (5%) · ₹1,200.00', script: 'latin' },
    ]);
    expect(splitScriptRuns('')).toEqual([]);
  });

  it('preserves PNG/JPEG data URIs and falls back safely for WebP or relative URLs', () => {
    const fallback = 'data:image/png;base64,AAAA';
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const jpeg = 'data:image/jpeg;base64,/9j/4AAQ=';
    const webp = 'data:image/webp;base64,UklGRh4=';
    expect(resolveLogoDataUri(png, fallback)).toBe(png);
    expect(resolveLogoDataUri(jpeg, fallback)).toBe(jpeg);
    expect(resolveLogoDataUri(webp, fallback)).toBe(fallback);
    expect(resolveLogoDataUri('/logo.png', fallback)).toBe(fallback);
    expect(resolveLogoDataUri('', fallback)).toBe(fallback);
  });

  it('renders a valid single-page bilingual PDF invoice with embedded TTF fonts', async () => {
    const { state, paidOrder } = makeFixtureState();
    const buf = await pdf(state, paidOrder);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(buf)).toBe(1);
    const latin1 = buf.toString('latin1');
    expect(latin1).toContain('NunitoSans');
    expect(latin1).toContain('NotoSansDevanagari');
    expect(buf.length).toBeGreaterThan(15_000);
  });

  it('renders a valid rejected invoice PDF without throwing', async () => {
    const { state, rejectedOrder } = makeFixtureState();
    const buf = await pdf(state, rejectedOrder);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(buf)).toBe(1);
  });

  it('paginates invoices with many payment rows across multiple pages', async () => {
    const { state, multiPayOrder } = makeFixtureState();
    const buf = await pdf(state, multiPayOrder);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(buf)).toBeGreaterThanOrEqual(2);
  });

  it('renders bulk multi-invoice PDFs with separate pages per invoice', async () => {
    const { state, paidOrder, rejectedOrder } = makeFixtureState();
    const buf = await bulkPdf(state, [paidOrder, rejectedOrder]);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(buf)).toBeGreaterThanOrEqual(2);
  });

  it('supports renderToStream for single and bulk invoices', async () => {
    const { state, paidOrder, rejectedOrder } = makeFixtureState();
    const singleBuf = await streamToBuffer(await pdfStream(state, paidOrder));
    expect(singleBuf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(singleBuf)).toBe(1);

    const bulkBuf = await streamToBuffer(await bulkPdfStream(state, [paidOrder, rejectedOrder]));
    expect(bulkBuf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(bulkBuf)).toBeGreaterThanOrEqual(2);
  });

  it('supports optional HSN/SAC and discount columns with multi-page item tables', async () => {
    const { state, paidOrder } = makeFixtureState();
    registerPdfFonts();
    const defaultLogo = await loadDefaultLogoDataUri();
    const baseData = buildPdfInvoiceData(state, paidOrder, defaultLogo);
    const items = Array.from({ length: 30 }, (_, i) => ({
      description: `Mushroom compost bag #${i + 1} / मशरूम कम्पोस्ट`,
      sublabel: 'Grade A',
      hsnSac: '31010099',
      quantity: 10,
      unit: 'kg',
      rate: 1200,
      discount: 500,
      amount: 11500,
    }));
    const buf = await renderInvoicesDataPdfBuffer([
      { ...baseData, items, discountTotal: 15000 },
    ]);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(countPages(buf)).toBeGreaterThanOrEqual(2);
  });
});
