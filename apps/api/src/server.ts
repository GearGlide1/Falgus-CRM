import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import compression from 'compression';
import {
  ipKeyGenerator,
  rateLimit,
  type ClientRateLimitInfo,
  type Store,
} from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  autoPassword,
  check,
  apply,
  phone,
  type Command,
  type User,
} from '../../../packages/shared/src/index.js';
import { initialize, RateLimitModel, state, transact, LiveRepository, userById, userByMobile, farmerByMobile } from './store.js';
import { invoiceLink, pdf, verifyLink } from './invoices.js';
import { registerHealthRoutes } from './health.js';

const BCRYPT_ROUNDS = 12;
const TOKEN_COOKIE = 'falgus_token';
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '12h') as jwt.SignOptions['expiresIn'];
const COOKIE_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours
const ACCOUNT_LOCK_LIMIT = 10;
const ACCOUNT_LOCK_MS = 15 * 60 * 1000;
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('dummy-timing-guard', BCRYPT_ROUNDS);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

class MongoRateLimitStore implements Store {
  windowMs: number;
  prefix: string;
  constructor(prefix: string, windowMs: number) {
    this.prefix = prefix;
    this.windowMs = windowMs;
  }
  async increment(key: string): Promise<ClientRateLimitInfo> {
    const id = `${this.prefix}:${key}`;
    const now = Date.now();
    const doc = await RateLimitModel.findById(id).lean() as { totalHits: number; resetTime: Date } | null;
    if (!doc || doc.resetTime.getTime() <= now) {
      const resetTime = new Date(now + this.windowMs);
      await RateLimitModel.findByIdAndUpdate(
        id,
        { $set: { totalHits: 1, resetTime } },
        { upsert: true },
      );
      return { totalHits: 1, resetTime };
    }
    const updated = await RateLimitModel.findByIdAndUpdate(
      id,
      { $inc: { totalHits: 1 } },
      { returnDocument: 'after' },
    ).lean() as { totalHits: number; resetTime: Date };
    return { totalHits: updated.totalHits, resetTime: updated.resetTime };
  }
  async decrement(key: string): Promise<void> {
    const id = `${this.prefix}:${key}`;
    await RateLimitModel.updateOne(
      { _id: id, totalHits: { $gt: 0 } },
      { $inc: { totalHits: -1 } },
    );
  }
  async resetKey(key: string): Promise<void> {
    await RateLimitModel.deleteOne({ _id: `${this.prefix}:${key}` });
  }
}

function isTrustedProxy(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '');
  if (clean === '127.0.0.1' || clean === '::1') return true;
  if (clean.startsWith('10.') || clean.startsWith('192.168.')) return true;
  if (clean.startsWith('172.')) {
    const second = Number(clean.split('.')[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function clientIp(req: Request): string {
  const cfIp = req.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = (req.get('x-forwarded-for') || '').split(',')[0].trim();
  if (xff) return xff;
  return req.ip || 'unknown';
}

function isCrossSiteRequest(req: Request): boolean {
  const origin = normalizeOrigin(req.get('origin') || '');
  return Boolean(origin) && origin !== `${req.protocol}://${req.get('host')}`;
}

interface TokenPayload {
  sub: string;
  role: User['role'];
  tv: number;
}

const uri = process.env.MONGODB_URI || '';
const jwtSecret = process.env.JWT_SECRET || '';
const sessionSecret = process.env.SESSION_SECRET || jwtSecret;

const PRODUCTION_FRONTEND_ORIGIN = 'https://falguscrm.vercel.app';
const LOCAL_FRONTEND_ORIGINS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

const allowedOrigins = new Set(
  [
    ...(process.env.NODE_ENV === 'production' ? [PRODUCTION_FRONTEND_ORIGIN] : []),
    ...(process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'
      ? LOCAL_FRONTEND_ORIGINS
      : []),
    ...(process.env.APP_ORIGIN || '').split(','),
  ]
    .map(normalizeOrigin)
    .filter((origin): origin is string => Boolean(origin)),
);

check(uri, 'Set MONGODB_URI in .env');
check(jwtSecret.length >= 32, 'Set JWT_SECRET to at least 32 random characters');

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      // Ignore a malformed cookie rather than failing every request.
    }
  }
  return out;
}

function getTokenFromRequest(req: Request): string | null {
  const auth = req.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const bearer = auth.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[TOKEN_COOKIE] || null;
}

function signAuthToken(user: User): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    tv: user.tokenVersion || 0,
  };
  return jwt.sign(payload, jwtSecret, {
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
}

function setAuthCookie(res: Response, token: string, crossSite: boolean) {
  res.cookie(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: crossSite ? 'none' : 'strict',
    secure: crossSite,
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

function clearAuthCookie(res: Response, crossSite: boolean) {
  res.clearCookie(TOKEN_COOKIE, {
    httpOnly: true,
    sameSite: crossSite ? 'none' : 'strict',
    secure: crossSite,
    path: '/',
  });
}

function safeUser(u: User): Omit<User, 'passwordHash' | 'tokenVersion' | 'failedLogins' | 'lockedUntil'> {
  const { passwordHash: _, tokenVersion: __, failedLogins: ___, lockedUntil: ____, ...safe } = u;
  return safe;
}

async function resolveSessionUser(req: Request): Promise<User | null> {
  const token = getTokenFromRequest(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as TokenPayload;
    if (!decoded?.sub) return null;
    const u = await userById(decoded.sub);
    if (!u?.active) return null;
    if ((u.tokenVersion || 0) !== (decoded.tv || 0)) return null;
    return u;
  } catch {
    return null;
  }
}

async function ensureDefaultAdmin() {
  const adminMobile = phone.parse(process.env.DEFAULT_ADMIN_MOBILE || '8527290989');
  const adminName = (process.env.DEFAULT_ADMIN_NAME || 'Anurag').trim();
  const existing = await userByMobile(adminMobile);
  if (existing) {
    if (existing.role !== 'Admin' || !existing.active || !existing.passwordHash?.startsWith('$2')) {
      const hash = await bcrypt.hash(autoPassword(adminMobile), BCRYPT_ROUNDS);
      await transact((curr) => {
        const target = curr.users.find((u) => u.mobile === adminMobile);
        if (target) {
          target.role = 'Admin';
          target.active = true;
          target.name = target.name || adminName;
          target.passwordHash = hash;
          target.tokenVersion = target.tokenVersion || 0;
        }
      });
    }
    return;
  }
  const hash = await bcrypt.hash(autoPassword(adminMobile), BCRYPT_ROUNDS);
  await transact((curr) => {
    if (curr.users.some((u) => u.mobile === adminMobile)) return;
    curr.users.push({
      id: crypto.randomUUID(),
      name: adminName,
      mobile: adminMobile,
      role: 'Admin',
      active: true,
      passwordHash: hash,
      tokenVersion: 0,
    });
  });
  console.info(`Default Admin ready: ${adminName} (${adminMobile})`);
}

if (!process.env.SESSION_SECRET) {
  process.env.SESSION_SECRET = sessionSecret;
}

// Keep the app and MongoDB in the same region; network latency affects every request.
await mongoose.connect(uri, { maxPoolSize: 20, minPoolSize: 2 });
await initialize();
await ensureDefaultAdmin();

const repo = new LiveRepository();
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', isTrustedProxy);

// Allow the separately hosted Vercel frontend to send authenticated requests.
app.use((req, res, next) => {
  const origin = normalizeOrigin(req.get('origin') || '');
  res.set('Vary', 'Origin');

  if (origin && allowedOrigins.has(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    res.set('Access-Control-Expose-Headers', 'X-Auth-Token');
    res.set(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    );
  }

  if (req.method === 'OPTIONS') {
    if (!origin) {
      res.status(204).end();
      return;
    }
    if (!allowedOrigins.has(origin)) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    res.status(204).end();
    return;
  }
  next();
});

app.use(helmet());
app.use(compression());
app.use(express.json({ limit: '5mb' }));

app.use('/api', (req, res, next) => {
  const started = performance.now();
  res.on('finish', () => {
    const duration = Math.round(performance.now() - started);
    if (duration > 500) console.warn(JSON.stringify({ route: req.route?.path || req.path, method: req.method, status: res.statusCode, durationMs: duration }));
  });
  next();
});

registerHealthRoutes(app, () => mongoose.connection.readyState === 1);

// CSRF origin check & no-store headers on API routes
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (
    req.method !== 'GET' &&
    req.get('origin') &&
    !allowedOrigins.has(req.get('origin')!) &&
    req.get('origin') !== `${req.protocol}://${req.get('host')}`
  ) {
    res.status(403).json({ error: 'Origin not allowed' });
    return;
  }
  next();
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('login', 15 * 60 * 1000),
  keyGenerator: (req) => ipKeyGenerator(clientIp(req)),
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

const gateLimiter = rateLimit({
  windowMs: 60000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('gate', 60000),
  keyGenerator: (req) => ipKeyGenerator(clientIp(req)),
  message: { error: 'Too many token checks. Try again in a minute.' },
});

// Login endpoint (bcrypt verification + JWT with 12h expiry + per-account lockout)
app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const v = z
    .object({
      mobile: phone,
      password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
      role: z.enum(['Sales', 'Ops', 'Admin'], { error: 'Choose who you are signing in as' }),
    })
    .parse(req.body);

  const found = await userByMobile(v.mobile);
  const u = found?.active ? found : null;

  if (u?.lockedUntil && Date.parse(u.lockedUntil) > Date.now()) {
    throw new HttpError(
      429,
      'Too many failed attempts for this number. Try again in 15 minutes.',
    );
  }

  const validHash = await bcrypt.compare(v.password, u?.passwordHash || DUMMY_BCRYPT_HASH);
  const roleMatches = Boolean(u && u.role === v.role);

  if (!u || !validHash || !roleMatches) {
    if (u) {
      await transact((curr) => {
        const target = curr.users.find((x) => x.id === u.id);
        if (!target) return;
        const lockExpired = Boolean(
          target.lockedUntil && Date.parse(target.lockedUntil) <= Date.now(),
        );
        const attempts = (lockExpired ? 0 : target.failedLogins || 0) + 1;
        target.failedLogins = attempts;
        target.lockedUntil =
          attempts >= ACCOUNT_LOCK_LIMIT
            ? new Date(Date.now() + ACCOUNT_LOCK_MS).toISOString()
            : undefined;
      });
    }
    throw new HttpError(400, 'Invalid mobile number, password, or selected role');
  }

  if (u.failedLogins || u.lockedUntil) {
    await transact((curr) => {
      const target = curr.users.find((x) => x.id === u.id);
      if (target) {
        target.failedLogins = 0;
        target.lockedUntil = undefined;
      }
    });
  }

  const token = signAuthToken(u);
  setAuthCookie(res, token, isCrossSiteRequest(req));
  res.set('X-Auth-Token', token);
  res.json({ ...safeUser(u), token });
});

app.post('/api/auth/logout', async (req, res) => {
  const u = await resolveSessionUser(req);
  if (u) {
    await transact((s) => {
      const target = s.users.find((x) => x.id === u.id);
      if (target) target.tokenVersion = (target.tokenVersion || 0) + 1;
    });
  }
  clearAuthCookie(res, isCrossSiteRequest(req));
  res.json(null);
});

app.get('/api/auth/me', async (req, res) => {
  const u = await resolveSessionUser(req);
  res.json(u ? safeUser(u) : null);
});

// Public Gate Check endpoint (optionally enriches response for signed-in Ops/Admin)
app.get('/api/gate/:token', gateLimiter, async (req, res) => {
  const u = await resolveSessionUser(req);
  const result = await repo.gate(String(req.params.token), u?.id);
  res.json(result);
});

// Invoice PDF download (signed link or authenticated owner/Ops/Admin)
app.get('/api/invoices/:id', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const s = await state();
  const o = s.orders.find((x) => x.id === req.params.id);
  check(o, 'Invoice not found');
  const u = await resolveSessionUser(req);
  check(
    (u && (u.role !== 'Sales' || o.by === u.id)) ||
      verifyLink(o.id, Number(req.query.expires), String(req.query.signature || '')),
    'Access restricted',
  );
  const buffer = await pdf(s, o);
  res.type('application/pdf').send(buffer);
});

// Require valid JWT for all remaining /api routes
app.use('/api', async (req, _res, next) => {
  const u = await resolveSessionUser(req);
  check(u, 'Session expired');
  (req as Request & { authUser: User }).authUser = u;
  next();
});

const getAuthUser = (req: Request) => (req as Request & { authUser: User }).authUser;

app.get('/api/state', async (req, res) => {
  const s = await repo.read(getAuthUser(req).id);
  const origin = `${req.protocol}://${req.get('host')}`;
  for (const order of s.orders) {
    if (order.invoice) order.invoice.publicUrl = invoiceLink(order.id, origin);
  }
  res.json(s);
});

app.get('/api/farmers/lookup/:mobile', async (req, res) => {
  const mobile = phone.parse(req.params.mobile);
  const f = await farmerByMobile(mobile);
  const currentUser = getAuthUser(req);
  if (f && currentUser.role === 'Sales' && f.by !== currentUser.id) {
    res.json(null);
    return;
  }
  res.json(f ? { id: f.id, name: f.name, village: f.village } : null);
});

app.post('/api/command', async (req, res) => {
  const c = z
    .object({
      action: z.string(),
      id: z.string().optional(),
      key: z.string().optional(),
      data: z.record(z.string(), z.unknown()),
    })
    .parse(req.body) as Command;

  const currentUser = getAuthUser(req);
  if (c.action.startsWith('user.') || c.action === 'settings.save') {
    check(currentUser.role === 'Admin', 'Access restricted');
  }
  if (
    [
      'order.edit',
      'order.approve',
      'order.reject',
      'order.pickup',
      'order.token.rotate',
      'order.token.revoke',
      'payment.create',
      'payment.edit',
      'payment.reverse',
      'price.set',
    ].includes(c.action)
  ) {
    check(currentUser.role !== 'Sales', 'Access restricted');
  }

  // Never allow client-supplied screenshot/photo uploads
  if ('photo' in c.data) {
    delete c.data.photo;
  }

  // Auto-generate bcrypt-hashed password as <mobile>@falgus for user.create and user.reset
  let hash: string | undefined;
  if (c.action === 'user.create') {
    const mobile = phone.parse(c.data.mobile);
    hash = await bcrypt.hash(autoPassword(mobile), BCRYPT_ROUNDS);
  } else if (c.action === 'user.reset') {
    const s = await state();
    const target = s.users.find((x) => x.id === c.id);
    check(target, 'User not found');
    hash = await bcrypt.hash(autoPassword(target.mobile), BCRYPT_ROUNDS);
  }

  const id = await transact((s) => {
    const result = apply(s, currentUser.id, c);
    if (hash) {
      const target = s.users.find((x) => x.id === result);
      if (target) target.passwordHash = hash;
    }
    return result;
  });

  res.json(id);
});

app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status =
    error instanceof HttpError
      ? error.status
      : error.message === 'Session expired'
        ? 401
        : error.message === 'Access restricted'
          ? 403
          : 400;
  res.status(status).json({
    error:
      error instanceof z.ZodError
        ? error.issues.map((x) => x.message).join('; ')
        : error.message,
  });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, '0.0.0.0', () => {
  console.info(`Falgus API listening on port ${port}`);
});
