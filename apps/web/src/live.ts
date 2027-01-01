import type { Api, Role, Command } from '../../../packages/shared/src/index';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const TOKEN_STORAGE_KEY = 'falgus_auth_token';
let memoryToken: string | null = null;

function getStoredToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    return memoryToken;
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

async function request<T>(path: string, data?: unknown): Promise<T> {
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
  });
  const nextToken = r.headers.get('X-Auth-Token');
  if (nextToken) {
    setStoredToken(nextToken);
  }
  const value = await r.json().catch(() => ({ error: 'Unexpected server response' }));
  if (value && typeof value === 'object' && 'token' in value && typeof value.token === 'string') {
    setStoredToken(value.token);
    delete (value as Record<string, unknown>).token;
  }
  if (!r.ok) {
    if (r.status === 401) setStoredToken(null);
    throw Error(value.error || 'Request failed');
  }
  return value as T;
}

export const api: Api = {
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
  read: () => request('/state'),
  execute: (c: Command) => request('/command', c),
  gate: (token: string) => request('/gate/' + encodeURIComponent(token)),
  lookup: (mobile: string) => request('/farmers/lookup/' + encodeURIComponent(mobile)),
};
