import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import {
  actor,
  autoPassword,
  check,
  apply,
  phone,
  type Command,
  type User,
} from '../../../packages/shared/src/index.js';
import { initialize, state, transact, LiveRepository } from './store.js';
import { pdf, verifyLink } from './invoices.js';

const BCRYPT_ROUNDS = 12;
const TOKEN_COOKIE = 'falgus_token';
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '1d') as jwt.SignOptions['expiresIn'];
const COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 1 day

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
    out[key] = decodeURIComponent(val);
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

function setAuthCookie(res: Response, token: string) {
  res.cookie(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

function clearAuthCookie(res: Response) {
  res.clearCookie(TOKEN_COOKIE, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

function safeUser(u: User): Omit<User, 'passwordHash' | 'tokenVersion'> {
  const { passwordHash: _, tokenVersion: __, ...safe } = u;
  return safe;
}

async function resolveSessionUser(req: Request): Promise<User | null> {
  const token = getTokenFromRequest(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }) as TokenPayload;
    if (!decoded?.sub) return null;
    const s = await state();
    const u = s.users.find((x) => x.id === decoded.sub && x.active);
    if (!u) return null;
    if ((u.tokenVersion || 0) !== (decoded.tv || 0)) return null;
    return u;
  } catch {
    return null;
  }
}

async function ensureDefaultAdmin() {
  const adminMobile = phone.parse(process.env.DEFAULT_ADMIN_MOBILE || '8527290989');
  const adminName = (process.env.DEFAULT_ADMIN_NAME || 'Anurag').trim();
  const s = await state();
  const existing = s.users.find((u) => u.mobile === adminMobile);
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

await mongoose.connect(uri);
await initialize();
await ensureDefaultAdmin();

const repo = new LiveRepository();
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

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
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
    ok: mongoose.connection.readyState === 1,
  });
});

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

// Login endpoint (bcrypt verification + JWT with 1d expiry)
app.post(
  '/api/auth/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
  }),
  async (req, res) => {
    const v = z
      .object({
        mobile: phone,
        password: z.string().min(1, 'Password is required'),
        role: z.enum(['Sales', 'Ops', 'Admin']),
      })
      .parse(req.body);

    const s = await state();
    const u = s.users.find((x) => x.mobile === v.mobile && x.active);
    const validHash = Boolean(u?.passwordHash && (await bcrypt.compare(v.password, u.passwordHash)));
    const roleMatches = Boolean(u && u.role === v.role);
    check(u && validHash && roleMatches, 'Invalid mobile number, password, or selected role');

    const token = signAuthToken(u);
    setAuthCookie(res, token);
    res.set('X-Auth-Token', token);
    res.json({ ...safeUser(u), token });
  },
);

app.post('/api/auth/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json(null);
});

app.get('/api/auth/me', async (req, res) => {
  const u = await resolveSessionUser(req);
  res.json(u ? safeUser(u) : null);
});

// Public Gate Check endpoint (optionally enriches response for signed-in Ops/Admin)
app.get(
  '/api/gate/:token',
  rateLimit({
    windowMs: 60000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many token checks. Try again in a minute.' },
  }),
  async (req, res) => {
    const u = await resolveSessionUser(req);
    const result = await repo.gate(String(req.params.token), u?.id);
    res.json(result);
  },
);

// Invoice PDF download (signed link or authenticated owner/Ops/Admin)
app.get('/api/invoices/:id', async (req, res) => {
  const s = await state();
  const o = s.orders.find((x) => x.id === req.params.id);
  check(o, 'Invoice not found');
  const u = await resolveSessionUser(req);
  check(
    (u && (u.role !== 'Sales' || o.by === u.id)) ||
      verifyLink(o.id, Number(req.query.expires), String(req.query.signature || '')),
    'Access restricted',
  );
  res.type('application/pdf').send(await pdf(s, o));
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
  res.json(await repo.read(getAuthUser(req).id));
});

app.get('/api/farmers/lookup/:mobile', async (req, res) => {
  const s = await repo.read(getAuthUser(req).id);
  const mobile = phone.parse(req.params.mobile);
  const f = s.farmers.find((x) => x.mobile === mobile);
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
    error.message === 'Session expired'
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
