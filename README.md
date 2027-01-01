# Falgus CRM

Falgus CRM is a React/Vite frontend and Express/Mongoose API for compost sales operations.

## Production architecture

- Frontend: Vercel
- API: Render Web Service
- Database: MongoDB Atlas
- Optional private files: S3-compatible object storage
- Optional email: SMTP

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

Optional production variables:

```env
S3_BUCKET=
S3_ENDPOINT=
S3_REGION=auto
SMTP_URL=
MAIL_FROM=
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
   - `APP_ORIGIN`: the exact Vercel URL, for example `https://falgus-crm.vercel.app`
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
   - `VITE_API_URL=https://falgus-api.onrender.com`
5. Deploy. `vercel.json` supplies the build command and SPA route fallback.

For a manual Vercel setup:

- Framework preset: Vite
- Build command: `npm run build`
- Output directory: `apps/web/dist`
- Install command: `npm install`

After the Vercel domain is known, update Render's `APP_ORIGIN` to that exact HTTPS origin and redeploy the API.

If you use a custom Vercel domain, set `APP_ORIGIN=https://crm.yourdomain.com`. To allow temporary preview domains, use a comma-separated list, for example:

```text
https://crm.example.com,https://falgus-crm-git-main-account.vercel.app
```

`APP_ORIGIN` is only an origin (scheme + host), not a path.

## Production storage and email

Render's filesystem is ephemeral. Configure S3 before relying on uploaded photos or logos in production:

- `S3_BUCKET`
- `S3_ENDPOINT`
- `S3_REGION`
- AWS credentials must be available to the Render process using environment variables or an attached credential mechanism

If `S3_BUCKET` is unset, uploads use Render's ephemeral local `storage/` directory and may be lost on redeploy or restart.

To enable SMTP:

- `SMTP_URL`
- `MAIL_FROM`

If SMTP variables are unset, email is only written to the API console log.

## Verification

Run locally before deploying:

```bash
npm run typecheck
npm test
npm run build
```

After deployment:

```text
https://falgus-api.onrender.com/api/health
```

The health endpoint should return `{"ok":true}`. Then open the Vercel URL and verify:

1. Login with the Admin account.
2. Create a farmer and order.
3. Upload a photo.
4. Issue and open an invoice.
5. Log out and refresh; the session should remain consistent.

## Build and cleanup notes

- The production frontend uses the live API only.
- Demo/IndexedDB source has been removed.
- Old test screenshots and runner results are excluded by `.gitignore`.
- `node_modules`, `dist`, `storage`, logs, coverage, Playwright reports, and `.env` are not production source files.
