# Falgus CRM — implementation and next-session handoff

## Eight-change implementation pass — 2 January 2027

All eight requested changes are implemented on top of the verified repair pass
below, preserving the existing layout, colors, typography, cards, spacing,
responsive behavior, invoice design, and health endpoints.

| Change | Status | Key files |
| --- | --- | --- |
| 1. Public, signed, 20-day expiring invoice links (`/i/:token`) | Complete | `packages/shared/src/index.ts`, `apps/api/src/invoices.ts`, `apps/api/src/server.ts`, `apps/web/src/components/InvoiceDocument.tsx`, `apps/web/src/pages/PublicInvoicePage.tsx`, `apps/web/src/live.ts`, `apps/web/src/App.tsx` |
| 2. Admin-only price settings | Complete | `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/components/Shell.tsx`, `apps/web/src/App.tsx` |
| 3. Archive closed orders for Ops (`Requested`/`Approved` only) | Complete | `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/App.tsx`, `apps/web/src/pages/OrderDetail.tsx` |
| 4. Admin Sales Invoices module (`/home/invoices`) + bulk PDF/Excel export | Complete | `packages/shared/src/index.ts`, `apps/api/src/invoices.ts`, `apps/api/src/server.ts`, `apps/web/src/pages/SalesInvoices.tsx`, `apps/web/src/App.tsx`, `apps/web/src/i18n.ts` |
| 5. Remove Farmers and Payments pages from Ops | Complete | `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/components/Shell.tsx`, `apps/web/src/App.tsx` |
| 6. Remove Revoke / Replace Gate Pass controls and commands | Complete | `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/pages/OrderDetail.tsx`, `apps/web/src/i18n.ts` |
| 7. Merge Cancelled into Rejected + idempotent migration | Complete | `packages/shared/src/index.ts`, `apps/api/src/migrations/cancelled-to-rejected.ts`, `apps/api/src/invoices.ts`, `apps/web/src/pages/OrderDetail.tsx`, `apps/web/src/Reports.tsx`, `apps/web/src/components/ui.tsx`, `apps/web/src/utils/activity.ts`, `package.json` |
| 8. Close picked-up orders operationally + Admin `Open Record` | Complete | `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/pages/OrderDetail.tsx`, `apps/web/src/utils/activity.ts`, `apps/web/src/i18n.ts` |

- **Backwards compatibility:** Legacy query-signed 30-day links (`GET /api/invoices/:id?expires=...&signature=...`) continue to verify and serve PDFs until expiry. Pre-migration `Cancelled` records are handled via `isRejectedStatus()` so they keep zero collectible due, show `Do not load — rejected` at the gate, stay in Admin `Archived` filters, and retain receipts/payment history during rollout.
- **Verification results (2 January 2027):**
  - `npm run typecheck`: passed (root `tsconfig.json` and `apps/web` `tsc -b`).
  - `npm run lint -w apps/web`: **0 errors** (fixed 8 React/Hooks warnings; 6 Fast Refresh helper-export warnings remain).
  - `npm test`: **100 passed** across 4 files (`tests/live-client.test.ts` 7, `tests/audit-regressions.test.ts` 56, `tests/health.test.ts` 4, `tests/audit-api.test.ts` 33 against a temporary MongoDB 8.0.17 replica set with real Playwright PDF rendering, real `exceljs` workbook inspection, and real migration dry-run/apply/re-run verification).
  - Production build with `VITE_API_URL=https://falgus-crm.onrender.com`: succeeded in 708ms (existing large-bundle warning remains).
  - `npm run test:e2e`: **17 passed** (31.4s) using isolated intercepted fixtures on port 5174; does not connect to production.
  - `git diff --check`: passed (no whitespace errors).
- **Cleanup completed (2 January 2027):**
  - Removed orphaned `apps/api/src/services.ts`, byte-for-byte duplicate `docs/design/Falgus CRM – Design and Build Specification.md` (updated image link in `docs/SPEC.md`), stale `docs/audit-fixes.md`, empty `apps/web/src/assets/`, and leftover `test-results/`.
  - Uninstalled 56 unused packages (`argon2`, `connect-mongo`, `express-session`, `@types/express-session`, `@aws-sdk/client-s3`, `nodemailer`, `@types/nodemailer` from root; `dexie`, `react-i18next`, `sonner` from `apps/web`).
  - Updated `.env.example`, `docs/SPEC.md`, `README.md`, and `PLAN.md`.
- **Not run / out of scope:** No deployment, git push, or production database migration was performed. Physical Android/iPhone camera QA remains external.

## Verified repair pass — 2 January 2027

This section records the current repair pass; older completion and failure notes
below are historical. The current app uses the live API only. The user's request
was bug fixes and a health endpoint while preserving the existing design.

- Added public GET/HEAD `/health`, keeping `/api/health` compatible. Both return
  uncached 200/503 responses based on Mongoose connection state, without sessions.
- Fixed PDF downloads to use the configured API origin and bearer authentication,
  with a visible download error and busy state using existing components.
- Fixed WhatsApp invoice sharing to use the existing signed PDF route on the API
  origin. The PDF template and 30-day link lifetime are unchanged.
- Fixed malformed-cookie handling, malformed gate scans, lockout cleanup on
  password reset, failed-logout UI cleanup, invalid JSON success handling, and
  unnecessary replay of requests after HTTP 401.
- Replaced obsolete demo assumptions in browser tests with isolated API fixtures;
  tests use port 5174 and cannot mutate the production database.
- Verified: `npm run typecheck`; `npm test` (83 passed across 4 files, including
  isolated MongoDB HTTP tests and actual PDF rendering); `npm run test:e2e`
  (13 passed); production build with `VITE_API_URL` supplied in the environment.
- No CSS, design tokens, or invoice markup changed. Inspected the mobile invoice
  screenshot. The existing large-bundle build warning remains.
- UptimeRobot setup and optional `API_ORIGIN` are documented in README.md.
  No deployment, production data migration, or monitor creation was performed.

---

Updated 31 December 2026. This is the continuation record, not a claim of completion.
The user's latest request is to document progress; do not restart or overwrite existing work.
The detailed handoff supersedes the original request that the initial PLAN stay under 80 lines.

## 1. Current state — READ FIRST

- **Build & syntax blocker resolved:** The earlier `apps/web/src/Team.tsx` TypeScript/JSX error (`TS1005`) is fixed and formatted (`987e8ce`).
- **Commits on `master`:**
  - `964caec` — `Remove PWA, implement Light Style 1 and mobile app-like UI, harden API, add README`
  - `987e8ce` — `Fix Team.tsx syntax and verify baseline build and tests`
  - `1d73c9c` — `Build CRM foundation, transactional demo flows and responsive screens`
- **Implemented & verified in Demo/Repo:**
  - PWA removed (`vite-plugin-pwa`, manifest, generated SW, install-app copy), with scoped legacy SW/cache cleanup on startup in `apps/web/src/main.tsx`.
  - Unified DashStack Light Style 1 (default) + Dark Slate theme (`#1B2431` / `#273142` / `#323D4E`), Nunito Sans + Noto Sans Devanagari, Lucide icons, zero gradients (flat pulse skeletons), single card style, `240px` sidebar (`≥1280px`), `84px` compact rail (`1024px–1279px`), `70px` top bar, and mobile bottom navigation (`<1024px`).
  - `App.tsx` split into `components/Shell.tsx`, `components/DataTable.tsx`, `components/ui.tsx`, `pages/AuthPages.tsx`, `pages/OrderDetail.tsx`, `pages/FarmerPages.tsx`, `pages/AdminPages.tsx`, `utils/format.ts`, and `hooks/useUnsavedGuard.ts`.
  - Realistic fictional Indian grower seed records in `apps/web/src/demo.ts` (safe `000000xxxx` phone numbers, `DEMO` badge kept) and expanded Hindi dictionary in `apps/web/src/i18n.ts`.
  - Live API photo upload authorization now runs before storage write with orphan cleanup on transaction failure (`apps/api/src/server.ts`, `services.ts`); activity logs redact passwords, photos, and data-URI logos (`packages/shared/src/index.ts`).
  - Root `README.md` created with demo/live setup, hosting rewrites, and verification commands.
  - **Follow-up mobile layout pass (uncommitted):**
    - Confirmed bottom nav overlap only occurred in Playwright `fullPage: true` captures; in real `360×800` viewport scrolling, last row and pagination sit clear above the bottom menu (`main` bottom padding `92px`).
    - Search placeholder shortened to `"Search orders"` / `"ऑर्डर खोजें"` with full `aria-label` (`"Search by farmer, order number, token, or vehicle"`) and `flex: 1; min-width: 0`.
    - Fixed `320px` top-bar logo/badge overlap (wordmark hidden below `360px`), contained long status chips inside `.mobile-list .list-row-main`, fluid `.kpi-value` (`clamp(16px, 4.8vw, 22px)`), and `overflow-wrap: break-word` on `.list-row-title`.
- **Last verified checks (run prior to `tests/` deletion below):**
  - `npm run typecheck`: passed.
  - `npm test`: `4` files passed (`13 passed | 1 skipped`).
  - `node tests/run-live.mjs`: `2 passed` (shared `demo` & isolated MongoDB 8 replica set `live` contracts).
  - `npm run build:demo` & `npm run build:live`: both succeeded; live `dist/` verified isolated (zero `DemoApi`/seed references, zero PWA files).
  - `npx playwright test tests/e2e/layout.spec.ts`: `10 passed` (`320px`, `360px`, `390px` in EN & HI with long names and large amounts, `1024px`, `1440px`, Dark mode, `0` service workers).
  - `npm run test:e2e`: `5 passed` prior to the expanded `layout.spec.ts`.
- **Current working tree & uncommitted state:**
  - Modified: `PLAN.md`, `apps/api/src/server.ts`, `apps/api/src/services.ts`, `apps/web/src/App.tsx`, `apps/web/src/components/Shell.tsx`, `apps/web/src/i18n.ts`, `apps/web/src/index.css`, `packages/shared/src/index.ts`.
  - Deleted (uncommitted): `tests/acceptance.test.ts`, `tests/contracts.test.ts`, `tests/demo.test.ts`, `tests/rules.test.ts`, `tests/run-live.mjs`, `tests/e2e/flow.spec.ts`, `tests/e2e/layout.spec.ts`, `tests/dashboard-360.png`, `tests/dashboard-1024.png`, `tests/dashboard-1440.png`, `tests/dashboard-1440-dark.png`, `tests/phone-invoice.png`. Review whether these deletions were intentional before committing or re-running tests.
  - Vite dev server was reported running at `http://127.0.0.1:5173/` (PID `18004` during the user's `npm run dev` run).
- **Still pending / unverified:** Live HTTP cookie/session, SMTP, S3, Docker Compose, bilingual PDF generation, physical Android/iPhone camera & virtual keyboard QA, and committing the latest working-tree changes. No migration or deployment has been performed or is authorized.

## 2. Latest user direction: mobile app-like experience, WITHOUT PWA

The user explicitly rejected the current PWA approach and the condensed-desktop feel on small screens.
Build a proper app-like small-screen experience, while retaining a usable desktop web interface.

- Remove PWA installation/service-worker setup, manifest installation flow, and install-app copy.
- Remove `VitePWA` registration/configuration and unused PWA dependency when safe.
- Account for service workers from earlier previews: unregister old Falgus workers and remove only this app's obsolete caches during transition, not unrelated origin data.
- Do not present PWA installation as a substitute for mobile UX.
- This request does NOT yet authorize a separate React Native/Expo rewrite, APK, or iOS project. Preserve the TypeScript React/MERN work and deliver mobile app-like behavior first.
- Keep demo mode, IndexedDB persistence, one-tap role entry, reset, and static-site builds. Without service-worker caching, offline reload after closing the page cannot be promised; document the changed offline behavior accurately.
- Real mobile navigation: persistent bottom menu, clear selected state, safe-area support, and short labels. Role-specific primary destinations must be reachable without a desktop sidebar.
- Sales: Home, Farmers, Profile, with an easy-to-reach New Order action. Ops/Admin: appropriate Home, Gate/Payments, Farmers, and More destinations; verify all secondary screens remain reachable.
- Forms should open from clear action buttons into focused screens or bottom sheets. Do not leave every task as an expanded desktop-like form on one long page.
- Use step-based order entry, button/segmented choices, numeric keypads, clear back behavior, and confirmation sheets.
- Pin the main action where the thumb can reach it; keep it above the keyboard, bottom navigation, and device safe area.
- Use native-feeling transitions with reduced-motion support, sheets with proper focus management, and consistent loading/empty/error/success states.
- Validate every screen at 360px, not just dashboard and invoice. Test long names, Hindi, keyboard-open layouts, scrolling, camera permissions, and touch targets.
- Maintain the desktop sidebar/content layout from 1280px, but design mobile flows independently rather than shrinking desktop screens.

### Mandatory design rules for EVERY screen (latest user instruction)

1. Left-align text with one consistent reading edge.
2. Use one icon set with consistent size and stroke. Continue Lucide consistently.
3. Use realistic names, photos, and data. No placeholders or lorem ipsum.
4. Design in black and white first. Add one accent color last.
5. Keep titles short enough for one line.
6. Keep navigation and button labels to one or two words.
7. Use equal, repeatable spacing between sections.
8. Use fewer divider lines. Group with whitespace first.
9. Long names must wrap cleanly and never overlap buttons.
10. No gradients, especially behind text. The current gradient skeleton must be replaced too.
11. Use one card style everywhere.
12. Crop all photos in a list to the same shape and radius.
13. Make the status bar match the screen background, including theme/browser chrome where supported.
14. Keep primary buttons visible above the keyboard.
15. Group settings into labeled sections.
16. Use human dates like Just now, Yesterday, and Last week; preserve exact date/time access where needed for audit or invoices.
17. Add a pressed or selected state to every button.
18. Use a real app icon, not a letter in a gradient square. Use the supplied Falgu’s logo/brand.

Data interpretation: replace `Sample Farmer 1`, `Test village`, etc. in visible demo screens with believable fictional Indian names, villages, order histories, and quantities. Keep the DEMO badge and safe fictional/non-contactable phone data; do not introduce actual people's personal information. Test fixtures may remain obviously artificial. Do not fabricate customer portraits as actual customer photos; use appropriate consented/provided assets, or omit photos when unavailable.

## 3. Sources and fixed business decisions

Source priority: latest user instructions > original build prompt > `docs/PRD.md` > `docs/SPEC.md` > visual-only DESIGN.md.

- `docs/PRD.md`: copied from supplied Product Requirements Document; already read fully.
- `docs/SPEC.md`: copied from supplied Design and Build Specification; already read fully.
- Original extracted spec and wireframe are retained in `docs/design/`.
- `docs/DESIGN.md` was not supplied/found. Earlier implementation used SPEC visual tokens. Apply the newer 18 rules above when they conflict.
- Logo: `assets/brand/falgus-logo.png`; web copy: `apps/web/public/logo.png`.
- Default price: 1200 integer paise/kg. Orders retain their placement rate.
- GST defaults to 0 and is added on top; snapshot it on the order.
- Loaded weight is recorded but does not change the bill.
- Sales cannot record, edit or reverse payments. Ops/Admin can.
- Public gate output: farmer name, kg, date, vehicle, verdict; no amounts or public contact details. Calls only for signed-in Ops/Admin. Rate limit lookups.
- Reversals retain originals, revise issued invoices and queue email again.
- Paid orders may be cancelled with a mandatory reason. No refund tracking.
- Edits may lower total below receipts; clamp due to zero, do not generate refunds.
- Payments and order creation need idempotency. Payment/balance updates are transactional.
- Enforce every permission/ownership rule in shared domain and on the live server.
- No optimistic updates for money, approval, rejection, pickup or price.
- Build all untagged and [New] PRD requirements; [Proposed] only where explicitly accepted or necessary for spec layouts/security/speed.
- Demo first; one typed Api interface with demo and live implementations; shared validation/rules.
- Live production bundles must not contain demo data or demo logins.

## 4. Files and implementation map

- `packages/shared/src/index.ts`: TypeScript domain types, Zod validation, money helpers, permissions, filtering, gate projection, command reducer (`apply`).
- `apps/web/src/api.ts`: build-time adapter selection via `VITE_DATA_MODE`.
- `apps/web/src/demo.ts`: Dexie transactional state, fictional seeds, role login, sessionStorage, simulated email, reset, lookup, gate throttling.
- `apps/web/src/live.ts`: fetch implementation of typed Api using `/api` and session cookies.
- `apps/web/src/App.tsx`: routing by pathname, shell, generic form/card helpers, many screens and actions. Large/condensed; refactor carefully while redesigning.
- `apps/web/src/NewOrder.tsx`: two-step farmer/details flow, inline registration, restricted mobile lookup, draft persistence, quantity chips and estimate.
- `apps/web/src/PaymentLog.tsx`: search, dates, payment-due tab and order/payment links.
- `apps/web/src/Reports.tsx`: period filters, totals, per-user order/receipt summaries and CSV exports.
- `apps/web/src/Team.tsx`: team controls, creation, password resets and share credentials; CURRENT SYNTAX ERROR.
- `apps/web/src/i18n.ts`: i18next Hindi dictionary; many strings remain untranslated.
- `apps/web/src/index.css`: phone/desktop shell, responsive cards, themes, safe areas; needs redesign under latest rules.
- `apps/web/vite.config.ts`: demo/live constants, root envDir, API proxy, current PWA plugin (REMOVE).
- `apps/api/src/store.ts`: latest revision uses separate Mongo collections, unique indexes and session transactions; settings revision serializes writes.
- `apps/api/src/server.ts`: Express session login, rate limits, role checking, state/commands, gate, lookup, private media, invoice endpoints, email poller.
- `apps/api/src/services.ts`: local disk/S3 interfaces; console/SMTP email interfaces.
- `apps/api/src/invoices.ts`: signed 30-day URLs, HTML-to-PDF with Playwright and Hindi font, logo/business snapshot.
- `apps/api/src/admin.ts`: offline create/reset Admin script.
- `apps/api/src/seed.ts`: initializes live workspace/settings without importing demo records.
- `compose.yaml`: local Mongo 8 replica set definition.
- `.env.example`: live config template, storage/email options.
- `tests/rules.test.ts`, `acceptance.test.ts`, `demo.test.ts`, `contracts.test.ts`: unit/domain, IndexedDB and common adapter checks.
- `tests/run-live.mjs`: temporary isolated Mongo replica set runner that executes shared contracts for demo AND live.
- `tests/e2e/flow.spec.ts`, `layout.spec.ts`: phone workflow and phone/desktop layout navigation.
- `tests/dashboard-360.png`, `dashboard-1440.png`, `phone-invoice.png`: earlier screenshots; reference only, not proof that the latest UI is correct.
- Root README is still missing. `apps/web/README.md` is scaffold documentation, not the required delivery README.

## 5. Implemented so far — do not rebuild from scratch

### Foundation and business engine

- [x] Official Vite React/TypeScript scaffold and npm workspace structure.
- [x] Shared records, roles, five statuses, settings, integer-paise calculations and GST.
- [x] Permission checks for actions; Sales ownership checks; restricted cross-owner farmer lookup.
- [x] Core approval/rejection/cancellation/pickup guards and unique 10-character token generation.
- [x] Order/payment idempotency, overpayment rejection, UPI proof requirement, credit reason, reversals.
- [x] Immutable invoice business snapshot and revision/email event creation.
- [x] Default branding and supplied logo integrated.

### Demo core and money

- [x] Dexie database with transactional command execution and local persistence.
- [x] One-tap Sales/Ops/Admin sessions, DEMO badge, reset flow.
- [x] Seed farmers and orders across all five statuses, a payment and outstanding credit.
- [x] Farmer registration, duplicate check, directory, detail, editing, contact links.
- [x] Two-step order creation, inline farmer registration, saved details draft and estimate.
- [x] Review/edit/approve/reject, QR ticket, token lookup and scanner integration code.
- [x] Payment capture, edit/reversal controls and ledger; due labels/filter.
- [x] Pickup with loaded kg and optional vehicle photo input; credit release reason.
- [x] Printable demo invoice with watermark and simulated-email indication.
- [x] Payment photos/compression and optional vehicle photos implemented in code.

### Administration and presentation (functional draft, not finished design)

- [x] Price update/history and business settings form with logo upload/reset code.
- [x] Team screen implementation, including active toggles and last-admin guard; recent reset/share additions currently break compilation.
- [x] Period-based reports, per-user counts/receipts, rejection reasons and CSV exports with BOM/formula escaping.
- [x] Basic activity listing and before/after details.
- [x] Responsive sidebar/bottom navigation, More menu, dark theme and many Hindi labels.
- [x] Offline banner, session-expiry handling, skeletons, retry UI, saved input on form errors.
- [x] Generic beforeunload unsaved-form warning; SPA navigation warning still incomplete.

### Live implementation (verification limits below)

- [x] Express API, Argon2, Mongo-backed HttpOnly sessions, role checks and login/gate limiting.
- [x] Mongo transaction repository with distinct collections and unique mobile/idempotency/token indexes.
- [x] Shared domain reducer used by both live and demo.
- [x] Session invalidation code for user disable/reset and offline Admin tooling.
- [x] Private local/S3 photo storage integration and authorized media-serving route.
- [x] Console/SMTP adapters, queued email status and interval retry implementation.
- [x] Signed invoice links and bilingual Playwright PDF generation code.
- [x] Compose and environment templates.

## 6. Screen-by-screen remaining work

All screen names below have code, but existence is not completion.

| PRD screen | Current state | Remaining work |
| --- | --- | --- |
| SCR-01 Start | Role entry and logo | Short left-aligned copy, realistic demo branding, proper mobile entry choices |
| SCR-02 Login | Live form / demo role buttons | Show-password control, friendly lockout/countdown/errors, keyboard-safe action; verify direct Admin path |
| SCR-03 Gate | Token result, camera integration, rate limits | Proper mobile scan screen, fresh live/offline states, camera cleanup/permission handling, physical-device verification |
| SCR-04 Home | Counts, search, filters, list | Role-specific mobile hierarchy, short title, realistic data, selected tabs, mobile button-led actions |
| SCR-05 New order | Two steps, inline farmer, draft, estimate | Full mobile sheets/keyboard/back behavior, meaningful vehicle-needs entry, duplicate retry cases, complete Hindi |
| SCR-06 Order detail | Ticket, sections, payments, vehicle, cancel | App-like action area, fewer open forms/dividers, safe photo viewer, reason/actor display, long text wrapping |
| SCR-07 Review | Edit values, approve/reject | Side-by-side original/approved comparison, highlighted changes, short actions and confirmation sheets |
| SCR-08 Payment | Amount/mode/proof/reference/note | Large numeric entry, segmented mode buttons, Full Due chip, safe confirmation/busy UX and keyboard position |
| SCR-09 Payment log | Search/date/due tab | Group dates, polished filter sheet, payment-stage filters, empty states, complete Hindi |
| SCR-10 Price | Update/history | Old/new confirmation sheet, short labels, no optimism, human dates |
| SCR-11 Farmers | Searchable list | Proper mobile rows/actions, realistic fictional data, consistent optional image crops, empty states |
| SCR-12 Farmer detail | Contact/edit/order history | Totals for kg/paid/due; mobile edit sheet and ownership verification |
| SCR-13 Add farmer | Form + duplicate handling | Action-led form, SPA unsaved warning, keyboard-safe save and validation |
| SCR-14 Profile | Theme/language/logout/reset | Remove Install/PWA copy; simplify mobile account/settings sections |
| SCR-15 Team | Create/toggle/reset/share code | FIX SYNTAX FIRST, then validate password/share/session behavior and mobile sheets |
| SCR-16 Reports | Dates, totals, exports | Full Sales/Ops attribution, accessible charts if retained, export progress and compact mobile layouts |
| SCR-17 Settings | Flat field form + logo | Labeled grouped sections, readable labels/units, save action, robust snapshot/unsaved-state checks |
| SCR-18 Activity | Basic log/details | Search and filters, grouped human dates, efficient loading and permission verification |

## 7. Cross-cutting pending checklist

- [ ] Fix Team.tsx, format the compressed source and restore a clean typecheck/build.
- [ ] Apply the mobile redesign and all 18 new design rules across every screen.
- [ ] Remove PWA setup and update packaging/README/offline claims accordingly.
- [ ] Replace visible placeholder demo records with believable fictional data; preserve safe phone numbers.
- [ ] Complete Hindi labels, messages, errors and date formatting; avoid mechanical translation edits that modify TypeScript syntax.
- [ ] Add human relative dates and IST formatting consistently; keep audit precision available.
- [ ] Complete action sheets/dialogs, focus trapping, Escape/back handling and keyboard-safe footers.
- [ ] Add SPA unsaved-navigation confirmation; beforeunload alone is insufficient.
- [ ] Correct photo handling: same list crop/radius, full-screen authorized viewer, separate payment/pickup/logo state, upload retry, optional pickup photo must not block release.
- [ ] Verify private media expiry/access rules and avoid expired media references or photo leakage through audit output.
- [ ] Verify user-reset and disable invalidate every open session and last-admin guard cannot race.
- [ ] Complete WhatsApp messages: requested/approved values, old/new revisions without reason, pickup instructions, and usable 30-day live invoice link.
- [ ] Verify invoice business/logo snapshots, post-pickup payment edits/reversals and resend behavior.
- [ ] Improve email queue robustness: duplicate prevention, failure status, retry/backoff, recipients and console behavior; current interval is not Agenda.
- [ ] Check API route coverage against SPEC: current UI mainly uses `/state` and `/command`, not the full resource-route table.
- [ ] Inspect live photo upload authorization before storage writes and orphan cleanup; domain checks must not occur too late to prevent unauthorized side effects.
- [ ] Review mobile search fields, payment stages and Ops active-order behavior against PRD.
- [ ] Add role-specific guards to all restricted screens, not only write actions.
- [ ] Test no optimistic money/status/price behavior, duplicate requests, stale status races and overpayment concurrency.
- [ ] Verify live builds exclude every demo import, seed and login; build:live has not been run successfully yet.
- [ ] Measure performance budget and lazy loading; no Lighthouse/real-device performance evidence yet.
- [ ] Replace broad/generic error output with readable inline validation and session/network handling.
- [ ] Assess remaining library/spec differences rather than claiming the original stack is fully implemented: custom CSS/components, no complete shadcn/Base UI/Motion/React Hook Form/TanStack Table/Recharts/Agenda integration.
- [ ] Write root README: demo start/build, static hosting on Netlify/Vercel/Cloudflare Pages, SPA rewrites, live switch, Mongo replica set, Admin script, env, files/email, tests, known limitations.
- [ ] Audit dependency warnings; initial install reported moderate advisories and Node engine mismatch for ZXing. Do not blindly apply breaking upgrades.
- [ ] Update PLAN with real final evidence and commit verified changes. Do not deploy or migrate data.

## 8. Verification evidence — exact scope

### Previously passed

- Root typecheck (`npm run typecheck`) passed repeatedly before the latest Team edit.
- `npm test`: latest completed unit/domain/demo run showed **13 passed, 1 skipped** across 4 test files. The skipped case was the live adapter contract when no test URI was set.
- Browser suite: **3 passed** before the Team syntax regression:
  - 360px farmer registration → order → Ops approval → payment → pickup → invoice.
  - 360px Admin dashboard/navigation with no horizontal overflow.
  - 1440px Admin dashboard/navigation with no horizontal overflow.
- `npm run build:demo` succeeded once earlier, generating a static site with the then-current PWA configuration. It has NOT been rerun successfully against the latest tree.
- Dashboard screenshots at 360/1440 were visually inspected; they show the older design, which the user wants improved.

### NEW result collected while writing this handoff

- The long MongoDB download FINISHED after the previous status reply.
- `node tests/run-live.mjs` exited **0**.
- Its `tests/contracts.test.ts` run reported **2 passed**, covering the SAME contract for IndexedDB demo and a real isolated MongoDB replica set.
- The contract checks concurrent duplicate order/payment requests, repeated approval rejection, overpayment rejection, pickup, reversal balance and invoice revision.
- This is repository/domain integration evidence ONLY. It does not verify the HTTP server, cookie authentication, private media delivery, SMTP, PDF rendering, full live UI, or production infrastructure.
- The replica set runner stops its temporary server when done. MongoDB 8.0.17 binary should now be cached; do not download again unnecessarily.

### Current failures/unverified

- Current compiler fails at Team.tsx as recorded above; current browser tests after that edit do not pass.
- No current successful demo/live production builds after all changes.
- Live HTTP authentication/session, S3, SMTP, invoice PDF/Hindi glyphs and actual recipient delivery remain unverified.
- Docker Compose itself has not been exercised; Docker was not on PATH.
- Physical Android/iPhone camera, virtual keyboard and small-screen behavior remain unverified.
- PWA removal/new mobile design is NOT yet implemented; this plan records the requested change.

## 9. Environment and recovery notes

- Workspace: `C:\Falgus-CRM`; Windows PowerShell.
- Normal sandbox terminal repeatedly fails before launching: `helper_unknown_error: setup refresh had errors`.
- Host terminal via `exec_command` with `sandbox_permissions: require_escalated` worked. This is a workaround; the sandbox helper itself was NOT repaired.
- Git ownership differs between sandbox and host account. Use per-command `git -c safe.directory=C:/Falgus-CRM ...`; avoid unnecessary global Git changes.
- Commit identity used locally per command: `-c user.name=Codex -c user.email=codex@local`.
- Installed Node was v22.18.0; ZXing dependency warned it wants Node >=24. Document a supported runtime before final delivery.
- npm dependencies and lockfile exist. Do not reinstall/recreate the workspace blindly.
- Installed system Chrome works; Playwright Chromium was also downloaded successfully.
- Playwright config currently uses channel `chrome` and a Vite webServer command.
- Working Vite start: `npm.cmd run dev -w apps/web -- --port 5173`.
- A Vite process was left running at `http://127.0.0.1:5173` (tool session 72340). Check whether it still exists; do not assume future-session process IDs are valid.
- Mongo test runner: `node tests/run-live.mjs`; binary version 8.0.17. Initial MAX_RETRIES=0 prevented any attempt; retry with 1 succeeded. No need to retain that zero-retry setting.
- To run against an existing dedicated test replica set: set `MONGODB_TEST_URI`, then run contracts. Never aim destructive test fixture setup at a production database.
- `.env.example` contains a placeholder secret, not a production secret. Replace securely; never commit real credentials.
- Existing documents were read already. Search only relevant sections later. Do not read node_modules, generated output or lockfile contents unnecessarily.

## 10. Suggested continuation order

1. Read this PLAN and `git status`; preserve uncommitted files.
2. Fix/format Team.tsx and rerun typecheck. Do not recreate project scaffolding.
3. Commit a verified recovery checkpoint after unit and browser tests pass.
4. Remove PWA and implement the app-like mobile shell and shared interaction components under the new 18 rules.
5. Redesign every screen using those components; finish pending PRD behaviors and realistic fictional demo content.
6. Test keyboard, long names, Hindi, roles, photo permissions, and full workflows on phone/desktop.
7. Run real live repository contracts (now available), then HTTP/live UI/PDF/email/media integration tests.
8. Run final typecheck, all automated suites, demo/live builds and bundle-isolation checks.
9. Finish README and hosting/live-switch instructions, update this evidence, and commit. No deployment.

## 11. Phase status summary

- [x] Project scaffold and domain foundation implemented; unit/acceptance/demo checks pass.
- [x] `Team.tsx` syntax fixed and formatted; clean baseline checkpoint committed (`987e8ce`).
- [x] PWA plugin, manifest, SW generation, and install copy removed; legacy SW/cache cleanup added.
- [x] Unified Light Style 1 + Dark Slate design tokens, Nunito Sans + Noto Sans Devanagari, zero gradients, single card style, and shared UI primitives implemented.
- [x] Monolithic `App.tsx` refactored into `Shell`, `DataTable`, `ui.tsx`, `AuthPages`, `OrderDetail`, `FarmerPages`, `AdminPages`, plus updated `NewOrder`, `PaymentLog`, `Reports`, and `Team`.
- [x] Realistic fictional Indian grower demo data and expanded Hindi `i18n.ts` dictionary added.
- [x] Live API photo upload authorization moved before storage write with orphan cleanup; activity log redacts passwords, photos, and data-URI logos.
- [x] Live bundle isolation verified (zero `DemoApi`/seed references in `dist/`) and zero PWA artifacts generated.
- [x] Shared demo/live MongoDB replica set contract tests pass (`node tests/run-live.mjs`).
- [x] Playwright E2E and visual layout tests pass at 360px, 1024px, 1440px, and Dark mode (`5 passed`).
- [x] Root `README.md` written with demo/live/hosting/verification instructions.
- [ ] Physical Android/iPhone camera & keyboard QA, SMTP/S3/Docker Compose live verification, and deployment remain external/future steps.
