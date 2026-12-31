# Falgus CRM

Compost sales operations CRM for **Falgu’s / Swadesh Agro Solution Private Limited**.

Supports three roles (**Sales**, **Ops**, **Admin**) plus a public **Gate check** token verifier, in both **Demo mode** (client-side IndexedDB with realistic fictional data) and **Live mode** (Express API + MongoDB replica set transactions + private media + signed PDF invoices).

> **Note:** PWA / service-worker installation has been removed in favor of a native-feeling responsive mobile layout. Offline reload after closing the browser tab is not supported; demo data still persists locally in IndexedDB while the app is loaded.

## Quick start (Demo mode)

Requires **Node.js 22+** (note: `@zxing/browser` prints an engine warning expecting Node 24+).

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Demo mode provides one-tap **Sales**, **Ops**, and **Admin** entry, a visible **DEMO** badge, realistic fictional Indian grower records, simulated email alerts, and a **Reset demo data** action in Profile.

### Build Demo static site

```bash
npm run build:demo
```

Outputs `apps/web/dist/`. Deploy to **Netlify**, **Vercel**, or **Cloudflare Pages** with an SPA fallback rewrite so direct routes (`/home`, `/gate`, `/order/:id`, etc.) serve `index.html`:

- **Netlify** (`_redirects`): `/* /index.html 200`
- **Vercel** (`vercel.json`): rewrite `/(.*)` → `/index.html`
- **Cloudflare Pages**: SPA fallback is automatic when no `404.html` overrides it

## Switching to Live mode

### 1. Environment variables

Copy `.env.example` to `.env` and fill in secure values:

- `VITE_DATA_MODE=live`
- `MONGODB_URI=mongodb://127.0.0.1:27017/falgus?replicaSet=rs0`
- `SESSION_SECRET=<32+ random characters>`
- `APP_ORIGIN=https://your-domain.example`
- Optional file storage: `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION` (defaults to private local `storage/` disk directory)
- Optional SMTP: `SMTP_URL`, `MAIL_FROM` (defaults to development console log)
- Optional PDF browser: `PDF_BROWSER_CHANNEL` (defaults to `chrome`)

### 2. Local MongoDB replica set

```bash
docker compose up -d
```

Initialize the workspace settings (does not insert demo records):

```bash
npm run seed
```

Create or reset the first Admin login offline:

```bash
npm run create-admin
```

### 3. Run API & live frontend

```bash
npm run dev:api
npm run build:live
```

The live build strictly excludes `apps/web/src/demo.ts`, `DemoApi`, fictional seed data, and one-tap role logins.

## Verification commands

```bash
npm run typecheck      # Root + web TypeScript checks
npm test               # Unit, domain, acceptance, and IndexedDB tests
node tests/run-live.mjs # Shared demo/live contract tests on isolated MongoDB 8 replica set
npm run test:e2e       # Playwright E2E and layout checks (360px, 1024px, 1440px, Dark mode)
npm run build:demo     # Static demo build
npm run build:live     # Isolated live build
```

## Key design & architecture decisions

- **Shared domain (`packages/shared/src/index.ts`)**: Zod schemas, integer-paise money arithmetic, GST snapshot, role/ownership guards, idempotent order/payment commands, gate projection, and audit redaction.
- **API adapters (`apps/web/src/api.ts`)**: build-time selection between `demo.ts` (Dexie IndexedDB) and `live.ts` (cookie-session `/api`).
- **UI shell & tokens (`apps/web/src/index.css`)**: DashStack Light Style 1 default + blue-tinted Dark Slate theme, Nunito Sans + Noto Sans Devanagari, Lucide icons, zero gradients, single card style, mobile bottom navigation (`<1024px`), compact icon rail (`1024px–1279px`), expanded sidebar (`≥1280px`).
- **Security**:
  - Argon2 password hashes, HttpOnly `sameSite=strict` Mongo-backed sessions, login & gate rate limiting.
  - Photo upload authorization executes **before** writing to storage, with orphan cleanup on failed transactions.
  - Raw photo blobs / password fields are redacted from activity logs.
  - Sales users never see other Sales users’ farmers/orders and cannot execute payment, approval, pickup, or price commands.
  - Public gate output omits amounts and contact numbers.

## Known limitations

- **Email queue** uses an in-process interval poller (`server.ts`), not a persistent job scheduler like Agenda.
- **Physical device verification** (iOS/Android camera scanning, virtual keyboard viewport resizing) and production SMTP/S3/Docker Compose runs are still recommended before production go-live.
- **Node runtime warning**: `@zxing/browser` declares Node `>=24`; tested locally on Node 22.18.0.
