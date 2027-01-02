import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium, type Browser } from '@playwright/test';
import { money, due, check, orderStatusLabel, type State, type Order } from '../../../packages/shared/src/index.js';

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
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const sign = (id: string, expiry: number) =>
  createHmac('sha256', process.env.SESSION_SECRET!).update(`${id}.${expiry}`).digest('hex');

export function invoiceLink(id: string, apiOrigin?: string) {
  const expiry = Date.now() + 30 * 86400000;
  const base = (process.env.API_ORIGIN || apiOrigin || `http://localhost:${process.env.PORT || 4000}`).trim().replace(/\/+$/, '');
  return `${base}/api/invoices/${encodeURIComponent(id)}?expires=${expiry}&signature=${sign(id, expiry)}`;
}

export function verifyLink(id: string, expiry: number, signature: string) {
  const expected = Buffer.from(sign(id, expiry));
  const received = Buffer.from(signature);
  return expiry > Date.now() && received.length === expected.length && timingSafeEqual(expected, received);
}

export async function pdf(s: State, o: Order) {
  check(o.invoice, 'Invoice not issued');
  const b = o.invoice.business;
  const farmer = s.farmers.find((f) => f.id === o.farmerId);
  const payments = s.payments.filter((p) => p.orderId === o.id);
  const subtotal = Math.round(o.kg * o.rate);
  const taxAmount = Math.max(0, o.total - subtotal);
  const balance = due(o);

  const logo = await readFile('assets/brand/falgus-logo.png');
  const nunito400 = await readFile(
    'node_modules/@fontsource/nunito-sans/files/nunito-sans-latin-400-normal.woff2',
  );
  const nunito700 = await readFile(
    'node_modules/@fontsource/nunito-sans/files/nunito-sans-latin-700-normal.woff2',
  );
  const font = await readFile(
    'node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2',
  );
  const logoSrc = b.logo.startsWith('data:image/')
    ? b.logo
    : `data:image/png;base64,${logo.toString('base64')}`;

  const partyLine = farmer ? [farmer.village, farmer.district].filter(Boolean).join(', ') : '';
  const companyMeta = [
    b.gstin ? `GSTIN: ${b.gstin}` : '',
    b.pan ? `PAN: ${b.pan}` : '',
    b.phone || '',
    b.email || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page { size: A4; margin: 14mm; }
  @font-face { font-family: 'Nunito Sans'; font-weight: 400; src: url(data:font/woff2;base64,${nunito400.toString('base64')}); }
  @font-face { font-family: 'Nunito Sans'; font-weight: 700; src: url(data:font/woff2;base64,${nunito700.toString('base64')}); }
  @font-face { font-family: Hindi; src: url(data:font/woff2;base64,${font.toString('base64')}); }
  * { box-sizing: border-box; }
  body { font-family: 'Nunito Sans', Hindi, sans-serif; color: #202224; margin: 0; font-size: 13px; line-height: 1.5; }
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
  <div class="section head-row">
    <div>
      <span class="eyebrow">INVOICE / चालान</span>
      <h1 class="inv-num">${esc(o.invoice.number)}</h1>
    </div>
    <div style="text-align:right">
      <span class="label">Date / तारीख</span>
      <span class="val">${esc((o.pickedAt || o.date).slice(0, 10))}</span>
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
      ${['Cancelled','Rejected'].includes(o.status)?'<strong>CANCELLED — nothing due / रद्द</strong>':balance===0?'<strong>PAID IN FULL / भुगतान पूर्ण</strong>':''}
      <div class="sum-row sum-balance"><span>Balance due / बकाया</span><span class="num">${money(balance)}</span></div>
    </div>
  </div>
  ${
    payments.length
      ? `<div class="section">
          <span class="label" style="margin-bottom:6px">Payment history / भुगतान इतिहास</span>
          <table>
            <thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th class="num">Amount</th></tr></thead>
            <tbody>
              ${payments
                .map(
                  (p) =>
                    `<tr><td>${esc(p.at.slice(0, 10))}</td><td>${esc(p.mode)}${p.reverses ? ' (Reversal / वापसी)' : ''}</td><td>${esc(p.reference || '—')}</td><td class="num">${money(p.amount)}</td></tr>`,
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
</body>
</html>`;

  const browser = await getBrowser();
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    return await page.pdf({ format: 'A4', printBackground: true });
  } finally {
    await context.close();
  }
}
