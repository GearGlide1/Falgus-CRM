/// <reference types="vite/client" />
import { beforeEach, afterEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubEnv('VITE_API_URL', 'https://api.example.test');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('downloads invoices from the API with bearer authentication', async () => {
  localStorage.setItem('falgus_auth_token', JSON.stringify({ token: 'test-token', expiresAt: Date.now() + 60000 }));
  const fetcher = vi.fn().mockResolvedValue(new Response('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } }));
  vi.stubGlobal('fetch', fetcher);
  const { api } = await import('../apps/web/src/live');
  expect(await (await api.invoice('invoice-one')).text()).toBe('%PDF-1.7');
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.example.test/api/invoices/invoice-one',
    expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      credentials: 'include',
    }),
  );
});

it('fetches public invoices without credentials or auth headers', async () => {
  localStorage.setItem('falgus_auth_token', 'should-not-be-sent');
  const fetcher = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ invoiceNumber: 'INV-00001', pdfPath: '/api/public/invoices/tok/pdf' }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetcher);
  const { api } = await import('../apps/web/src/live');
  const payload = await api.publicInvoice('tok');
  expect(payload.invoiceNumber).toBe('INV-00001');
  expect(fetcher).toHaveBeenCalledWith('https://api.example.test/api/public/invoices/tok', {
    method: 'GET',
    credentials: 'omit',
  });
});

it('rejects an HTML fallback instead of treating it as successful state', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>SPA fallback</html>')));
  const { api } = await import('../apps/web/src/live');
  await expect(api.read()).rejects.toThrow('Unexpected server response');
});

it('rejects HTML returned by a PDF endpoint', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response('<html>SPA fallback</html>', { headers: { 'Content-Type': 'text/html' } })),
  );
  const { api } = await import('../apps/web/src/live');
  await expect(api.invoice('one')).rejects.toThrow('Unexpected server response');
});

it('does not replay a failed write when the session has expired', async () => {
  localStorage.setItem('falgus_auth_token', 'expired');
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Session expired' }), { status: 401 }));
  vi.stubGlobal('fetch', fetcher);
  const { api } = await import('../apps/web/src/live');
  await expect(api.execute({ action: 'price.set', data: { price: 1200 } })).rejects.toThrow('Session expired');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('falgus_auth_token')).toBeNull();
});

it('clears local credentials when logout cannot reach the server', async () => {
  localStorage.setItem('falgus_auth_token', 'old-token');
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const { api } = await import('../apps/web/src/live');
  await expect(api.logout()).rejects.toThrow('Failed to fetch');
  expect(localStorage.getItem('falgus_auth_token')).toBeNull();
});

it('exports invoices with expected format validation and attachment filename parsing', async () => {
  localStorage.setItem('falgus_auth_token', JSON.stringify({ token: 'admin-tok', expiresAt: Date.now() + 60000 }));
  const fetcher = vi.fn().mockResolvedValue(
    new Response('xlsx-bytes', {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="sales-invoices-2027-01-02.xlsx"',
      },
    }),
  );
  vi.stubGlobal('fetch', fetcher);
  const { api } = await import('../apps/web/src/live');
  const result = await api.exportInvoices(['ord-1'], 'xlsx');
  expect(result.filename).toBe('sales-invoices-2027-01-02.xlsx');
  expect(await result.blob.text()).toBe('xlsx-bytes');
});
