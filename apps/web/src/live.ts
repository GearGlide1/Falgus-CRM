import type { Api, Role, Command } from '../../../packages/shared/src/index';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(API_BASE + '/api' + path, {
    method: data !== undefined ? 'POST' : 'GET',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });
  const value = await r.json().catch(() => ({ error: 'Unexpected server response' }));
  if (!r.ok) throw Error(value.error || 'Request failed');
  return value as T;
}

export const api: Api = {
  login: (role: Role, mobile: string, password: string) =>
    request('/auth/login', { role, mobile, password }),
  logout: () => request('/auth/logout', {}),
  me: () => request('/auth/me'),
  read: () => request('/state'),
  execute: (c: Command) => request('/command', c),
  gate: (token: string) => request('/gate/' + encodeURIComponent(token)),
  lookup: (mobile: string) => request('/farmers/lookup/' + encodeURIComponent(mobile)),
};
