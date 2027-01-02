import type { Api, Role, Command, PublicInvoicePayload } from '../../../packages/shared/src/index';

export const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'falgus_auth_token';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours; server expiry remains authoritative
let memoryToken: string | null = null;

interface StoredToken {
  token: string;
  expiresAt: number;
}

function getStoredToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredToken>;
      if (parsed && typeof parsed.token === 'string' && typeof parsed.expiresAt === 'number') {
        if (parsed.expiresAt <= Date.now()) {
          localStorage.removeItem(TOKEN_STORAGE_KEY);
          return null;
        }
        memoryToken = parsed.token;
        return memoryToken;
      }
    } catch {
      // Legacy bare token format; accept once until refreshed
    }
    memoryToken = raw;
    return memoryToken;
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) {
      const payload: StoredToken = { token, expiresAt: Date.now() + TOKEN_TTL_MS };
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(payload));
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

async function response(path: string, data?: unknown, signal?: AbortSignal): Promise<Response> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const r = await fetch(API_BASE + '/api' + path, {
    method: data !== undefined ? 'POST' : 'GET',
    credentials: 'include',
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
    signal,
  });
  if (!r.ok) {
    if (r.status === 401 && path !== '/auth/login' && path !== '/auth/logout') {
      setStoredToken(null);
    }
    const value = await r.json().catch(() => null);
    throw Error(value?.error || (r.status === 401 ? 'Session expired' : 'Request failed'));
  }
  return r;
}

async function request<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await response(path, data, signal);
  let value;
  try {
    value = await r.json();
  } catch {
    throw Error('Unexpected server response');
  }
  const nextToken = r.headers.get('X-Auth-Token');
  if (nextToken) setStoredToken(nextToken);
  if (value && typeof value === 'object' && typeof value.token === 'string') {
    setStoredToken(value.token);
    delete value.token;
  }
  if (path === '/auth/me' && value === null) setStoredToken(null);
  return value as T;
}

function parseFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="?([^";\r\n]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
}

export class PublicInvoiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function fetchPublicInvoicePdf(pdfPath: string): Promise<Blob> {
  const url = /^https?:\/\//i.test(pdfPath) ? pdfPath : `${API_BASE}${pdfPath}`;
  const r = await fetch(url, { method: 'GET', credentials: 'omit' });
  if (!r.ok) {
    const value = await r.json().catch(() => null);
    throw new PublicInvoiceError(r.status, value?.error || 'Could not download PDF');
  }
  if (!r.headers.get('content-type')?.includes('application/pdf')) {
    throw Error('Unexpected server response');
  }
  return r.blob();
}

export const api: Api = {
  invoice: async (id: string) => {
    const r = await response('/invoices/' + encodeURIComponent(id));
    if (!r.headers.get('content-type')?.includes('application/pdf')) {
      throw Error('Unexpected server response');
    }
    return r.blob();
  },
  publicInvoice: async (token: string) => {
    const r = await fetch(`${API_BASE}/api/public/invoices/${encodeURIComponent(token)}`, {
      method: 'GET',
      credentials: 'omit',
    });
    if (!r.ok) {
      const value = await r.json().catch(() => null);
      throw new PublicInvoiceError(
        r.status,
        value?.error || (r.status === 410 ? 'This invoice link has expired.' : 'Invoice link is invalid or unavailable.'),
      );
    }
    let value: PublicInvoicePayload;
    try {
      value = (await r.json()) as PublicInvoicePayload;
    } catch {
      throw Error('Unexpected server response');
    }
    if (!value || typeof value !== 'object' || typeof value.invoiceNumber !== 'string') {
      throw Error('Unexpected server response');
    }
    return value;
  },
  exportInvoices: async (ids: string[], format: 'pdf' | 'xlsx') => {
    const r = await response('/invoices/export', { ids, format });
    const contentType = r.headers.get('content-type') || '';
    const expectedType =
      format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (!contentType.includes(expectedType)) {
      throw Error('Unexpected server response');
    }
    const blob = await r.blob();
    const filename = parseFilename(
      r.headers.get('content-disposition'),
      `sales-invoices.${format}`,
    );
    return { blob, filename };
  },
  login: (role: Role, mobile: string, password: string) =>
    request('/auth/login', { role, mobile, password }),
  logout: async () => {
    try {
      await request('/auth/logout', {});
    } finally {
      setStoredToken(null);
    }
  },
  me: () => request('/auth/me'),
  read: (signal?: AbortSignal) => request('/state', undefined, signal),
  execute: (c: Command) => request('/command', c),
  gate: (token: string) => request('/gate/' + encodeURIComponent(token)),
  lookup: (mobile: string) => request('/farmers/lookup/' + encodeURIComponent(mobile)),
};
