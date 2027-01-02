import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { registerHealthRoutes } from '../apps/api/src/health';

let server: Server;
let base: string;
let ready = true;
beforeAll(async () => {
  const app = express();
  registerHealthRoutes(app, () => ready);
  app.use((_req, res) => { res.status(401).end(); });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())));

describe('public health probes', () => {
  it.each(['/health', '/api/health'])('%s supports GET and HEAD without cookies or caching', async path => {
    ready = true;
    const res = await fetch(base + path);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('set-cookie')).toBeNull();
    const head = await fetch(base + path, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
  });
  it.each(['/health', '/api/health'])('%s reports an unavailable database', async path => {
    ready = false;
    const res = await fetch(base + path);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
