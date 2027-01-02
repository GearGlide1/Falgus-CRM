import type { Page } from '@playwright/test';
import {
  apply,
  dayIST,
  due,
  empty,
  gate,
  invoiceStatus,
  isRejectedStatus,
  visible,
  type PublicInvoicePayload,
  type Role,
  type User,
} from '../../packages/shared/src/index';

// Browser-only test transport. Never connects to the configured production API.
// Real HTTP + MongoDB + PDF + ExcelJS integration coverage lives in tests/audit-api.test.ts.
export async function installFixture(page: Page) {
  const s = empty();
  let user: User | null = null;
  const date = dayIST(new Date().toISOString());

  for (const [index, role] of (['Sales', 'Ops', 'Admin'] as Role[]).entries()) {
    s.users.push({ id: role, name: role, role, mobile: `999990000${index + 1}`, active: true });
  }

  for (const [index, name, village, kg] of [
    [1, 'Rameshwar Yadav', 'Kishanpur', 400],
    [2, 'Rajeshwari Verma', 'Rampur', 300],
  ] as const) {
    const farmerId = apply(s, 'Sales', {
      action: 'farmer.create',
      data: { name, village, mobile: `000000010${index}`, district: 'Lucknow' },
    });
    const id = apply(s, 'Sales', {
      action: 'order.create',
      key: `fixture-${index}`,
      data: { farmerId, kg, date },
    });
    if (index === 2) {
      apply(s, 'Ops', { action: 'order.approve', id, data: {} });
      apply(s, 'Ops', { action: 'payment.create', id, key: 'fixture-payment', data: { amount: kg * 1200, mode: 'Cash' } });
      apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 302 } });
    }
  }

  const publicToken = 'fixture-public-token';
  const enrichState = (st: ReturnType<typeof visible>) => ({
    ...st,
    orders: st.orders.map((o) =>
      o.invoice
        ? {
            ...o,
            invoice: {
              ...o.invoice,
              publicUrl: `http://127.0.0.1:5174/i/${publicToken}`,
              publicPdfPath: `/api/public/invoices/${publicToken}/pdf`,
            },
          }
        : o,
    ),
  });

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    try {
      let body: unknown;
      if (path === '/auth/login') {
        const input = request.postDataJSON();
        user = s.users.find((u) => u.role === input.role && u.mobile === input.mobile) || null;
        if (!user || input.password !== `${user.mobile}@falgus`) throw Error('Invalid credentials');
        body = { ...user, token: 'browser-test-token' };
      } else if (path === '/auth/me') {
        body = user;
      } else if (path === '/auth/logout') {
        user = null;
        body = null;
      } else if (path.startsWith('/public/invoices/')) {
        const parts = path.slice('/public/invoices/'.length).split('/');
        const tok = decodeURIComponent(parts[0] || '');
        if (tok === 'expired-token') {
          await route.fulfill({ status: 410, json: { error: 'This invoice link has expired.' } });
          return;
        }
        if (tok !== publicToken) {
          await route.fulfill({ status: 404, json: { error: 'Invoice link is invalid or unavailable.' } });
          return;
        }
        if (parts[1] === 'pdf') {
          await route.fulfill({
            contentType: 'application/pdf',
            headers: { 'Cache-Control': 'no-store' },
            body: '%PDF-1.7\nPublic browser fixture',
          });
          return;
        }
        const invOrder = s.orders.find((o) => Boolean(o.invoice))!;
        const farmer = s.farmers.find((f) => f.id === invOrder.farmerId)!;
        const payload: PublicInvoicePayload = {
          invoiceNumber: invOrder.invoice!.number,
          invoiceDate: invOrder.pickedAt || invOrder.date,
          orderNumber: invOrder.number,
          orderDate: invOrder.date,
          pickedAt: invOrder.pickedAt,
          loadedKg: invOrder.loadedKg,
          status: invOrder.status,
          kg: invOrder.kg,
          rate: invOrder.rate,
          gst: invOrder.gst,
          total: invOrder.total,
          received: invOrder.received,
          balance: due(invOrder),
          invoiceStatus: invoiceStatus(invOrder),
          voided: isRejectedStatus(invOrder.status),
          business: invOrder.invoice!.business,
          farmer: { name: farmer.name, village: farmer.village, district: farmer.district },
          payments: s.payments
            .filter((p) => p.orderId === invOrder.id)
            .map((p) => ({ id: p.id, amount: p.amount, mode: p.mode, reference: p.reference, at: p.at })),
          pdfPath: `/api/public/invoices/${publicToken}/pdf`,
          expiresAt: new Date(Date.now() + 20 * 86400000).toISOString(),
        };
        body = payload;
      } else if (path.startsWith('/gate/')) {
        body = gate(s, decodeURIComponent(path.slice(6)), user || undefined);
      } else {
        if (!user) {
          await route.fulfill({ status: 401, json: { error: 'Session expired' } });
          return;
        }
        if (path === '/state') {
          body = enrichState(visible(s, user));
        } else if (path === '/command') {
          body = apply(s, user.id, request.postDataJSON());
        } else if (path === '/invoices/export') {
          if (user.role !== 'Admin') {
            await route.fulfill({ status: 403, json: { error: 'Access restricted' } });
            return;
          }
          const reqBody = request.postDataJSON() as { ids: string[]; format: 'pdf' | 'xlsx' };
          if (reqBody.format === 'pdf') {
            await route.fulfill({
              contentType: 'application/pdf',
              headers: { 'Content-Disposition': `attachment; filename="sales-invoices-${date}.pdf"` },
              body: '%PDF-1.7\nExport fixture',
            });
          } else {
            await route.fulfill({
              contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              headers: { 'Content-Disposition': `attachment; filename="sales-invoices-${date}.xlsx"` },
              body: 'xlsx-fixture',
            });
          }
          return;
        } else if (path.startsWith('/farmers/lookup/')) {
          if (user.role === 'Ops') {
            await route.fulfill({ status: 403, json: { error: 'Access restricted' } });
            return;
          }
          const f = visible(s, user).farmers.find((f) => f.mobile === path.split('/').pop());
          body = f ? { id: f.id, name: f.name, village: f.village } : null;
        } else if (path.startsWith('/invoices/')) {
          await route.fulfill({
            contentType: 'application/pdf',
            body: '%PDF-1.7\nBrowser download fixture',
          });
          return;
        } else {
          throw Error(`Unexpected test endpoint: ${path}`);
        }
      }
      await route.fulfill({ json: body });
    } catch (e) {
      const msg = (e as Error).message;
      await route.fulfill({
        status: msg === 'Access restricted' ? 403 : 400,
        json: { error: msg },
      });
    }
  });
}

/** Seeds enough issued invoices across two pages to test Sales Invoices pagination & selection. */
export async function installManyInvoicesFixture(page: Page) {
  const s = empty();
  let user: User | null = null;
  const date = dayIST(new Date().toISOString());

  s.users.push({ id: 'Admin', name: 'Admin', role: 'Admin', mobile: '9999900003', active: true });
  const farmerId = apply(s, 'Admin', {
    action: 'farmer.create',
    data: { name: 'Bulk Grower', village: 'Kishanpur', mobile: '9000000001' },
  });

  for (let i = 1; i <= 12; i++) {
    const id = apply(s, 'Admin', {
      action: 'order.create',
      key: `bulk-${i}`,
      data: { farmerId, kg: 100 + i * 10, date },
    });
    apply(s, 'Admin', { action: 'order.approve', id, data: {} });
    if (i % 3 === 0) {
      const total = (100 + i * 10) * 1200;
      apply(s, 'Admin', { action: 'payment.create', id, key: `bulk-pay-${i}`, data: { amount: total, mode: 'Cash' } });
    } else if (i % 3 === 1) {
      apply(s, 'Admin', { action: 'payment.create', id, key: `bulk-pay-${i}`, data: { amount: 50000, mode: 'UPI', reference: `UTR${i}` } });
    }
    apply(s, 'Admin', { action: 'order.pickup', id, data: { loadedKg: 100 + i * 10, reason: i % 3 === 0 ? '' : 'Credit' } });
  }

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    if (path === '/auth/login') {
      user = s.users[0];
      await route.fulfill({ json: { ...user, token: 'bulk-token' } });
      return;
    }
    if (path === '/auth/me') {
      await route.fulfill({ json: user });
      return;
    }
    if (path === '/state') {
      await route.fulfill({ json: visible(s, s.users[0]) });
      return;
    }
    if (path === '/invoices/export') {
      const reqBody = request.postDataJSON() as { ids: string[]; format: 'pdf' | 'xlsx' };
      await route.fulfill({
        contentType:
          reqBody.format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers: {
          'Content-Disposition': `attachment; filename="sales-invoices-${date}.${reqBody.format}"`,
          'X-Export-Count': String(reqBody.ids.length),
        },
        body: reqBody.format === 'pdf' ? '%PDF-1.7\nBulk PDF' : 'bulk-xlsx',
      });
      return;
    }
    await route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
}
