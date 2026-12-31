# Falgus CRM – Product Requirements Document

Dec 31, 2026 · @Ankit Jha

Falgus CRM (in the app: **Compost - Sales Ops**, Falgu’s / Swadesh Agro Solution Private Limited) takes a mushroom compost order from farmer registration to approval, payment, gate pickup and invoice. It replaces scattered WhatsApp chats, registers and spreadsheets.

## 1. Goals, scope and status tags

### Goals

- One record per farmer and per order, searchable by every team that is allowed to see it.
- No compost leaves the gate without an approved order and a valid token.
- Every rupee received, reversed or given on credit is traceable to a person and a time.
- Field staff can do their daily work on a phone, in Hindi or English.

### In scope

Access and language, dashboards, farmers, orders, gate check and pickup, payments, invoices, WhatsApp and email sharing, pricing, business settings, team logins, reports, exports and activity log.

### Not in the current app

UPI screenshot OCR, a separate payment verification step, driver payment tracking, a Ready for Pickup status and the WhatsApp Business API. Section 10 covers these.

### How to read this PRD

- **Untagged** requirements describe the app as found by a code review. They have not been verified by running it.
- **\[New\]** is a change you have asked for or approved, to be built or checked in the app.
- **\[Proposed\]** is a recommendation still awaiting a decision. Numbers in it are suggested defaults.
- **\[Confirm\]** needs a product decision or a check in the app.
- Where the original requirements and the current app differ, this PRD follows the app unless tagged \[New\].

## 2. Users, roles and permissions

Three staff roles sign in; gate visitors, farmers and invoice recipients use limited parts without a login.

| Role | Who they are | What they see |
| --- | --- | --- |
| Sales | Staff who register farmers and place orders | Only their own orders and the farmers they registered |
| Operations (Ops) | Staff who approve, collect payment and release compost | All farmers; active orders (requested, approved, picked up with balance due, picked up today) |
| Admin | Owner or manager | Everything, including history, settings, logins and reports |
| Gate visitor | Security guard, no login | Token check result, call farmer, call driver |
| External recipient | Farmer or invoice inbox | WhatsApp messages, invoice link or PDF copy |
| System operator | Whoever sets up the server | Creates the first Admin and resets an Admin password with an offline tool |

### Permission matrix

| Action | Sales | Ops | Admin |
| --- | --- | --- | --- |
| Register farmer | Yes | No | Yes |
| Edit farmer | Own | All | All |
| Place order | Yes | No | Yes |
| Approve or reject | No | Yes | Yes |
| Edit open order | No | Yes | Yes |
| Edit picked-up order | No | No | Yes |
| Cancel order | While Requested | Requested or Approved | Requested or Approved |
| Add or change vehicle (open orders) | Yes | Yes | Yes |
| Record payment | No | Yes | Yes |
| Edit payment details or reverse | No | Yes | Yes |
| Release compost, including on credit | No | Yes | Yes |
| View invoice | Own | Yes | Yes |
| Resend invoice email | No | Yes | Yes |
| Change price per kg | No | Yes | Yes |
| Business settings, logins, reports, exports, activity log | No | No | Yes |

**Rules**

- Permissions are enforced on the server, not only by hiding buttons. \[Confirm\] for every row above.
- A user who opens a screen outside their role sees an Access Restricted message with a Go to dashboard button.

## 3. Order lifecycle and business rules

An order has one of five statuses, and payment is tracked separately from status.

| Status | Meaning | Who moves it on | Next |
| --- | --- | --- | --- |
| Requested | Submitted, awaiting review | Ops, Admin (Sales may cancel) | Approved, Rejected, Cancelled |
| Approved | Confirmed; token and QR issued | Ops, Admin | Picked up, Cancelled |
| Picked up | Compost released; invoice numbered | Admin may edit | Final |
| Rejected | Refused with a mandatory reason | None | Final |
| Cancelled | Withdrawn | None | Final |

### Business rules

| ID | Rule |
| --- | --- |
| BR-01 | A new order cannot be placed while the price per kg is 0. The default price is ₹12 per kg. |
| BR-02 | Quantity must fall within the minimum and maximum kg set in Business Settings. |
| BR-03 | Approval generates a unique 10-character token. Older 6-character tokens stay valid. |
| BR-04 | Rejection requires a reason and a confirmation. |
| BR-05 | Payments may be recorded before, at or after pickup. A new payment cannot take the total received above the amount due. |
| BR-06 | A UPI payment requires a photo as proof. |
| BR-07 | A repeated submission of the same payment is recorded once. |
| BR-08 | Releasing compost before full payment requires a reason. |
| BR-09 | Payments are never deleted. \[New\] Ops or Admin corrects them with a reversal entry. |
| BR-10 | A payment’s amount cannot be edited; only mode, reference and note. |
| BR-11 | The invoice number is assigned at pickup. Business details and logo are frozen on that invoice. A price change does not reissue it. |
| BR-12 | Editing a picked-up order or reversing a payment marks the invoice as revised. |
| BR-13 | \[New\] Cancelling an order requires a reason, and records who cancelled it. A paid order shows a warning and can still be cancelled. No refund is made or tracked. |
| BR-14 | \[New\] If an edit lowers the total below the money received, it is allowed. No refund is made or tracked, and the due amount shows ₹0. |

### Decisions that affect money

- **Price:** the default is ₹12 per kg.
- **\[Confirm\] Rate lock:** if the price changes after an order is placed, does that order keep the old rate or take the new one?
- **\[Confirm\] GST:** is GST included in the price per kg or added on top? The order total and balance formula depend on it.
- **\[New\] Refunds:** none. Paid orders can be cancelled, and edits may leave money received above the total.

## 4. Requirements: access, dashboard and farmers

### 4.1 Access, login and language

| ID | Requirement |
| --- | --- |
| AC-01 | The start screen offers Sales Team, Ops Team and Gate Check. |
| AC-02 | Login uses a mobile number as the login ID, plus a password. |
| AC-03 | A role-specific login card rejects other roles. Admin may sign in through any card, and has a direct unlinked Admin login. |
| AC-04 | Repeated wrong attempts lock login temporarily. \[Proposed\] 5 attempts, 15-minute lock, remaining time shown. |
| AC-05 | An expired session returns the user to the start screen with a message. \[Proposed\] Expire after 12 hours of inactivity. |
| AC-06 | Every screen has a Hindi/English switch. \[Proposed\] Remember the choice on the device. |
| AC-07 | Profile shows the account and offers log out. |

### 4.2 Home dashboard

| ID | Requirement |
| --- | --- |
| DB-01 | Home shows role-specific counts, quick links, status tabs, search and the order list. |
| DB-02 | Sales sees own orders, Ops sees active orders, Admin sees all. |
| DB-03 | \[Proposed\] Ops default view: Requested oldest first, then Approved by pickup date. |
| DB-04 | \[Proposed\] Each order row shows farmer, kg, date, status, balance due and token. |
| DB-05 | \[Proposed\] Search by farmer name, mobile, token and vehicle number; filter by status, pickup date and payment stage. |

### 4.3 Farmers

| ID | Requirement |
| --- | --- |
| FM-01 | Register a farmer with name, mobile, address, village and district. \[Confirm\] the exact fields and which are mandatory. |
| FM-02 | The mobile number is unique. Entering an existing one returns that farmer instead of creating a duplicate. |
| FM-03 | A farmer can be registered in the Add Farmer screen or inside step 1 of a new order. |
| FM-04 | The directory is searchable. Farmer detail offers call and WhatsApp. |
| FM-05 | Editing a mobile number carries the farmer’s orders with it. |
| FM-06 | Leaving an unsaved Add Farmer form shows a warning. |
| FM-07 | \[Proposed\] Accept only valid 10-digit Indian mobile numbers, and block edits to a number another farmer holds. |
| FM-08 | \[Proposed\] Farmer detail shows order history, total kg, total paid and balance due, within the viewer’s permissions. |

**\[New\] Farmer privacy:** when a Sales user enters the number of another user’s farmer, return only the name and village, enough to place the order.

## 5. Requirements: orders, gate pass and pickup

### 5.1 Placing an order

1. Choose an existing farmer or register one.
2. Enter quantity, requested date and order details.
3. Submit, and see a confirmation with a link to the order and WhatsApp sharing.

| ID | Requirement |
| --- | --- |
| OR-01 | The new order starts as Requested and appears for Ops. |
| OR-02 | The form captures kg, date, vehicle needs and remarks. \[Confirm\] the exact current fields. |
| OR-03 | \[Proposed\] Show the rate and estimated total before submit; block past dates and double submission. |

### 5.2 Review and approval

| ID | Requirement |
| --- | --- |
| RV-01 | Ops or Admin opens a Requested order, may correct its details, then approves or rejects. |
| RV-02 | Approval issues the token and QR code. |
| RV-03 | \[Proposed\] Keep the original request unchanged beside the approved values, and show differences highlighted to Sales and in WhatsApp. |
| RV-04 | \[Proposed\] Require a reason when approved kg or date differs from the request. |

### 5.3 Order detail

The screen shows the token ticket with QR code (while Approved) and five collapsible sections: Payment and Invoice, Pickup Details, Order Details, Vehicle, and Payment History.

- Vehicle and driver details can be added or changed while the order is open. \[New\] Capture vehicle number, type, driver name and driver mobile.
- &#91;New\] Record why an order was cancelled and who cancelled it, and show both on the order.

### 5.4 Gate check (no login needed)

| ID | Requirement |
| --- | --- |
| GT-01 | Type a token or scan its QR code with the camera. |
| GT-02 | Show a clear pass verdict, read-only, with call farmer and call driver buttons. |
| GT-03 | Signed-in Ops and Admin can go straight to payment or pickup. |
| GT-04 | \[Proposed\] Verdicts: Clear to load; Approved with balance due; Not yet approved; Already picked up (with time); Rejected or cancelled; Token not found. |
| GT-05 | \[Proposed\] Visitors see farmer name, kg, date and vehicle number only, with no amounts and masked phone numbers. |
| GT-06 | \[Proposed\] Limit token lookups, for example 10 per minute per device. |

### 5.5 Pickup release

| ID | Requirement |
| --- | --- |
| PU-01 | Ops or Admin enters the loaded weight and marks the order Picked up. |
| PU-02 | A fully paid order is released directly. Otherwise a confirmation asks for a reason. |
| PU-03 | Release assigns the invoice number and triggers the invoice email. |
| PU-04 | \[Confirm\] Does loaded weight change the billed amount when it differs from approved kg? |
| PU-05 | \[Proposed\] Require vehicle number and driver mobile before release. |
| PU-06 | \[New\] Tapping Mark Picked Up offers an optional vehicle photo. It is saved on the order, and release works without it. |

## 6. Requirements: payments, pricing, invoices and messages

### 6.1 Payments

| ID | Requirement |
| --- | --- |
| PY-01 | Record amount, mode, reference, note and photo (mandatory for UPI, optional otherwise). The balance updates automatically. |
| PY-02 | Photos open full screen from the order and the payment form. |
| PY-03 | The payment log is searchable and filterable by date range and payment stage. |
| PY-04 | \[New\] Ops and Admin may edit mode, reference and note. The server keeps before and after values. |
| PY-05 | \[New\] Ops and Admin can reverse a payment with a confirmation; the original entry stays visible. |
| PY-06 | \[Proposed\] Require a reason for every reversal, and show payment edit history to Admin. |
| PY-07 | \[New\] A picked-up order with no payment or part payment shows “Picked up · ₹X due”. A fully paid one shows “Picked up · Paid”. |
| PY-08 | \[Proposed\] Warn when the same UPI reference is entered twice. |
| PY-09 | \[New\] The due label appears in order lists and order detail. A Payment due filter lists these orders, and Ops and Admin can record payment from there. |

### 6.2 Pricing

- One current price per kg (default ₹12), updated by Ops or Admin, with a change history.
- Admin can also change it in Business Settings. Both paths write to the same history.

### 6.3 Invoices

| ID | Requirement |
| --- | --- |
| IN-01 | A bilingual (Hindi and English) PDF is created at pickup. |
| IN-02 | It carries business details and logo snapshot, payment status stamp, payment ledger including reversals, and bank/UPI details. |
| IN-03 | A revised invoice shows its revision date. |
| IN-04 | A signed public link to the PDF works for 30 days. |
| IN-05 | The PDF is emailed to the configured addresses at pickup, after qualifying post-pickup edits and after reversals. Ops and Admin can resend. |

### 6.4 WhatsApp and calls

Staff tap a button that opens WhatsApp with a bilingual pre-filled message; nothing is sent automatically.

| Message | Must include |
| --- | --- |
| Order received | Farmer name, requested kg and date |
| Order approved | Token, approved kg and date; \[New\] original request, changes and pickup instructions |
| Order revised | \[New\] Old and new values (no reason) |
| Picked up | 30-day invoice link; \[Proposed\] loaded kg and balance due |

&#91;Proposed\] A pre-filled WhatsApp link carries text only, so include a link to a restricted gate pass page showing the QR code. The farmer can forward it to the driver.

## 7. Requirements: admin tools

### 7.1 Business settings

| Group | Fields |
| --- | --- |
| Identity | Business name, legal name, address, phone, email, GSTIN, PAN, logo (upload or reset) |
| Payment | Bank details, UPI ID, payment note |
| Orders | Price per kg, minimum and maximum kg, GST percentage |
| Documents | Order prefix, invoice prefix, invoice email recipients |

Changes apply to new invoices; issued invoices keep their snapshot.

### 7.2 Team logins

- Create Sales, Ops and Admin logins with a default password policy. Logins are for the internal team, so no forced change at first login.
- Share the mobile login ID and password through the phone’s share sheet.
- Reset a password (with confirmation).
- Switch a login off (with confirmation) or back on.
- &#91;New\] Switching a login off ends its open sessions, and the last active Admin cannot be switched off.

### 7.3 Reports and exports

- Per-person Sales and Ops reports by period.
- CSV downloads of Orders, Payments and Farmers, with Hindi characters preserved and spreadsheet-formula injection blocked.
- &#91;Proposed\] Add totals for kg ordered, kg picked up, money received, credit outstanding and rejections with reasons.

### 7.4 Activity log

- Searchable log of who did what and when, visible to Admin only.
- &#91;Proposed\] Store old value, new value and reason for every order, price, payment and login change.
- &#91;Confirm\] Ops devices currently receive up to 500 log events although Ops has no log screen. \[Proposed\] Stop sending them.

## 8. Screens and navigation

The app has 18 screens, with a sidebar on desktop and a bottom bar on phones.

| ID | Screen | Roles | Reached from |
| --- | --- | --- | --- |
| SCR-01 | Start and team selection | Public | App launch |
| SCR-02 | Employee login | Public | Start; Admin variant by direct link |
| SCR-03 | Gate pass check | Public, Ops, Admin | Start; Ops bottom bar and Home |
| SCR-04 | Home and orders dashboard | All staff | After login |
| SCR-05 | New order | Sales, Admin | Sales bottom bar and Home |
| SCR-06 | Order detail | All staff, by role | Order lists, payment log, farmer detail |
| SCR-07 | Review order | Ops, Admin | Order detail |
| SCR-08 | Record payment | Ops, Admin | Order detail, gate check |
| SCR-09 | Payment log | Ops, Admin | Sidebar; Ops Home; Admin bottom bar |
| SCR-10 | Price management | Ops, Admin | Ops sidebar and Home |
| SCR-11 | Farmers directory | All staff, by role | Sidebar; Sales and Ops bottom bar; Admin Home |
| SCR-12 | Farmer detail | All staff, by role | Directory, order detail |
| SCR-13 | Add farmer | Sales, Admin | Sales Home; directory |
| SCR-14 | Profile | All staff | Sidebar, bottom bar |
| SCR-15 | Team logins | Admin | Sidebar, bottom bar |
| SCR-16 | Reports and exports | Admin | Sidebar, bottom bar |
| SCR-17 | Business settings | Admin | Sidebar, Home |
| SCR-18 | Activity log | Admin | Sidebar, Home |

&#91;Proposed\] Give Admin a visible New Order button.

### Dialogs and overlays

Pickup without payment, edit payment, reverse payment, cancel order, reject order, unsaved changes, reset password, switch login off, payment photo viewer, payment log filter sheet, QR camera scanner, login credentials card, edit farmer inline form, and camera or photo permission prompts.

### States every screen needs

- Loading, while a saved login or data is being fetched.
- Session expired, with a way back to Start.
- Access restricted.
- &#91;Proposed\] Empty list with the next action, and network error with retry that keeps typed input.

## 9. Data, security and quality requirements

### Core records

This is a logical model; \[Confirm\] names and fields against the database.

| Record | Key information |
| --- | --- |
| User | Name, mobile login ID, password hash, role, active flag |
| Farmer | Name, unique mobile, address, village, district, registered by |
| Order | Number, farmer, placed by, requested and approved kg and date, rate, status, token, loaded kg, reason, cancelled by, vehicle, driver and vehicle photo |
| Payment | Order, amount, mode, reference, note, photo, recorded by, reversal link |
| Invoice | Number, order, business and logo snapshot, revision date |
| Settings and price history | Business fields; each price with who and when |
| Activity event | Actor, action, record, time |

### Security and privacy

- Passwords are stored only as salted hashes. \[Confirm\]
- Every request is checked for role and record ownership on the server.
- Payment photos and invoices are reachable only by authorized users or a signed, expiring link. \[Confirm\] for photos.
- **Priority:** the public gate check currently offers calls to farmer and driver to anyone holding a token. The original requirements limit contact details to internal users. Apply GT-05 or accept this risk in writing.

### Quality targets \[Proposed\]

| Area | Target |
| --- | --- |
| Devices | Usable at 360 px width; touch targets at least 44 px |
| Speed | Main screens load within 3 seconds on 4G |
| Weak network | No duplicate orders or payments on retry |
| Photos | Compressed before upload, at most 5 MB |
| Backup | Daily automatic backup, restore tested every quarter |
| Money | Stored as exact values, shown in rupees with Indian digit grouping |
| Time | Shown in India Standard Time |

## 10. Changes from the original scope and roadmap

| Topic | Original requirement | Current app | Recommendation |
| --- | --- | --- | --- |
| Accounts | Two fixed email accounts | Three roles, many mobile-number logins | Keep current |
| Payment entry | Sales records payments | Ops and Admin record them | \[Confirm\] who collects money in the field |
| New farmer during order | Not allowed | Allowed in step 1 | Keep, with duplicate check |
| Token | 8 characters | 10 characters (6 still accepted) | Keep current |
| Statuses | Includes Vehicle Assigned, Ready for Pickup, Completed | Picked up is the end state | Keep current; require vehicle at release |
| Payment verification | Submitted and verified kept apart | No verification step found | Phase 2: Verified flag for UPI |
| UPI screenshot | OCR with editable results | Photo proof only | Phase 3 |
| Driver payment | Amount, status, date, remarks | Not found | Phase 2, if Falgus pays drivers |
| WhatsApp | Button or Business API | Button | Phase 3: API |

Also added since the original: gate check without login, price management, GST invoices and email, credit release, payment reversals, team logins, reports, CSV exports and Hindi.

### Proposed phases

1. **Phase 1, make it safe:** restrict the gate page, close the farmer lookup gap, build the \[New\] items, settle rate timing and GST, verify every role in the running app.
2. **Phase 2, control money and pickups:** original-versus-approved record, UPI verification, payment edit history, driver payments.
3. **Phase 3, save staff time:** OCR, WhatsApp Business API, richer reports.

### Release acceptance checks \[Proposed\]

- A Sales user cannot approve, record payments or open another Sales user’s order, even by direct link.
- A Sales user entering another user’s farmer number sees only name and village.
- One order can go from registration to invoice on a phone, in both languages.
- Submitting a payment twice records it once; an overpayment is refused.
- A UPI payment without a photo is refused.
- Releasing with a balance due without a reason is refused.
- A picked-up order with money owing shows the correct due amount.
- Cancelling without a reason is refused; a paid order can be cancelled with one.
- A reversal updates the balance, keeps the original entry and marks the invoice revised.
- The gate page shows the right verdict for each status.
- The last active Admin cannot be switched off.

### Success measures \[Proposed\]

- All orders are entered in the app, none in registers.
- Median time from request to approval is under one working day.
- No pickup happens without a token.
- Credit outstanding is visible daily.

## 11. Open questions

Tick each once decided; the section in brackets holds the detail.

- [ ] Does an open order keep its rate when the price changes? (3)
- [ ] Is GST included in the ₹12 per kg? (3)
- [ ] Does loaded weight change the bill? (5.5)
- [ ] May the public gate page show phone numbers? (9)
- [ ] Should Sales be able to record payments, as first planned? (10)
- [ ] Is the unlinked Admin login intentional? (4.1)
- [ ] Is Admin expected to place orders regularly? (8)
- [ ] Should a reversal email the invoice again when kg and rate are unchanged? \[Proposed\] Yes, marked revised. (6.3)
- [ ] Are the phone bottom-bar omissions intentional? Ops lacks Price and Payment Log; Admin lacks Farmers, Settings and Activity Log. (8)
- [ ] Can the leftover text for forced password change, self-service password change, refunds, preview mode and Google Sheet sync be removed?

### Outdated project documents

Older repository notes mention refunds, 6-character tokens, and Admin-only pricing and farmer editing. Update them to match this PRD.
