import type { Page } from '@playwright/test';
import { apply, empty, gate, visible, type Role, type User } from '../../packages/shared/src/index';

// Browser-only test transport. Never connects to the configured production API.
// HTTP integration coverage against a temporary MongoDB lives in audit-api.test.ts.
export async function installFixture(page: Page) {
  const s = empty();
  let user: User | null = null;
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  for (const [index, role] of (['Sales', 'Ops', 'Admin'] as Role[]).entries()) {
    s.users.push({ id: role, name: role, role, mobile: `999990000${index + 1}`, active: true });
  }
  for (const [index, name, village, kg] of [
    [1, 'Rameshwar Yadav', 'Kishanpur', 400],
    [2, 'Rajeshwari Verma', 'Rampur', 300],
  ] as const) {
    const farmerId = apply(s, 'Sales', { action: 'farmer.create', data: { name, village, mobile: `000000010${index}` } });
    const id = apply(s, 'Sales', { action: 'order.create', key: `fixture-${index}`, data: { farmerId, kg, date } });
    if (index === 2) {
      apply(s, 'Ops', { action: 'order.approve', id, data: {} });
      apply(s, 'Ops', { action: 'payment.create', id, key: 'fixture-payment', data: { amount: kg * 1200, mode: 'Cash' } });
      apply(s, 'Ops', { action: 'order.pickup', id, data: { loadedKg: 302 } });
      s.orders.find(o => o.id === id)!.invoice!.publicUrl = 'https://api.example.test/api/invoices/shared?expires=1&signature=test';
    }
  }
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    try {
      let body: unknown;
      if (path === '/auth/login') {
        const input = request.postDataJSON();
        user = s.users.find(u => u.role === input.role && u.mobile === input.mobile) || null;
        if (!user || input.password !== `${user.mobile}@falgus`) throw Error('Invalid credentials');
        body = { ...user, token: 'browser-test-token' };
      } else if (path === '/auth/me') body = user;
      else if (path === '/auth/logout') { user = null; body = null; }
      else if (path.startsWith('/gate/')) body = gate(s, decodeURIComponent(path.slice(6)), user || undefined);
      else {
        if (!user) { await route.fulfill({ status: 401, json: { error: 'Session expired' } }); return; }
        if (path === '/state') body = visible(s, user);
        else if (path === '/command') body = apply(s, user.id, request.postDataJSON());
        else if (path.startsWith('/farmers/lookup/')) {
          const f = visible(s, user).farmers.find(f => f.mobile === path.split('/').pop());
          body = f ? { id: f.id, name: f.name, village: f.village } : null;
        } else if (path.startsWith('/invoices/')) {
          await route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7\nBrowser download fixture' });
          return;
        } else throw Error(`Unexpected test endpoint: ${path}`);
      }
      await route.fulfill({ json: body });
    } catch (e) {
      await route.fulfill({ status: 400, json: { error: (e as Error).message } });
    }
  });
}
