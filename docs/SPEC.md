# Falgus CRM – Design and Build Specification

Dec 31, 2026 · @Ankit Jha

Build Falgus CRM as one installable MERN web app (a PWA) that is designed for a phone first and widens into a desktop layout. The business rules come from the [Product Requirements Document](https://claude.ai/artifact/UYhboSN5pP8DRQ84RRDVsb). The look comes from your DESIGN.md (DashStack style, Light Style 1), and the speed rules from your 10 essentials.

## 1. Key decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Platform | React PWA, one codebase for phone and desktop | Installs to the home screen and fits MERN |
| Design order | 360 px phone first, then tablet, then desktop | Phone quality is the top priority |
| Look | DashStack colors, type and cards; phone patterns replace tables and popovers | DESIGN.md covers desktop only |
| Optimistic UI | Yes for low-risk edits; no for money, approval and pickup | A wrong “paid” or “released” is worse than a one-second wait |
| Modules | Only Falgus screens | Leads, deals, inbox and calendar in DESIGN.md have no Falgus workflow |

**Check before building:** the file names in the current app inventory suggest it is built with Expo (React Native), not a web app. If so, this plan is a rebuild of the screens and server, plus a data migration. The alternative is to keep Expo for phones and adopt only this design and speed guidance.

Still open from the PRD: whether an open order keeps its old rate after a price change, and whether GST is inside the ₹12 per kg.

## 2. Visual system, phone first

A pale workspace, white cards, near-black text and one bright blue, with larger touch sizes than the desktop reference.

### Colors

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` | #F5F6FA | #1B2431 | Page |
| `surface` | #FFFFFF | #273142 | Cards, bars, sheets |
| `inset` | #F1F4F9 | #323D4E | Inputs, table header |
| `text` | #202224 | #FFFFFF | Main text |
| `muted` | #606060 | white 90% | Secondary text |
| `border` | #E6E8EF | #313D4F | 1 px hairline |
| `brand` | #4880FF | #4880FF | Accents, active tab |
| `brand-fill` | #3262D7 | #3262D7 | Buttons with white text (better contrast) |

### Status chips

Always a word plus a color, on a soft tint with darkened text.

| Chip | Base color |
| --- | --- |
| Requested | Orange #FFA756 |
| Approved | Blue #4880FF |
| Picked up · Paid | Teal #00B69B |
| Picked up · ₹X due | Coral #FF9066 |
| Rejected | Red #EF3826 |
| Cancelled | Grey #767676 |

### Type, spacing and depth

| Item | Phone | Desktop |
| --- | --- | --- |
| Page title | 24/32, 700 | 32/44, 700 |
| Key number | 28/36, 700, tabular | 28/36, 700, tabular |
| Body | 16/24 | 14/20 |
| Chip and caption | 12/16, 600 | 12/16, 600 |
| Page inset | 16 px | 32 px |
| Gap between cards | 12 px | 24 to 32 px |
| Button and input height | 48 to 56 px | 40 to 48 px |
| Card radius | 16 px | 14 px |

- **Fonts:** Nunito Sans for English and numbers. Add Noto Sans Devanagari as the Hindi fallback, because Nunito Sans is not a Devanagari font. Allow Hindi labels to wrap.
- **Spacing:** use only 4, 8, 12, 16, 24, 32 and 48 px. DESIGN.md’s 30 px gaps become 32, and its 70 px top bar becomes 72.
- **Depth:** 1 px border plus `0 1px 2px rgba(16,24,40,.04), 0 6px 24px rgba(0,0,0,.05)`. Sheets get `0 13px 36px rgba(0,0,0,.16)`.
- **Numbers:** `font-variant-numeric: tabular-nums` on money, kg, tokens and counts. Format rupees the Indian way (₹1,20,000).
- **Avoid:** glass effects, neon glows, gradients on work screens and colored backgrounds behind every card.

## 3. Phone and desktop layouts

On a phone, each screen is one column with a bottom bar and one pinned action. On desktop, the DESIGN.md shell takes over.

![Diagram: Phone: one column, main action under the thumb (phone and desktop wireframes, sample values)](design/images/chart-0b227dfc792039c7.png)

*The text below describes the image above and may be incomplete or inexact.*

+ Home (Sales) · Order detail (Ops) · Gate check
+ My orders (Home (Sales))
  + All · Requested · Approved
  + Home · Farmers · Profile
  + Search farmer or token
  + Farmer name
    + 1,000 kg · 15 Jan
    + Approved
  + Farmer name
    + 500 kg · 12 Jan
    + Picked up · ₹2,000 due
  + \+ New order
+ Order ticket · Home · Gate · Payments · Farmers (Order detail (Ops))
  + 10-character token · Approved · ₹7,000 due
    + QR
  + Payment and invoice
  + Vehicle and driver
  + Order details
  + Mark picked up
+ Gate check · No login needed
  + Clear to load · Checked just now 🟢
  + 1,000 kg · Vehicle number
  + Call farmer
  + Call driver
  + Scan next token
+ Desktop: sidebar, top bar, fluid content
+ Language · Signed-in user · Falgus CRM
  + Payments
  + Farmers
  + Team logins
  + Reports
  + Settings
  + Orders
  + Home
  + Search · Ctrl K
  + Requested
  + Approved
  + Picked today
  + Payment due
  + Token · Farmer · kg · Date · Status · Due
    + Order row
    + Order row

| Width | Layout |
| --- | --- |
| Under 768 px | 16 px insets, cards instead of tables, bottom sheets instead of popovers, bottom bar |
| 768 to 1023 px | Two columns where useful, drawer menu |
| 1024 to 1279 px | 80 px icon rail |
| 1280 px and up | 240 px sidebar, 72 px top bar, 32 px insets, data tables |

**Proposed phone bottom bar**

| Role | Tabs |
| --- | --- |
| Sales | Home, Farmers, Profile, with a New Order button above the bar |
| Ops | Home, Gate, Payments, Farmers, More (price, profile) |
| Admin | Home, Payments, Farmers, Reports, More (price, logins, settings, activity, profile) |

## 4. Screens: entry, home and gate

Screen numbers match the PRD.

### SCR-01 Start

- **Phone:** blue full-screen background, logo, three large tiles (Sales, Ops, Gate Check) in the lower half for thumb reach, language switch top right.
- **Desktop:** centered 632 px white card with 24 px radius on the blue background.

### SCR-02 Login

- **Phone:** white sheet over blue; mobile number (numeric keypad), password with show toggle, full-width 56 px button that stays above the keyboard.
- **Desktop:** the same form in the centered card.
- **States:** button spinner while signing in; inline errors; lockout countdown.

### SCR-04 Home

| Role | Phone, top to bottom | Desktop |
| --- | --- | --- |
| Sales | Greeting, two count cards, large New Order button, search, status tabs, order cards | Four KPI cards, orders table, farmer shortcut |
| Ops | Pending approvals, today’s pickups, Payment due total, order cards oldest first | KPI row, queue table with inline Review |
| Admin | Four KPI cards in a 2×2 grid, shortcuts, recent orders | Four KPIs, chart, recent orders table |

- **Order card (phone):** farmer name and status chip; kg and pickup date; token; amount due. The whole card is tappable.
- **States:** skeleton cards on first load; cached list on return; “No pending orders” with the next action; pull to refresh.

### SCR-03 Gate check

- **Phone:** the most important phone screen for the guard. Large Scan button, token field below. The result fills the screen with a colored verdict band, icon and words, then kg, vehicle number and two large call buttons.
- **Desktop:** centered 560 px column with the same verdict; token field focused on load.
- **Actions:** signed-in Ops and Admin see Record Payment or Mark Picked Up in a bottom bar.
- **Speed rule:** always fetch a fresh verdict; never show a cached one. If offline, say “Cannot verify”.
- **Privacy:** what visitors see follows PRD GT-05, which is still awaiting your decision.

## 5. Screens: orders and payments

### SCR-05 New order

- **Phone:** two steps with a progress bar. Step 1: search farmers, or add one in a sheet. Step 2: kg with quick chips, date picker, vehicle needs, remarks. Sticky bar shows the estimated total and Submit.
- **Desktop:** form card on the left, live order summary on the right.
- **Feel:** draft kept if the app closes; checkmark morph on success, then WhatsApp share.

### SCR-06 Order detail

- **Phone:** token ticket with QR at the top (while Approved), status chip and due amount, then the five collapsible sections. One primary action is pinned at the bottom for the current status; other actions sit in a “⋯” sheet.
- **Desktop:** two columns. Left: ticket, money summary and actions. Right: the sections and history.
- **Cancel:** sheet with a mandatory reason; warns when money was received.

### SCR-07 Review order

- **Phone:** requested values shown beside editable approved values, changes highlighted; Approve and Reject in a sticky bar.
- **Desktop:** side-by-side Original and Approved cards.
- **Feel:** approval waits for the server, which creates the token, then the ticket slides in.

### Mark picked up (sheet on SCR-06 and SCR-03)

- Loaded weight with numeric keypad, optional vehicle photo from the camera, and a reason field only when money is due.
- Release never waits for the photo to finish uploading; a failed upload shows Retry on the order.

### SCR-08 Record payment

- **Phone:** large amount field with “Full due” chip, mode as segmented buttons, camera or gallery tile (required for UPI), reference, note, sticky Save.
- **Desktop:** centered form panel with photo preview beside it.
- **Safety:** button locks and shows “Saving”; a unique request key stops double entries; no optimistic balance.

### SCR-09 Payment log

- **Phone:** rows grouped by date with amount, farmer and mode; filter button opens a bottom sheet; a Payment due tab.
- **Desktop:** data table with a segmented filter bar, sticky header, pager and CSV export for Admin.

### SCR-10 Price management

- **Phone:** current price in large type (default ₹12/kg), one input, history list below.
- **Desktop:** price card beside a history table.
- **Feel:** confirmation sheet showing old and new price before saving.

## 6. Screens: farmers, account and admin

| Screen | Phone | Desktop | Feel and states |
| --- | --- | --- | --- |
| SCR-11 Farmers | Sticky search, rows with initials avatar, call button | Table with search and pager | Results filter as you type; “Add farmer” when nothing matches |
| SCR-12 Farmer detail | Header with Call and WhatsApp, totals, order history | Summary column beside history | Edit opens a sheet; saves optimistically |
| SCR-13 Add farmer | Single column, numeric keypad, sticky Save | Two-column form panel | Duplicate number shows name and village only |
| SCR-14 Profile | Account, language, theme, install app, log out | Top-bar menu and page | Log out clears cached data |
| SCR-15 Team logins | User cards with on/off switch | Table with row actions | Switch and reset ask to confirm; last Admin is locked on |
| SCR-16 Reports | Period chips, stat cards, person list, export | KPI row, chart, table | Skeleton chart; export shows progress |
| SCR-17 Business settings | Grouped accordion sections, one Save bar | Section menu beside form | Logo preview; unsaved-change warning |
| SCR-18 Activity log | Timeline grouped by day | Filterable table | Loads more on scroll |

### Global states

- **Loading:** content-shaped skeletons, never a blank page.
- **Empty:** a short line and one primary button.
- **Error:** plain words and Retry; typed input stays.
- **Offline:** banner; cached lists are readable and marked with their time; saving is disabled.
- **Session expired and Access restricted:** a full-screen card with one button back.

## 7. Speed and feel: the 10 essentials

| Essential | How Falgus applies it |
| --- | --- |
| 1. Optimistic UI | Farmer edits, vehicle details, login on/off: update at once, roll back with a toast. Never for payments, reversals, approval, rejection, pickup or price |
| 2. Smart caching | TanStack Query; lists show cached data and refresh quietly. Short stale time for orders; none for gate verdicts and balances before an action |
| 3. Skeletons | One skeleton per layout: order card, table row, ticket, KPI card |
| 4. Micro-interactions | Press `scale(0.97)`, switch slide, checkmark on save, light vibration on scan where the phone supports it |
| 5. Spring motion | Sheets, page transitions and cards animate `transform` and `opacity` only; respect the reduced-motion setting |
| 6. Shadows and borders | The hairline plus soft shadow tokens in section 2 |
| 7. Images | Compress photos on the phone, serve WebP or AVIF sizes, lazy-load with a blurred placeholder. Keep UPI proofs sharp enough to read (long side 1600 px) |
| 8. Keyboard | Desktop: Ctrl/Cmd+K to find a farmer, token or screen; `/` search; `N` new order; `Esc` closes; visible focus ring |
| 9. Edge states | Section 6 global states; no raw error codes |
| 10. Rhythm | 4/8 spacing and tabular numbers |

### Phone performance budget

| Measure | Target on a mid-range Android, 4G |
| --- | --- |
| Largest Contentful Paint | Under 2.5 s |
| Interaction to Next Paint | Under 200 ms |
| Layout shift | Under 0.1 |
| First JavaScript download | Under 200 KB compressed; admin, scanner and charts load when opened |

## 8. Tools and libraries (MERN)

Use TypeScript on both sides. Versions were checked on 31 December 2026; pin them in the lockfile.

### Phone and web app

| Job | Choice |
| --- | --- |
| UI and build | [React 19.3](https://react.dev/blog/2026/09/09/react-19-3), Vite 8 |
| Routing | [React Router 8](https://kanopylabs.com/blog/tanstack-router-vs-react-router-which-to-build-your-app-on) |
| Server data and caching | TanStack Query 5 |
| Styling | Tailwind CSS 4 with the tokens in section 2 |
| Components | shadcn/ui on Base UI |
| Bottom sheets | [Base UI Drawer](https://base-ui.com/react/components/drawer). Avoid Vaul, whose [repository says it is unmaintained](https://github.com/emilkowalski/vaul) |
| Animation | Motion (formerly Framer Motion) |
| Forms and validation | React Hook Form, Zod |
| Tables | TanStack Table |
| Command palette | cmdk |
| Icons and toasts | Lucide, Sonner |
| Hindi and English | i18next, react-i18next |
| Installable app | vite-plugin-pwa |
| QR show and scan | qrcode.react, @zxing/browser |
| Photo compression | browser-image-compression |
| Charts (Admin only) | Recharts |
| Fonts | Fontsource: Nunito Sans, Noto Sans Devanagari (self-hosted) |

### Server

| Job | Choice |
| --- | --- |
| Runtime | [Node.js 26 LTS](https://nodejs.org/en/about/releases/) |
| API | Express 5 |
| Database | MongoDB Atlas with [Mongoose 9](https://mongoosejs.com/docs/version-support.html) |
| Validation | Zod, sharing schemas with the app |
| Login | argon2 password hashing; session in a secure, HTTP-only cookie stored in MongoDB |
| Protection | helmet, express-rate-limit |
| Uploads and images | multer, sharp; private object storage (S3-compatible) |
| Invoice PDF | Playwright rendering an HTML template, so Hindi shapes correctly |
| Email | Nodemailer, sent from a job queue (Agenda) with retries |
| Logs and errors | pino, Sentry |

### Device links and quality

- Calls use `tel:`, WhatsApp uses `wa.me` links, and credentials use the Web Share API. No paid API is needed for these.
- Tests: Vitest, Supertest, Playwright on Android and iPhone screen sizes, Lighthouse in CI.
- Delivery: GitHub Actions; one HTTPS domain serving app and API.

## 9. Architecture, data and security

One React app calls one Express API; the API alone talks to MongoDB, file storage and email.

### Folders

`apps/web` (React), `apps/api` (Express), `packages/shared` (Zod schemas, roles, status rules). The API is organised by feature: auth, farmers, orders, payments, invoices, pricing, settings, users, reports, activity.

### Collections

| Collection | Key fields and rules |
| --- | --- |
| users | mobile (unique), passwordHash, role, active |
| farmers | mobile (unique), name, address, village, district, createdBy |
| orders | number, farmerId, createdBy, request, approved, ratePaise, status, token (unique), vehicle, loadedKg, photoId, creditReason, cancel {reason, by, at} |
| payments | orderId, amountPaise (negative for reversal), mode, reference, proofId, reversesId, requestKey (unique) |
| invoices | number (unique), orderId, business snapshot, revisedAt |
| settings, priceHistory, activity, counters | Configuration, price changes, audit trail, invoice numbering |

### Main API routes

| Area | Routes |
| --- | --- |
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Farmers | `GET, POST /farmers`, `GET, PATCH /farmers/:id` |
| Orders | `GET, POST /orders`, `GET, PATCH /orders/:id`, `POST /orders/:id/approve`, `/reject`, `/cancel`, `/pickup` |
| Payments | `GET, POST /payments`, `PATCH /payments/:id`, `POST /payments/:id/reverse` |
| Gate | `GET /gate/:token` (public, rate limited) |
| Admin | `/users`, `/settings`, `/price`, `/reports`, `/exports`, `/activity` |

### Rules that protect money and data

- Store money as whole paise, never decimals.
- Record a payment and update the order balance in one database transaction.
- Allow a status change only from the expected current status, so two people cannot approve or release twice.
- Generate tokens with a cryptographically secure random source.
- Check role and ownership on every route. Return only the fields that role may see.
- Serve payment and vehicle photos through short-lived signed links.
- Do not let the service worker cache private API responses; clear stored data at logout.
- Back up the database daily and test a restore every quarter.

## 10. Build order and acceptance checks

1. **Foundation:** design tokens, phone shell, bottom bar, sheet, card, chip, skeleton, login, roles.
2. **Core flow:** farmers, new order, review, token, gate check.
3. **Money:** pickup, payments, reversals, due labels, invoices, email.
4. **Admin:** price, settings, logins, reports, exports, activity.
5. **Polish:** offline banner, motion, command palette, dark theme, performance tuning.
6. **Move over:** import existing data, check totals match, run both side by side briefly, then switch.

### Acceptance checks

- [ ] Every screen works at 360 px with no sideways scroll.
- [ ] Touch targets are at least 44 px and the main action is reachable by thumb.
- [ ] Inputs use 16 px text, so iPhone does not zoom, and stay visible above the keyboard.
- [ ] Bottom bars respect the phone’s safe area.
- [ ] A repeat visit shows content before the network answers.
- [ ] A double tap on Save Payment records one payment.
- [ ] Scanning works on an Android phone and an iPhone.
- [ ] Hindi labels fit, and the invoice PDF renders Hindi correctly.
- [ ] Desktop matches DESIGN.md: 240 px sidebar, pale workspace, white cards.
- [ ] The performance budget in section 7 is met.
