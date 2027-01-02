# Falgus CRM

Falgus CRM is a React/Vite frontend and Express/Mongoose API for compost sales operations.

## Production architecture

- Frontend: Vercel
- API: Render Web Service
- Database: MongoDB Atlas

The frontend and API are separate origins. The browser therefore uses `VITE_API_URL` and the API uses credentialed CORS plus `Secure; SameSite=None` cookies in production.

## Local setup

Requirements:

- Node.js 24 is recommended for the full dependency set.
- MongoDB Atlas or a local MongoDB replica set.

Install and run:

```bash
npm install
npm run dev
npm run dev:api
```

Vite runs at `http://127.0.0.1:5173` and proxies `/api` to `http://127.0.0.1:4000`.

Initialize the live workspace and first Admin:

```bash
npm run seed
npm run create-admin
```

The local Admin password is generated from `DEFAULT_ADMIN_MOBILE`. See `autoPassword` in `packages/shared/src/index.ts` before using this in a real environment.

## Environment variables

Copy `.env.example` to `.env` for local development. The local file should contain:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/falgus?retryWrites=true&w=majority
JWT_SECRET=a-long-random-secret-at-least-32-characters
JWT_EXPIRES_IN=1d
APP_ORIGIN=http://127.0.0.1:5173
PORT=4000
NODE_ENV=development
DEFAULT_ADMIN_MOBILE=8527290989
DEFAULT_ADMIN_NAME=Anurag
```

`MONGODB_USERNAME` and `MONGODB_PASSWORD` are not used. Put credentials only inside `MONGODB_URI`.

Generate a local secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Optional API variables:

```env
FRONTEND_ORIGIN=
API_ORIGIN=
PDF_BROWSER_CHANNEL=chrome
```

Do not commit `.env`. It is ignored by Git.

## MongoDB Atlas setup

1. Create an Atlas project and an M0 or larger cluster.
2. Create a database user, allowing network access from `0.0.0.0/0` only if Render's outbound IP range is not otherwise restricted.
3. Copy the **SRV connection string**.
4. Add database name `falgus` to the URI.
5. Use the URI as one Render environment variable named `MONGODB_URI`.

The MongoDB URI must look like:

```text
mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/falgus?retryWrites=true&w=majority
```

Because an Atlas password may contain URI-special characters, URL-encode it. Rotate the database password and JWT secret if they have already been shared or committed outside the ignored `.env`.

## Deploy API to Render

1. Push the repository to GitHub.
2. In Render, choose **New > Blueprint** and select this repository.
3. Accept or review `render.yaml`.
4. Set the secret environment variables in the `falgus-api` service:
   - `MONGODB_URI`: complete Atlas SRV URI
   - `JWT_SECRET`: a newly generated random string, at least 32 characters
   - `APP_ORIGIN`: the exact Vercel URL, `https://falguscrm.vercel.app`
   - `DEFAULT_ADMIN_MOBILE`
   - `DEFAULT_ADMIN_NAME`
5. Deploy. Render will run `npm install`, `npm start`, and check `/api/health`.
6. Copy the Render URL, for example `https://falgus-api.onrender.com`.

For a manual Render setup instead of Blueprint:

- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/health`
- Instance: choose a persistent plan if in-process email/PDF work must continue without cold starts

Render exposes the service on `0.0.0.0`, so no `PORT` environment variable is normally required.

## Deploy frontend to Vercel

1. In Vercel, choose **Add New > Project**.
2. Import the same GitHub repository.
3. Leave the root directory at the repository root.
4. Set:
   - `VITE_API_URL=https://falgus-crm.onrender.com`
5. Deploy. `vercel.json` supplies the build command and SPA route fallback.

For a manual Vercel setup:

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `apps/web/dist`
- Install command: `npm install`

After the Vercel domain is known, set Render's `APP_ORIGIN` to that exact HTTPS origin and redeploy the API.

If you use a custom Vercel domain, set `APP_ORIGIN=https://crm.yourdomain.com`. To allow temporary preview domains, use a comma-separated list, for example:

```text
https://crm.example.com,https://falgus-crm-git-main-account.vercel.app
```

`APP_ORIGIN` is only an origin (scheme + host), not a path.

## Invoice PDF and document generation

Invoice PDFs and bulk Excel exports are generated on the API server (`apps/api/src/invoices.ts`):

- PDFs are generated server-side with `@react-pdf/renderer` and bundled static Nunito Sans and Noto Sans Devanagari TTF fonts (`assets/fonts/`), with no headless browser or Docker required.
- Playwright is retained strictly as a `devDependency` for automated E2E tests (`npm run test:e2e`) and is not installed or used on Render.
- Excel workbooks use `exceljs` and are generated on demand with no temporary files stored on disk.
- Photo/screenshot uploads and legacy S3/SMTP helpers (`apps/api/src/services.ts`) have been removed because they are no longer wired into the live server.

## Verification

### Health checks and UptimeRobot

The API exposes public `GET /health` and `GET /api/health` endpoints. Both also
accept `HEAD`. They return HTTP 200 with `{"ok":true}` when Mongoose is connected,
or HTTP 503 with `{"ok":false}` when it is disconnected. Responses use
`Cache-Control: no-store`; no login, bearer token, or session cookie is needed.
This checks the API process and connection state, not SMTP, storage, or a database query.

After deploying the API, add an HTTP(S) monitor in UptimeRobot for
`https://falgus-crm.onrender.com/health` (replace the host if your Render URL differs).
Use a five-minute interval and expect HTTP 200. The default HEAD request works;
GET is supported too. Monitor the Render API directly: the Vercel site serves a
static SPA fallback and is not an API health check.

[UptimeRobot supports five-minute checks](https://uptimerobot.com/free-uptime-monitoring/).
[Render's free services idle after 15 minutes without inbound traffic](https://render.com/docs/free).
Regular checks can avoid idle spin-down, but restarts, deployments, outages, and
free instance-hour limits can still cause downtime or cold starts.

### Invoice delivery and public links

- New WhatsApp share links point to the public frontend route `/i/:token`
  (no CRM account required).
- The API signs public invoice tokens using HS256 JWT (`SESSION_SECRET` /
  `JWT_SECRET`) with a single named lifetime constant of **20 days**
  (`INVOICE_LINK_TTL_DAYS` in `packages/shared/src/index.ts`).
- `GET /api/public/invoices/:token` returns only the minimal fields required to
  render the invoice (no staff records, internal activity, email recipients,
  request keys, gate tokens, or farmer mobile/address).
- `GET /api/public/invoices/:token/pdf` streams the uncached A4 PDF using the
  same token validation.
- Private `GET /api/invoices/:id` remains session-authenticated (and enforces
  Sales ownership and Ops visibility).
- **Legacy link compatibility:** Previously shared query-signed 30-day links
  (`GET /api/invoices/:id?expires=...&signature=...`) continue to work until
  their original expiry timestamp.
- **Origin configuration:** Set optional `FRONTEND_ORIGIN` (defaults to the
  request origin if allowed, or the first origin in `APP_ORIGIN`, or
  `https://falguscrm.vercel.app` in production) and optional `API_ORIGIN` if the
  public API host cannot be inferred behind a proxy.
- Authenticated PDF downloads continue using the configured `VITE_API_URL` and
  bearer/cookie credentials. All public and private invoice responses set
  `Cache-Control: no-store`.

### Admin Sales Invoices and bulk exports

- Admins can switch between **Orders** (`/home`) and **Sales Invoices**
  (`/home/invoices`) inside the Home dashboard.
- Date ranges use `Asia/Kolkata` (IST) boundaries; Financial Year runs
  **1 April – 31 March** (default).
- `POST /api/invoices/export` is Admin-only (HTTP 403 for Sales/Ops) and accepts
  `{ ids: string[], format: 'pdf' | 'xlsx' }`.
  - Deduplicates IDs while preserving order and re-reads all records/amounts on
    the server.
  - Maximum **200** unique invoices per request (returns HTTP 400 with a clear
    message rather than silently truncating).
  - PDF combines the existing invoice HTML blocks with page breaks in one file.
  - Excel uses `exceljs` with worksheet `Sales Invoices`, numeric rupee values
    formatted as `#,##0.00`, bold frozen header row, and totals for KG, Amount,
    Received, and Balance.

### Migrating legacy `Cancelled` orders to `Rejected`

Active workflows now use `Rejected` exclusively (`Cancelled` has been removed
from the active status union and UI). During rollout, unmigrated `Cancelled`
records remain safe across balance checks, gate checks, reports, and Admin
`Archived` filters via `isRejectedStatus`.

To migrate persisted records (never run blindly against production):

1. **Back up** your MongoDB database first (e.g., `mongodump` or Atlas snapshot).
2. **Dry run** (default; reports counts and sample records without writing):

   ```bash
   MONGODB_URI="..." npm run migrate:cancelled -- --dry-run
   ```

3. **Apply** after reviewing the dry-run report:

   ```bash
   MONGODB_URI="..." npm run migrate:cancelled -- --apply
   ```

   The script is **idempotent**: it maps `status: 'Cancelled'` to `'Rejected'`,
   preserves `reason`, `cancelledBy` → `rejectedBy`, issued invoices, and
   payment history/totals, and recovers `rejectedAt` **only** when a matching
   `order.cancel` activity record exists (it never invents timestamps).
4. Re-running with `--dry-run` should report `cancelledFound: 0`.

### Automated checks

Run locally before deploying:

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Production builds require `VITE_API_URL`. Set it in the build environment; for
example, in PowerShell: `$env:VITE_API_URL='https://falgus-crm.onrender.com'`.
Browser tests start their own Vite instance on port 5174 and intercept API calls
with isolated fixtures. Live HTTP tests use a temporary MongoDB replica set and
exercise actual PDF rendering. Neither suite needs the production database.

After deployment:

```text
https://falgus-api.onrender.com/api/health
```

The health endpoint should return `{"ok":true}`. Then open the Vercel URL and verify:

1. Login with the Admin account.
2. Create a farmer and order.
3. Approve, record payment, and mark picked up.
4. Open the invoice, download PDF, and test the public `/i/:token` link in a private window.
5. Check **Orders | Sales Invoices** (`/home/invoices`) and export PDF/Excel.
6. Log out and refresh; the session should remain consistent.

## Build and cleanup notes

- The production frontend uses the live API only.
- Demo/IndexedDB source and unused packages (`dexie`, `sonner`, `react-i18next`, `argon2`, `express-session`, `connect-mongo`, `@aws-sdk/client-s3`, `nodemailer`) have been removed.
- Orphaned `apps/api/src/services.ts`, duplicate `docs/design/Falgus CRM – Design and Build Specification.md`, and stale `docs/audit-fixes.md` have been removed.
- Old test screenshots and runner results are excluded by `.gitignore`.
- `node_modules`, `dist`, `storage`, logs, coverage, Playwright reports, and `.env` are not production source files.
