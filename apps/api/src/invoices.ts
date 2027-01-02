import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import jwt from 'jsonwebtoken';
import ExcelJS from 'exceljs';
import { chromium, type Browser } from '@playwright/test';
import {
  INVOICE_LINK_TTL_DAYS,
  check,
  dayIST,
  due,
  invoiceStatus,
  isRejectedStatus,
  money,
  orderStatusLabel,
  type Order,
  type PublicInvoicePayload,
  type State,
} from '../../../packages/shared/src/index.js';

let sharedBrowser: Browser | null = null;
let launchingBrowser: Promise<Browser> | null = null;

async function getBrowser(): Promise<Browser> {
  if (sharedBrowser?.isConnected()) return sharedBrowser;
  if (!launchingBrowser) {
    const channel = process.env.PDF_BROWSER_CHANNEL?.trim();
    launchingBrowser = chromium
      .launch({
        headless: true,
        ...(channel ? { channel } : {}),
      })
      .then((browser) => {
        sharedBrowser = browser;
        browser.on('disconnected', () => {
          if (sharedBrowser === browser) sharedBrowser = null;
        });
        return browser;
      })
      .finally(() => {
        launchingBrowser = null;
      });
  }
  return launchingBrowser;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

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

// ─── Shared invoice HTML/PDF rendering ───
interface PdfAssets {
  logoDataUri: string;
  nunito400: string;
  nunito700: string;
  hindiFont: string;
}

let cachedAssets: PdfAssets | null = null;
async function loadPdfAssets(): Promise<PdfAssets> {
  if (cachedAssets) return cachedAssets;
  const [logo, nunito400, nunito700, font] = await Promise.all([
    readFile('assets/brand/falgus-logo.png'),
    readFile(
      'node_modules/@fontsource/nunito-sans/files/nunito-sans-latin-400-normal.woff2',
    ),
    readFile(
      'node_modules/@fontsource/nunito-sans/files/nunito-sans-latin-700-normal.woff2',
    ),
    readFile(
      'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2',
    ),
  ]);
  cachedAssets = {
    logoDataUri: `data:image/png;base64,${logo.toString('base64')}`,
    nunito400: nunito400.toString('base64'),
    nunito700: nunito700.toString('base64'),
    hindiFont: font.toString('base64'),
  };
  return cachedAssets;
}

function renderInvoiceBlock(s: State, o: Order, defaultLogoSrc: string): string {
  check(o.invoice, 'Invoice not issued');
  const b = o.invoice.business;
  const farmer = s.farmers.find((f) => f.id === o.farmerId);
  const payments = s.payments.filter((p) => p.orderId === o.id);
  const subtotal = Math.round(o.kg * o.rate);
  const taxAmount = Math.max(0, o.total - subtotal);
  const balance = due(o);
  const logoSrc = b.logo.startsWith('data:image/') ? b.logo : defaultLogoSrc;
  const partyLine = farmer ? [farmer.village, farmer.district].filter(Boolean).join(', ') : '';
  const companyMeta = [
    b.gstin ? `GSTIN: ${b.gstin}` : '',
    b.pan ? `PAN: ${b.pan}` : '',
    b.phone || '',
    b.email || '',
  ]
    .filter(Boolean)
    .join(' · ');

  return `<article class="invoice-doc">
  <div class="section head-row">
    <div>
      <span class="eyebrow">INVOICE / चालान</span>
      <h1 class="inv-num">${esc(o.invoice.number)}</h1>
    </div>
    <div style="text-align:right">
      <span class="label">Date / तारीख</span>
      <span class="val">${esc(dayIST(o.pickedAt || o.date))}</span>
    </div>
  </div>
  <div class="section company">
    <img src="${esc(logoSrc)}" alt="${esc(b.legalName)}">
    <div>
      <h2>${esc(b.legalName)}</h2>
      ${b.address ? `<p>${esc(b.address)}</p>` : ''}
      ${companyMeta ? `<small>${esc(companyMeta)}</small>` : ''}
    </div>
  </div>
  <div class="section grid">
    <div>
      <span class="label">Farmer / किसान</span>
      <span class="val">${esc(o.farmerName)}</span>
      ${partyLine ? `<br><small>${esc(partyLine)}</small>` : ''}
    </div>
    <div>
      <span class="label">Order / ऑर्डर</span>
      <span class="val">${esc(o.number)}</span><br><small>${esc(orderStatusLabel(o))}</small>
      <br><small>Pickup: ${esc(o.date)}${o.loadedKg ? ` · Loaded / लदा वजन: ${o.loadedKg.toLocaleString('en-IN')} kg` : ''}</small>
    </div>
  </div>
  <div class="section">
    <table>
      <thead>
        <tr>
          <th>Description / विवरण</th>
          <th class="num">Qty / मात्रा</th>
          <th class="num">Rate / दर</th>
          <th class="num">Amount / राशि</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Mushroom compost / मशरूम कम्पोस्ट<br><small>Billed quantity / बिल की मात्रा</small></td>
          <td class="num">${o.kg.toLocaleString('en-IN')} kg</td>
          <td class="num">${money(o.rate)}</td>
          <td class="num">${money(subtotal)}</td>
        </tr>
      </tbody>
    </table>
  </div>
  <div class="section summary-wrap">
    <div class="summary">
      <div class="sum-row"><span>Subtotal / उप-कुल</span><span class="num">${money(subtotal)}</span></div>
      <div class="sum-row"><span>GST / जीएसटी (${o.gst}%)</span><span class="num">${money(taxAmount)}</span></div>
      <div class="sum-row sum-total"><span>Total / कुल</span><span class="num">${money(o.total)}</span></div>
      <div class="sum-row"><span>Received / प्राप्त</span><span class="num">${money(o.received)}</span></div>
      ${isRejectedStatus(o.status)
      ? '<strong>REJECTED — nothing due / अस्वीकृत</strong>'
      : balance === 0
        ? '<strong>PAID IN FULL / भुगतान पूर्ण</strong>'
        : ''
    }
      <div class="sum-row sum-balance"><span>Balance due / बकाया</span><span class="num">${money(balance)}</span></div>
    </div>
  </div>
  ${payments.length
      ? `<div class="section">
          <span class="label" style="margin-bottom:6px">Payment history / भुगतान इतिहास</span>
          <table>
            <thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th class="num">Amount</th></tr></thead>
            <tbody>
              ${payments
        .map(
          (p) =>
            `<tr><td>${esc(dayIST(p.at))}</td><td>${esc(p.mode)}${p.reverses ? ' (Reversal / वापसी)' : ''}</td><td>${esc(p.reference || '—')}</td><td class="num">${money(p.amount)}</td></tr>`,
        )
        .join('')}
            </tbody>
          </table>
        </div>`
      : ''
    }
  <div class="section">
    ${b.bank || b.upi ? `<p style="margin:0 0 4px"><strong>Bank &amp; UPI:</strong> ${esc([b.bank, b.upi ? `UPI: ${b.upi}` : ''].filter(Boolean).join(' · '))}</p>` : ''}
    ${b.paymentNote ? `<p style="margin:0 0 4px">${esc(b.paymentNote)}</p>` : ''}
    ${o.invoice.revisedAt ? `<small>Revised / संशोधित: ${esc(o.invoice.revisedAt)}</small>` : ''}
  </div>
</article>`;
}

export async function renderInvoicesHtml(s: State, orders: Order[]): Promise<string> {
  const assets = await loadPdfAssets();
  const blocks = orders.map((o) => renderInvoiceBlock(s, o, assets.logoDataUri)).join('\n');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page { size: A4; margin: 14mm; }
  @font-face { font-family: 'Nunito Sans'; font-weight: 400; src: url(data:font/woff2;base64,${assets.nunito400}); }
  @font-face { font-family: 'Nunito Sans'; font-weight: 700; src: url(data:font/woff2;base64,${assets.nunito700}); }
  @font-face { font-family: Hindi; src: url(data:font/woff2;base64,${assets.hindiFont}); }
  * { box-sizing: border-box; }
  body { font-family: 'Nunito Sans', Hindi, sans-serif; color: #202224; margin: 0; font-size: 13px; line-height: 1.5; }
  .invoice-doc { page-break-after: always; break-after: page; }
  .invoice-doc:last-child { page-break-after: auto; break-after: auto; }
  .section { padding: 14px 0; border-bottom: 1px solid #e4e7ed; break-inside: avoid; page-break-inside: avoid; }
  .section:last-child { border-bottom: 0; }
  .head-row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #3262d7; padding-bottom: 14px; }
  .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.6px; color: #5a5e66; }
  .inv-num { margin: 2px 0 0; font-size: 24px; font-weight: 700; }
  .company { display: flex; gap: 16px; align-items: flex-start; }
  .company img { width: 56px; height: 56px; object-fit: contain; border-radius: 6px; }
  .company h2 { margin: 0 0 2px; font-size: 17px; }
  .company p { margin: 0 0 2px; color: #5a5e66; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .label { display: block; font-size: 11px; font-weight: 700; color: #5a5e66; text-transform: uppercase; letter-spacing: 0.4px; }
  .val { font-size: 14px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; }
  th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid #e4e7ed; }
  th { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #5a5e66; background: #f5f6fa; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .summary-wrap { display: flex; justify-content: flex-end; }
  .summary { width: 280px; }
  .sum-row { display: flex; justify-content: space-between; padding: 5px 0; }
  .sum-total { border-top: 1px solid #d5d8e0; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 700; }
  .sum-balance { font-weight: 700; }
  small { color: #5a5e66; }
</style>
</head>
<body>
${blocks}
</body>
</html>`;
}

export async function bulkPdf(s: State, orders: Order[]): Promise<Buffer> {
  check(orders.length > 0, 'No issued invoices found for export.');
  const html = await renderInvoicesHtml(s, orders);
  const browser = await getBrowser();
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    return Buffer.from(await page.pdf({ format: 'A4', printBackground: true }));
  } finally {
    await context.close();
  }
}

export async function pdf(s: State, o: Order): Promise<Buffer> {
  check(o.invoice, 'Invoice not issued');
  return bulkPdf(s, [o]);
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
