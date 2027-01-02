import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import ExcelJS from 'exceljs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import {
  INVOICE_LINK_TTL_DAYS,
  apply,
  autoPassword,
  dayIST,
  type Command,
  type Order,
} from '../packages/shared/src/index';
import { initialize, transact, LiveRepository } from '../apps/api/src/store';
import { invoiceLink } from '../apps/api/src/invoices';
import { migrateCancelledToRejected } from '../apps/api/src/migrations/cancelled-to-rejected';

let mongo: MongoMemoryReplSet;
let child: ChildProcess;
let base = '';
let secret = '';
let salesCookie = '';
let opsCookie = '';
let adminCookie = '';
let orderId = '';
let token = '';
const salesMobile = '9999900001';
const salesPassword = autoPassword(salesMobile);
const opsMobile = '9999900002';
const adminMobile = '9999900003';

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ binary: { version: '8.0.17' }, replSet: { count: 1 } });
  const uri = mongo.getUri('audit');
  await mongoose.connect(uri);
  await initialize();
  const salesHash = await bcrypt.hash(salesPassword, 4);
  const opsHash = await bcrypt.hash(autoPassword(opsMobile), 4);
  const adminHash = await bcrypt.hash(autoPassword(adminMobile), 4);
  await transact((s) => {
    s.users.push(
      { id: 'Sales', name: 'Sales', role: 'Sales', mobile: salesMobile, active: true, passwordHash: salesHash, tokenVersion: 0 },
      { id: 'Ops', name: 'Ops', role: 'Ops', mobile: opsMobile, active: true, passwordHash: opsHash, tokenVersion: 0 },
      { id: 'Admin', name: 'Admin', role: 'Admin', mobile: adminMobile, active: true, passwordHash: adminHash, tokenVersion: 0 },
    );
    const farmerId = apply(s, 'Sales', {
      action: 'farmer.create',
      data: { name: 'Test farmer', mobile: '9999900004', village: 'Village', district: 'Dist', address: 'Private St' },
    });
    orderId = apply(s, 'Sales', {
      action: 'order.create',
      key: 'api-fixture',
      data: { farmerId, kg: 400, date: dayIST(new Date().toISOString()) },
    });
    apply(s, 'Ops', { action: 'order.approve', id: orderId, data: {} });
    token = s.orders[0].token;
  });
  const port = await new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const p = (server.address() as { port: number }).port;
      server.close(() => resolve(p));
    });
  });
  base = `http://127.0.0.1:${port}`;
  secret = crypto.randomUUID() + crypto.randomUUID();
  process.env.SESSION_SECRET = secret;
  child = spawn(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], {
    windowsHide: true,
    stdio: 'pipe',
    env: {
      ...process.env,
      MONGODB_URI: uri,
      PORT: String(port),
      JWT_SECRET: secret,
      JWT_EXPIRES_IN: '12h',
      SESSION_SECRET: secret,
      APP_ORIGIN: `${base},https://falguscrm.vercel.app`,
      NODE_ENV: 'test',
    },
  });
  let output = '';
  child.stdout?.on('data', (d) => (output += d));
  child.stderr?.on('data', (d) => (output += d));
  for (let n = 0; n < 100; n++) {
    try {
      const response = await fetch(base + '/api/auth/me');
      if (response.ok) break;
    } catch {}
    if (child.exitCode !== null) throw Error(output);
    if (n === 99) throw Error('API startup timed out: ' + output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const loginAs = async (role: 'Sales' | 'Ops' | 'Admin', mobile: string) => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': `192.0.2.${role.length}` },
      body: JSON.stringify({ role, mobile, password: autoPassword(mobile) }),
    });
    expect(res.status).toBe(200);
    return res.headers.get('set-cookie')!.split(';')[0];
  };
  salesCookie = await loginAs('Sales', salesMobile);
  opsCookie = await loginAs('Ops', opsMobile);
  adminCookie = await loginAs('Admin', adminMobile);
}, 60000);

afterAll(async () => {
  child?.kill();
  await mongoose.disconnect();
  await mongo?.stop();
}, 30000);

describe('live HTTP audit contracts', () => {
  it('refreshes cached visible state when a transaction changes the workspace', async () => {
    const repository = new LiveRepository();
    const before = await repository.read('Sales');
    await transact((s) => {
      apply(s, 'Sales', { action: 'farmer.create', data: { name: 'Cache test', mobile: '9999900099', village: 'Village' } });
    });
    const after = await repository.read('Sales');
    expect(after.farmers.length).toBe(before.farmers.length + 1);
    expect(after.farmers.some((f) => f.mobile === '9999900099')).toBe(true);
  });

  it.each(['/health', '/api/health'])('serves %s without authentication or session cookies', async (path) => {
    const res = await fetch(base + path);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('ignores malformed unrelated cookies while authenticating a valid session', async () => {
    const res = await fetch(base + '/api/state', { headers: { cookie: `bad=%E0%A4%A; ${salesCookie}` } });
    expect(res.status).toBe(200);
  });

  it('serves 20-day public signed invoice JSON and PDF without login, preserves legacy links, and guards private route', async () => {
    let invoiceId = '';
    await transact((s) => {
      invoiceId = apply(s, 'Sales', {
        action: 'order.create',
        key: 'share-fixture',
        data: { farmerId: s.farmers[0].id, kg: 100, date: s.orders[0].date },
      });
      apply(s, 'Ops', { action: 'order.approve', id: invoiceId, data: {} });
      apply(s, 'Ops', { action: 'order.pickup', id: invoiceId, data: { loadedKg: 100, reason: 'Credit' } });
    });

    const stateRes = await fetch(base + '/api/state', { headers: { cookie: salesCookie } });
    const s = await stateRes.json();
    const inv = s.orders.find((o: { id: string }) => o.id === invoiceId).invoice;
    const publicUrl = new URL(inv.publicUrl);
    expect(publicUrl.origin).toBe(base);
    expect(publicUrl.pathname.startsWith('/i/')).toBe(true);
    const publicToken = decodeURIComponent(publicUrl.pathname.slice(3));
    expect(inv.publicPdfPath).toBe(`/api/public/invoices/${encodeURIComponent(publicToken)}/pdf`);

    // Token lifetime is 20 days
    const decoded = jwt.decode(publicToken) as { exp: number; iat: number };
    expect(decoded.exp - decoded.iat).toBe(INVOICE_LINK_TTL_DAYS * 86400);

    // Public JSON payload works without auth and exposes minimal fields only
    const pubJsonRes = await fetch(`${base}/api/public/invoices/${encodeURIComponent(publicToken)}`);
    expect(pubJsonRes.status).toBe(200);
    expect(pubJsonRes.headers.get('cache-control')).toBe('no-store');
    const pubJson = await pubJsonRes.json();
    expect(pubJson.invoiceNumber).toBe(inv.number);
    expect(pubJson.farmer).toEqual({ name: 'Test farmer', village: 'Village', district: 'Dist' });
    expect(pubJson.farmer.mobile).toBeUndefined();
    expect(pubJson.farmer.address).toBeUndefined();
    expect(pubJson.users).toBeUndefined();
    expect(pubJson.activity).toBeUndefined();
    expect(pubJson.recipients).toBeUndefined();
    expect(pubJson.token).toBeUndefined();

    // Public PDF works without login and is uncached
    const pubPdfRes = await fetch(base + inv.publicPdfPath);
    expect(pubPdfRes.status).toBe(200);
    expect(pubPdfRes.headers.get('content-type')).toContain('application/pdf');
    expect(pubPdfRes.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await pubPdfRes.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');

    // Invalid token -> 404; expired token -> 410
    const badRes = await fetch(`${base}/api/public/invoices/not-a-valid-token`);
    expect(badRes.status).toBe(404);
    const expiredToken = jwt.sign({ typ: 'public-invoice', oid: invoiceId }, secret, {
      algorithm: 'HS256',
      expiresIn: -10,
    });
    const expRes = await fetch(`${base}/api/public/invoices/${encodeURIComponent(expiredToken)}`);
    expect(expRes.status).toBe(410);

    // Legacy 30-day query-signed link continues working
    const legacyUrl = invoiceLink(invoiceId, base);
    const legacyRes = await fetch(legacyUrl);
    expect(legacyRes.status).toBe(200);
    expect(legacyRes.headers.get('content-type')).toContain('application/pdf');

    // Private endpoint requires auth; Ops cannot download archived Picked up invoice
    const privatePath = `/api/invoices/${encodeURIComponent(invoiceId)}`;
    expect((await fetch(base + privatePath)).status).toBe(403);
    expect((await fetch(base + privatePath, { headers: { cookie: opsCookie } })).status).toBe(403);
    const salesPrivate = await fetch(base + privatePath, { headers: { cookie: salesCookie } });
    expect(salesPrivate.status).toBe(200);
    expect(salesPrivate.headers.get('content-type')).toContain('application/pdf');
  });

  it('scopes Ops state, denies Ops farmer lookup/mutations & price edits, and enforces Admin-only bulk exports', async () => {
    // Ops state excludes Picked up orders
    const opsState = await (await fetch(base + '/api/state', { headers: { cookie: opsCookie } })).json();
    expect(opsState.orders.every((o: Order) => o.status === 'Requested' || o.status === 'Approved')).toBe(true);
    expect(opsState.farmers.every((f: { address: string; district: string }) => f.address === '' && f.district === '')).toBe(true);

    // Ops denied farmer lookup, farmer mutations, price.set, and order.record.open
    expect((await fetch(base + '/api/farmers/lookup/9999900004', { headers: { cookie: opsCookie } })).status).toBe(403);
    for (const action of ['farmer.create', 'farmer.edit', 'price.set', 'settings.save', 'order.record.open']) {
      const res = await fetch(base + '/api/command', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: opsCookie },
        body: JSON.stringify({ action, id: orderId, data: { price: 999 } }),
      });
      expect(res.status).toBe(403);
    }

    // Export authorization: 401 unauth, 403 Sales/Ops
    expect(
      (await fetch(base + '/api/invoices/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: [], format: 'xlsx' }),
      })).status,
    ).toBe(401);
    for (const c of [salesCookie, opsCookie]) {
      const res = await fetch(base + '/api/invoices/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: c },
        body: JSON.stringify({ ids: [], format: 'xlsx' }),
      });
      expect(res.status).toBe(403);
    }

    // Create two invoiced orders for ordering & totals verification
    let invA = '';
    let invB = '';
    await transact((s) => {
      invA = apply(s, 'Sales', { action: 'order.create', key: 'exp-a', data: { farmerId: s.farmers[0].id, kg: 100, date: '2026-06-01' } });
      apply(s, 'Ops', { action: 'order.approve', id: invA, data: {} });
      apply(s, 'Ops', { action: 'payment.create', id: invA, key: 'exp-pay-a', data: { amount: 50000, mode: 'Cash' } });
      apply(s, 'Ops', { action: 'order.pickup', id: invA, data: { loadedKg: 100, reason: 'Credit' } });

      invB = apply(s, 'Sales', { action: 'order.create', key: 'exp-b', data: { farmerId: s.farmers[0].id, kg: 200, date: '2026-06-02' } });
      apply(s, 'Ops', { action: 'order.approve', id: invB, data: {} });
      apply(s, 'Ops', { action: 'payment.create', id: invB, key: 'exp-pay-b', data: { amount: 240000, mode: 'Bank', reference: 'UTR1' } });
      apply(s, 'Ops', { action: 'order.pickup', id: invB, data: { loadedKg: 200 } });
    });

    // Limit > 200 returns 400 with readable message (never truncates)
    const tooMany = Array.from({ length: 201 }, (_, i) => `id-${i}`);
    const limitRes = await fetch(base + '/api/invoices/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ ids: tooMany, format: 'xlsx' }),
    });
    expect(limitRes.status).toBe(400);
    expect((await limitRes.json()).error).toContain('200');

    // Empty / non-invoiced IDs returns 400
    const emptyRes = await fetch(base + '/api/invoices/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ ids: [orderId], format: 'pdf' }),
    });
    expect(emptyRes.status).toBe(400);

    // Real XLSX export inspection (with duplicate ID deduplication & exact requested ordering)
    const xlsxRes = await fetch(base + '/api/invoices/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ ids: [invB, invA, invB, orderId], format: 'xlsx' }),
    });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers.get('content-type')).toContain('spreadsheetml.sheet');
    expect(xlsxRes.headers.get('content-disposition')).toContain('attachment; filename="sales-invoices-');
    expect(xlsxRes.headers.get('cache-control')).toBe('no-store');

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await xlsxRes.arrayBuffer()) as unknown as ExcelJS.Buffer);
    const ws = wb.getWorksheet('Sales Invoices')!;
    expect(ws).toBeTruthy();
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.getRow(1).font?.bold).toBe(true);
    expect(ws.getRow(1).values).toEqual([
      undefined,
      'Date',
      'Invoice Number',
      'Party Name',
      'Village',
      'Order Number',
      'KG',
      'Rate',
      'Amount',
      'Received',
      'Balance',
      'Status',
    ]);
    // Exactly 2 data rows (deduplicated invB then invA, ignored uninvoiced orderId) + 1 totals row
    expect(ws.rowCount).toBe(4);
    expect(ws.getRow(2).getCell('F').value).toBe(200);
    expect(ws.getRow(2).getCell('H').value).toBe(2400);
    expect(ws.getRow(2).getCell('H').numFmt).toBe('#,##0.00');
    expect(ws.getRow(2).getCell('K').value).toBe('Paid');
    expect(ws.getRow(3).getCell('F').value).toBe(100);
    expect(ws.getRow(3).getCell('H').value).toBe(1200);
    expect(ws.getRow(3).getCell('I').value).toBe(500);
    expect(ws.getRow(3).getCell('J').value).toBe(700);
    expect(ws.getRow(3).getCell('K').value).toBe('Partially Paid');
    // Totals row
    expect(ws.getRow(4).getCell('F').value).toBe(300);
    expect(ws.getRow(4).getCell('H').value).toBe(3600);
    expect(ws.getRow(4).getCell('I').value).toBe(2900);
    expect(ws.getRow(4).getCell('J').value).toBe(700);

    // Real combined PDF export inspection
    const pdfRes = await fetch(base + '/api/invoices/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ ids: [invB, invA], format: 'pdf' }),
    });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toContain('application/pdf');
    expect(pdfRes.headers.get('content-disposition')).toContain('attachment; filename="sales-invoices-');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString()).toBe('%PDF-');
    // Two combined invoices should produce >= 2 PDF pages
    expect((pdfBuf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThanOrEqual(2);

    // Closed-order editing blocked for Admin; Open Record succeeds and stays Picked up
    const editClosed = await fetch(base + '/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ action: 'order.edit', id: invA, data: { kg: 150, date: '2026-06-01', remarks: '' } }),
    });
    expect(editClosed.status).toBe(400);
    expect((await editClosed.json()).error).toContain('closed');

    const openRes = await fetch(base + '/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({ action: 'order.record.open', id: invA, data: {} }),
    });
    expect(openRes.status).toBe(200);
  });

  it('migrates legacy Cancelled orders to Rejected idempotently without inventing timestamps', async () => {
    const withActivityId = 'legacy-cancel-with-activity';
    const noActivityId = 'legacy-cancel-no-activity';
    const activityAt = '2025-11-10T09:15:00.000Z';

    await transact((s) => {
      const f = s.farmers[0];
      const baseOrd = s.orders[0];
      s.orders.push(
        {
          ...baseOrd,
          id: withActivityId,
          number: 'FG-90001',
          key: 'legacy-1',
          token: '',
          status: 'Cancelled' as unknown as Order['status'],
          reason: 'Customer postponed',
          cancelledBy: 'Admin',
          received: 50000,
          farmerId: f.id,
        },
        {
          ...baseOrd,
          id: noActivityId,
          number: 'FG-90002',
          key: 'legacy-2',
          token: '',
          status: 'Cancelled' as unknown as Order['status'],
          reason: 'Old import',
          cancelledBy: 'Ops',
          received: 0,
          farmerId: f.id,
        },
      );
      s.activity.push({
        by: 'Admin',
        at: activityAt,
        action: 'order.cancel',
        record: withActivityId,
        before: { status: 'Requested' },
        after: { reason: 'Customer postponed' },
      });
    });

    // Dry run reports without mutating
    const dry = await migrateCancelledToRejected({ dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.cancelledFound).toBe(2);
    expect(dry.updated).toBe(0);
    expect(dry.timestampsRecoveredFromActivity).toBe(1);
    expect(dry.timestampsLeftUnset).toBe(1);

    // Apply migrates accurately
    const applied = await migrateCancelledToRejected({ dryRun: false });
    expect(applied.updated).toBe(2);

    const adminState = await (await fetch(base + '/api/state', { headers: { cookie: adminCookie } })).json();
    const m1 = adminState.orders.find((o: Order) => o.id === withActivityId);
    const m2 = adminState.orders.find((o: Order) => o.id === noActivityId);
    expect(m1).toMatchObject({
      status: 'Rejected',
      reason: 'Customer postponed',
      rejectedBy: 'Admin',
      rejectedAt: activityAt,
      received: 50000,
    });
    expect(m2.status).toBe('Rejected');
    expect(m2.rejectedBy).toBe('Ops');
    expect(m2.rejectedAt).toBeUndefined();

    // Re-run is a no-op
    const rerun = await migrateCancelledToRejected({ dryRun: false });
    expect(rerun.cancelledFound).toBe(0);
    expect(rerun.updated).toBe(0);
  });

  it('returns a credentialed CORS preflight for the approved frontend origin', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'OPTIONS',
      headers: {
        origin: base,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type,authorization',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(base);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
    expect(res.headers.get('access-control-expose-headers')).toContain('Content-Disposition');
  });

  it('rejects CORS preflight from an unapproved origin', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://unapproved.example',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('includes CORS headers on approved authenticated error responses', async () => {
    const res = await fetch(base + '/api/command', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'order.approve', id: orderId, data: {} }),
    });
    expect(res.status).toBe(401);
    expect(res.headers.get('access-control-allow-origin')).toBe(base);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
  });

  const actions: Command['action'][] = [
    'order.edit',
    'order.approve',
    'order.pickup',
    'order.record.open',
    'payment.create',
    'payment.edit',
    'payment.reverse',
    'price.set',
    'settings.save',
    'user.create',
    'user.toggle',
    'user.reset',
  ];
  it.each(actions)('Sales receives HTTP 403 for %s', async (action) => {
    const res = await fetch(base + '/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: salesCookie },
      body: JSON.stringify({ action, id: orderId, data: {} }),
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Access restricted' });
  });

  it.each(['order.token.rotate', 'order.token.revoke', 'order.cancel'])(
    'rejects removed command %s with HTTP 400 Unknown action',
    async (action) => {
      const res = await fetch(base + '/api/command', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ action, id: orderId, data: { reason: 'Legacy' } }),
      });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Unknown action');
    },
  );

  it('unauthenticated writes fail with 401', async () => {
    const res = await fetch(base + '/api/command', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'order.approve', id: orderId, data: {} }),
    });
    expect(res.status).toBe(401);
  });

  it('public gate returns only loading fields without a session', async () => {
    const res = await fetch(base + '/api/gate/' + token);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.verdict).toBe('Clear to load');
    expect(Object.keys(body).sort()).toEqual(['date', 'kg', 'name', 'vehicle', 'verdict']);
  });

  it('seeds default Admin Anurag (8527290989) with auto bcrypt password and supports Bearer token auth without cookies', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ role: 'Admin', mobile: '8527290989', password: '8527290989@falgus' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-expose-headers')).toContain('X-Auth-Token');
    const bearer = res.headers.get('x-auth-token');
    expect(bearer).toBeTruthy();
    const user = await res.json();
    expect(user.token).toBe(bearer);
    expect(user).toMatchObject({ name: 'Anurag', mobile: '8527290989', role: 'Admin', active: true });
    expect(user.passwordHash).toBeUndefined();

    const stateRes = await fetch(base + '/api/state', {
      headers: { origin: base, authorization: `Bearer ${bearer}` },
    });
    expect(stateRes.status).toBe(200);
    const stateBody = await stateRes.json();
    expect(Array.isArray(stateBody.users)).toBe(true);
  });

  it('rate limits repeated public token checks with a readable JSON error', async () => {
    let last: Response | undefined;
    for (let i = 0; i < 11; i++) last = await fetch(base + '/api/gate/UNKNOWN');
    expect(last!.status).toBe(429);
    expect((await last!.json()).error).toContain('Too many token checks');
  });

  it('returns a readable message when login role is omitted', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ mobile: '8527290989', password: '8527290989@falgus' }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Choose who you are signing in as');
  });

  it('sets SameSite=None; Secure cookies on cross-site login requests regardless of NODE_ENV', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: 'https://falguscrm.vercel.app', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.10' },
      body: JSON.stringify({ role: 'Admin', mobile: '8527290989', password: '8527290989@falgus' }),
    });
    expect(res.status).toBe(200);
    const sc = res.headers.get('set-cookie') || '';
    expect(sc).toContain('SameSite=None');
    expect(sc).toContain('Secure');
  });

  it('invalidates the JWT on logout so replay returns 401', async () => {
    const loginRes = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.11' },
      body: JSON.stringify({ role: 'Admin', mobile: '8527290989', password: '8527290989@falgus' }),
    });
    expect(loginRes.status).toBe(200);
    const bearer = loginRes.headers.get('x-auth-token')!;
    expect((await fetch(base + '/api/state', { headers: { authorization: `Bearer ${bearer}` } })).status).toBe(200);
    expect((await fetch(base + '/api/auth/logout', { method: 'POST', headers: { origin: base, authorization: `Bearer ${bearer}` } })).status).toBe(200);
    expect((await fetch(base + '/api/state', { headers: { authorization: `Bearer ${bearer}` } })).status).toBe(401);
    expect(await (await fetch(base + '/api/auth/me', { headers: { authorization: `Bearer ${bearer}` } })).json()).toBeNull();
  });

  it('locks out a mobile after 10 wrong logins and allows login after window expires', async () => {
    const lockMobile = '9999900002';
    for (let i = 0; i < 10; i++) {
      const res = await fetch(base + '/api/auth/login', {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json', 'cf-connecting-ip': `198.51.100.${i + 1}` },
        body: JSON.stringify({ role: 'Ops', mobile: lockMobile, password: 'wrong' }),
      });
      expect(res.status).toBe(400);
    }
    const locked = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.99' },
      body: JSON.stringify({ role: 'Ops', mobile: lockMobile, password: 'wrong' }),
    });
    expect(locked.status).toBe(429);
    expect((await locked.json()).error).toContain('Try again in 15 minutes');

    await transact((s) => {
      const u = s.users.find((x) => x.mobile === lockMobile)!;
      u.lockedUntil = new Date(Date.now() - 1000).toISOString();
    });
    const ok = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.100' },
      body: JSON.stringify({ role: 'Ops', mobile: lockMobile, password: autoPassword(lockMobile) }),
    });
    expect(ok.status).toBe(200);
  });
});
