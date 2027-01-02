import type { Express } from 'express';

/** Public readiness probes: never cache, authenticate, or create a session. */
export function registerHealthRoutes(app: Express, isReady: () => boolean) {
  app.get(['/health', '/api/health'], (_req, res) => {
    const ok = isReady();
    res.set('Cache-Control', 'no-store');
    res.status(ok ? 200 : 503).json({ ok });
  });
}
