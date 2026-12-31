# DESIGN.md — DashStack-inspired custom CRM

Use this as the visual specification for generating a custom CRM. Preserve the reference’s layout, proportions, and component styling; replace the name, sample records, and commerce terminology with your own. **Default to Light Style 1.** Dark mode and the compact rail should change the theme or navigation density, not the application’s structure.

## 1. What makes it look like the reference

- Cool, very pale workspace; clean white navigation and cards; near-black text; bright blue reserved for primary actions, selection, and key data. In dark mode use blue-tinted slate surfaces, not black.
- A persistent left navigation and a slim top bar. Page title flush with the content grid, with the primary page action at the far right where needed. No extra banner or large subheading on routine work screens.
- Generous space **between** panels, compact business typography **inside** them. Most cards have 14 px corners, with fine separators or faint elevation, not thick borders or heavy shadows.
- Data hierarchy comes from alignment and weight: 32 px page titles, 24 px section titles, 28 px headline values, 14 px reading text, and 12 px metadata/chips. Use Nunito Sans; generic geometric dashboard typography changes the feel.
- Use small, purposeful accents: tinted status chips, colored icon tiles, gold stars, small avatars, and vivid but thin chart marks. Keep strong decorative artwork to auth, commerce heroes, and subtle pricing/team textures.

**Avoid:** glassmorphism, neon glows, large card borders, oversize pills for all controls, gradient backgrounds on everyday pages, IBM-style dense grids, and colorful backgrounds behind every module.

## 2. Audit scope and source anchors

The audit covers **132 desktop screen frames**: 37 Light Style 1, 29 Light Style 2, 34 Dark Style 1, 29 Dark Style 2, and 3 Bonus layouts. The separate Component page was inspected as a supporting catalog; its cover is not an app screen. The four main sets reuse route patterns; many frames are alternate states, not different routes. All 132 audited screens use a 1440 × 1070 artboard. Measurements below are in px. Theme values are sampled from layers; semantic token names and browser behavior are implementation recommendations. The source has local components, but no local paint styles, text styles, or variable collections to use as a canonical token set.

| Reference starting point | Best use |
|---|---|
| [Light Style 1 dashboard](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-11258) | Default shell, KPI rhythm, chart and table |
| [Light Style 2 dashboard](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-20272) | Compact icon rail |
| [Dark Style 1 dashboard](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-29541) | Expanded slate shell |
| [Dark Style 2 dashboard](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-38761) | Compact slate shell |
| [Orders with status filter open](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-7532) | CRM record list and filter states |
| [Inbox with selections](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-9473) | Dense list and bulk selection |
| [Calendar with detail card](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-5404) | Scheduling and anchored details |
| [Add New Contact](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-1706) | CRM forms |
| [Sign in](https://www.figma.com/design/AAxWuzgeaQYfzARGXJOJPW?node-id=0-1945) | Standalone access and recovery styling |

## 3. Palette and typography

### Theme tokens

| Role | Light | Dark | Application |
|---|---|---|---|
| Workspace | `#F5F6FA` | `#1B2431` | Main page backdrop |
| Surface / chrome | `#FFFFFF` | `#273142` | Top bar, nav, cards, forms and tables |
| Inset / header | `#F1F4F9` | `#323D4E` | Dashboard table header, auth fields; dark alternate surface |
| Default input | `#F5F6FA` | `#323D4E` | Search and workspace form fields |
| Quiet list header | `#FCFDFD` | `#323D4E` | Orders table header; `#F9F9FB` for light filter strip |
| Main text | `#202224` | `#FFFFFF` | Titles, values, core labels |
| Secondary text | `#606060`–`#767676` | white at ~90% | Captions, details, secondary labels |
| Placeholder sample | `#A6A6A6` | `#B6B6B6` | Source samples only; darken/lighten when needed for contrast |
| Border / separator | `#D5D5D5` or soft `#B9B9B9` strokes | `#313D4F` | Subtle boundaries; use `#CFCFCF` at 11% for dark control strokes |
| Brand / selected | `#4880FF` | `#4880FF` | Signature blue, buttons, active nav and selection |
| Action / plot blue | `#4379EE` | `#4379EE` | Chart marks, links and some page CTAs |
| Positive / negative delta | `#00B69B` / `#F93C65` | Same hues | Combine percentage with arrow and text |
| Reset filter | `#EA0234` | `#FF8743` | Small text + reset icon, not a filled button |

Source blue is a visual hue, not a guarantee of text contrast. White on `#4880FF` is about **3.62:1**; use a deeper fill such as `#3262D7` for small white button text if needed, keeping the brighter blue for accents. Check contrast against actual composited colors, including tinted chips, plots, placeholders, and dark selected states. Use readable text colors on low-opacity fills; do not just copy the base hue for tiny foreground text.

| Semantic family | Sample treatments |
|---|---|
| Order status | Completed teal `#00B69B`; Processing violet `#6226EF`; Rejected red `#EF3826`; On Hold orange `#FFA756`; In Transit magenta `#BA29FF`. Light examples use tinted fills with matching text; dark examples use stronger fills with white labels. Aim for approximately 20% alpha on light for the visual tint, then tune contrast. |
| Dashboard deal status | Solid pill fills: Delivered `#00B69B`, Pending `#FCBE2D`, Rejected `#FD5454`; distinguish from the small rounded-rectangle order chips. |
| Inbox labels | Primary teal `#00B69B`, Work orange `#FD9A56`, Friends magenta `#D456FD`, Social blue `#5A8CFF`; light tints on lists and tiny outlined swatches beside labels. |
| KPI icon tiles | Lavender `#8280FF`, amber `#FEC53D`, green `#4AD991`, coral `#FF9066`. Use soft tint blocks in light mode and more saturated fills in dark mode. |
| Stars and notices | Gold `#FFD56D` for starred rows/tasks; small coral/red notification counter. Keep labels and accessible names as the source of meaning, not color alone. |

### Type scale

Primary family: **Nunito Sans** (400, 600, 700, 800). The reference uses Circular Std Medium on some chart period labels and separate icon fonts; if unavailable, use Nunito Sans 600 for those labels and a consistent SVG icon family instead of displaying icon-font codepoints. Browser line heights below are practical targets; some reference chart labels use tighter fixed values.

| Role | Size / line height | Weight and details |
|---|---|---|
| Page H1 | 32 / 44 | 700, roughly −0.1 px tracking |
| Section H2 | 24 / 28–32 | 700; chart section and calendar month |
| KPI value | 28 / 38 | 700, about +1 px tracking as sampled; use tabular numerals where values are compared |
| Card name / subhead | 16–18 / 22–26 | 700 for hierarchy; KPI label and delta 16 / 22 at 600 |
| Nav / body / record cell | 14 / 20 | 600 for denser reading; 400 for search and quieter text; 700 for key names and headers |
| Caption / status / axis | 12 / 16 | 600–700; caps only for navigation group and some table headings |
| Wordmark | 20 / 27 | 800, blue leading segment and neutral trailing segment |
| Promotional / plan figure | 36–48 / 44–56 | 800 recommended; concentrated on pricing and the commerce hero |

## 4. Desktop geometry and navigation

| Item | Expanded (Style 1) | Compact (Style 2) |
|---|---|---|
| Sidebar | 240 wide, full height | 84 wide, full height |
| Top bar | 70 high; starts at x=240 | 70 high; starts at x=84 |
| Main canvas start | x≈270 | x≈115 |
| Right edge of standard content | x≈1410 | x≈1410 |
| Main usable width | about 1140 | about 1296 |
| Title baseline area | H1 box begins y≈100–108 | H1 box begins y≈100 |
| First panel | y≈159–201, commonly 167–181 | similar, usually y≈167–181 |
| KPI cards | 4 across, 262 × 161, 30 gaps | 4 across, about 300 × 170, 30 gaps |
| Split panels | 286 left + 20 gap + 834 right | 286 left + 30 gap + ≈980 right (inbox) |

- Implement the shell with a rail and fluid main column, not absolute positioning. At 1440 use approximately 30 px main insets. Use 24–30 px for normal panel gaps; 16 px when stacking related chart sections. Do not fix app height to 1070: several reference panels extend below the artboard and should scroll naturally.
- Expanded navigation: wordmark at top; primary modules first, supporting pages next, account actions last. The reference has 50 px entries, thin section dividers, 12 px group label, and an active 192 × 50 blue rectangle with 6 px radius, white label and slim blue marker at the outer edge. Keep the split-word brand style even when replacing the name. The observed expanded examples read predominantly as text navigation; avoid crowding the sidebar with extra prominent icons.
- Compact rail: hamburger at top, vertically centered icon strokes/silhouettes around 24 px, approximately 52 px targets, active icon and slim left edge in blue. Default icons are muted gray in light mode and pale in dark mode. Include text via tooltips and accessible names. Keep labels available when expanded.
- Expanded top bar: pill search around 388 × 38, aligned left; notifications with a tiny count; optional language flag/name/caret; avatar, name, secondary role and menu affordance on the right. Compact top bar simplifies search and generally drops the language control. Account/profile data are placeholders; make this your actual signed-in user.
- Bonus navigation is optional: full-width top navigation with burger, brand, centered search, bell and account; calendar example moves its agenda to a right rail; add an overlay left drawer for open navigation, not another persistent sidebar.

### Radii and depth

- 4–6 px: field corners, small status labels, segmented controls, chart selectors and standard page CTAs. 8–12 px: compose/send buttons, large actions, task rows and inset table headers. 14 px: most work panels and KPI cards. 18 px: photo cards. 24–26 px: standalone auth cards and larger filter popovers. Full pill only for search, filter chips, plan CTAs, select badge variants, and circles.
- Sample light dashboard shadow: `6px 6px 54px rgba(0,0,0,.05)`; team/contact cards use around `.03`. Most dense-panel surfaces only need a fine border. Add noticeably more elevation to a floating popover than to a panel; start with `0 13px 36px rgba(0,0,0,.16)` as a browser match target, not a measured token. Dark panels use borders and tonal contrast with minimal shadow.

## 5. Reusable component recipes

| Component | Construction |
|---|---|
| Page header | One H1 aligned with first grid column; right-hand search or one primary action. Reference page CTA ≈147 × 48, 6 radius, 14 px label. Make it fit label length without changing its height. |
| KPI card | 14 radius, ~16–24 px internal pad; label top left, bold number beneath; tile ≈60 × 60 in top-right with rounded corners and simple icon. Comparison arrow, colored percentage, and muted time-context line across the bottom. Keep equal heights and columns. |
| Analytics card | Full-width white/slate panel around 440–480 high, heading and compact period selector in the top row, plot below with subdued horizontal rules and low-ink axes. Typical dashboard plot is a thin blue line with occasional dot markers, soft translucent area under the line, and small blue tooltip. Revenue alternate has overlapping peach and lavender areas with bottom legend. |
| Data table | One rounded bordered surface. Header ≈48–49 high; generous horizontal padding, subtle row rules, little/no zebra striping. Orders use about 76 px rows; products increase row height to fit images. Use left-aligned readable record fields and consistent alignment for numbers/status. Item names and dates should not collide. Keep range summary below left and adjacent arrow controls below right, ~86 × 30 combined. |
| Filter bar | One segmented 70 px-high surface in the reference: filter icon + label, date, category/type, status, reset. Add subtle dividers, chevrons, and applied values; keep the table visible behind popovers. Filters are not global overlays. |
| Filter popovers | Anchor to the segment. Date card ≈387 × 463 with month arrows, 7-column picker, blue selected day, helper, Apply. Type/status cards ≈521 × 358/308 with 18 px title, 3-column wrap of ~147 × 34 pills, bottom separator, helper and centered ~129 × 34 Apply. Outlined neutral pills turn solid blue with white text when selected. |
| Status chip & mail label | Order chip ≈93 × 27, 4–5 radius; dashboard status ≈93 × 27 pill; mail label ≈60 × 22. Use intrinsic widths for longer labels. Never truncate the only visible indication of a state. |
| Inbox row & toolbar | Split view with a folder card and wide list. Compose ~238 × 43; folder rows show icon, label and right-aligned count, with a pale blue current state. List toolbar pairs ~332 × 40 pill search with a compact three-icon action group. Rows ≈62 high: checkbox, star, sender, optional badge, single-line preview, trailing time. Selected rows get a subtle blue tint; starred rows get a gold filled star. |
| Conversation | Keep the inbox left panel. Right card uses a back control and contact label, compact actions, alternating neutral incoming and blue outgoing bubbles, avatars and timestamps. Pin the composer to the panel’s bottom with attachments and a blue Send. |
| Calendar & event | Left agenda of event cards, avatars, dates and location; right month grid with Today, chevrons and Day/Week/Month segmented control. Pale weekday band, quiet cell rules, striped out-of-month cells, tinted event strips with saturated leading edge. Open an anchored detail card ≈291 × 350 with cropped image, title, organizer, time/location and attendee avatars. |
| Task row | Standalone wide surface ≈93 high, 12 radius; around 24 px vertical gaps. Checkbox left, 16 px task title, star and remove right. Gold star marks importance. The reference’s checked/highlight variant fills the row with blue; an inline add state puts an input before existing rows and moves Save to the header. |
| Contact card | Three columns at 1440 with expanded nav; 360 × 414 each, 18 radius, 30 gaps. Large edge-to-edge clipped portrait ~276 high, then centered name, email and outline Message button with envelope icon. |
| Team card | Four columns, ≈262 × 289 each, ~30 gaps, 18 radius. Center circular portrait, name, role and email. Very faint contour texture optional; use initials fallback with the same avatar size. |
| Product/favorites card | Three columns, typical ~361 × 497. Predominantly image, then name, blue price, warm star rating and pale secondary action. Circle heart, optional image chevrons. Favorites reuses the card and adds cart/favorited treatments; do not repeat the hero there. |
| Form panel | Wide outer card ~1140 × 744 at desktop, 14 radius. Center an ~80 px circular upload target then text link. Two ~360 px columns (≈60 px gap); labels above ~52 px inset inputs (4 radius). Short select can be half width. Primary submit ~274 × 56, 12 radius, centered below. Keep the same layout for empty/filled variants. |
| Top bar menu | Anchored popovers: account ≈205 × 175 (manage account, password, activity, log out); language ≈254 × 228 (flag rows); notifications ≈254 × 333 (icon tile, 14 px title, 12 px supporting line, footer link). Keep stacking above charts/tables. |
| Standalone auth/error card | Full-viewport #4880FF behind large, low-contrast #568AFF abstract shapes. No app navigation. Center a ~630 px wide white panel with 24 radius; sign-in/404 panel ~735 high, sign-up ~825. Auth fields ~516 × 56; centered CTA ~418 × 56. Heading 32, body/labels ~18. The 404 pairs blue/orange illustration, short line and return CTA. |

### Charts and imagery

- Shape vocabulary: thin line + soft fill, two overlaid smooth area series, donut with restrained track and small focal points, simple bar groups, pie wedges. Light chart grid is softly gray; dark grid should be barely brighter than its panel. Blue is the default metric series; teal, lavender, orange, and pink distinguish alternatives. Always label series; support keyboard/focus tooltips and a textual data summary.
- Use real portraits in contact/team/calendar contexts and consistent 1:1 thumbnails for inventory or lead logos. Crop faces with `object-fit: cover`; preserve safe cropping for long lists. Commerce hero uses a subtle blue contour motif and orange accent CTA. Pricing/team use an almost imperceptible neutral contour pattern, not the high-contrast hero treatment.

## 6. Screen-by-screen coverage

Numbers refer to the original frame labels. `L1` = Dashboard #n; `L2` = numeric frame name; `D1` = Dark n; `D2` = DD n. “All four” means the same number in each set. A dash means the frame was not present in that set, not that the treatment cannot be implemented.

| Reference frames | Screen or state | Composition and CRM interpretation |
|---|---|---|
| All four #1 | Overview | Four KPIs, sales line-area, recent deals table. Use Active Leads / Open Deals / Pipeline Value / Tasks Due, then Pipeline Value Over Time and Recent Deals. |
| All four #2 | Analytics dashboard | Revenue area across; below, equal cards for customer donut, featured product carousel, and sales mini-lines. Use source mix, featured account, and win-rate trend. |
| All four #3 | Products | Blue campaign banner ≈1140 × 346 with previous/next; image card grid after ~30 px. Optional for real catalog; use Accounts only if a visual gallery is useful. |
| All four #4 | Favorites | Same product-card grid, no banner. CRM mapping: saved accounts or starred records. |
| All four #5 | Inbox idle | Folder list with counts + neutral twelve-row list, tags, stars, search, and pager. |
| All four #6 | Starred Inbox | Starred folder selected; list focuses on stars and drops the category column in the reviewed Light Style 1 example. |
| All four #7 | Inbox selection | Checked rows receive soft blue background; support multi-select and bulk actions. |
| All four #8 | Conversation | Keep folder panel; main card gets message history and composer. |
| All four #9 | Orders default | Segmented filter above ID / Name / Address / Date / Type / Status table, count, pager. Adapt to Lead / Account / Owner / Last Activity / Source / Stage. |
| All four #10 | Date filter open | Anchored month picker with selected date and explicit Apply. |
| All four #11 | Date filter applied | Date visible on filter, shorter result table, Previous/Next Date actions below. |
| All four #12 | Type filter open | Outlined multi-choice chips, option grid, helper and Apply. |
| All four #13 | Type selected | Same popover; selected options blue and visible before committing. |
| All four #14 | Status filter open | Smaller status option grid with helper and Apply. |
| All four #15 | Status selected | Blue selected status chips. Treat filter chips separately from table status badges. |
| All four #16 | Stock list | H1 plus local pill search; thumbnail, name, category, price, quantity, swatches, edit/delete. Reuse for accounts/assets/SKUs; actions stay at the end. |
| All four #17 | Pricing | Three tall ~350 px cards at desktop; plan title, cadence, large blue price, ruled feature area, outline CTA for base tiers and solid CTA for premium. Optional CRM billing. |
| All four #18 | Calendar | Agenda + month grid; colored event strips and Add Event action. |
| All four #19 | Event opened | Same screen plus contextual floating event card. |
| All four #20 | To-do list | Seven example tasks, wide rows, star/checkbox/remove; header action. |
| All four #21 | Contact directory | Three-column photo cards and Add New Contact. Keep photos inside the cards rather than as a page background. |
| All four #22 | Invoice | Wide paper-like card; From/To/Date summary, item rows, total at lower right, print + blue Send. Reuse for quotes or invoices. |
| All four #23 | UI Elements | Filter/dropdown at top; separate wide bar, pie and donut sections, four examples per row. Use as a pattern catalog or chart-report reference, not a required end-user page. |
| L1 #24 / L2 #24 / D1 #24 / D2 #24 | Team | Four-column roster with circular portraits, role/email and header add action. |
| L1 #25 / D1 #25 | Table showcase | Two substantial full-width tables stacked, order-style plus stock-style. Reference for density, not a required CRM route. |
| L1 #26 | Sign in | Standalone blue auth page; email, password, remember option, recovery link, alternate route. |
| L1 #27 | Sign up | Same auth treatment; username, email, password, terms, Sign Up, and sign-in link. |
| L1 #29 | Not found | Same standalone treatment with 404 illustration and return action. There is no L1 #28 frame. |
| L1 #30 / L2 #25 / D1 #26 / D2 #25 | Add contact, empty | Wide card, upload, first and last name, email, phone, DOB, gender, centered submit. Substitute fields as required by the CRM. |
| L1 #31 / L2 #26 / D1 #27 / D2 #26 | Contact, populated | Same grid with filled values and Edit Photo. Reuse for editing without layout shift. |
| L1 #32 / D1 #28 | Account menu | Dashboard plus top-right account popover. |
| L1 #33 / D1 #29 | Language menu | Dashboard plus anchored flag/language list. Optional when CRM is single locale. |
| L1 #34 / D1 #30 | Notifications open | Dashboard plus recent notices and footer action. |
| L1 #35 / D1 #31 | Add event | Upload cover, event name, date, time, address, contact number, submit. |
| L1 #36 / L2 #27 / D1 #32 / D2 #27 | Add team member | Contact-style form; role/position replaces DOB. Add permissions only if the CRM needs them. |
| L1 #37 / L2 #28 / D1 #33 / D2 #28 | General settings | Upload logo, site name, copyright and SEO fields, Save. For CRM use organization name, timezone, locale, and branding as appropriate. |
| L1 #38 / L2 #29 / D1 #34 / D2 #29 | Add to-do | Inline task entry above existing rows and header Save variant. |
| Bonus Nav Variation 1 | Full-width products | Header only, broad centered blue hero and three bold category tiles. Not the default app shell. |
| Bonus Nav Variation 2 | Full-width calendar | Header only, wide grid on left and agenda in a quiet right rail. |
| Bonus Nav Variation 3 | Drawer open | Same calendar underneath a solid left overlay drawer with close affordance and a soft edge shadow. |

Component catalog: expanded and compact nav/top bars, active and inactive light/dark/blue sidebar rows, brand variants, 24 × 24 icon families, canvas backgrounds, product/favorite cards, compose/apply actions, mail labels, and order badges. Generate shared primitives or equivalents; do not rebuild them as route-specific duplicates.

## 7. Adaptation to a real CRM

Build the first release around **Overview, Leads, Deals, Contacts, Inbox, Calendar, Tasks, Team, Settings**. Add Accounts, Quotes/Invoices, or Catalog only if they have real workflows. Preserve the reference mapping rather than carrying over all the demo routes:

| CRM route | Source pattern to reuse | CRM-specific content |
|---|---|---|
| `/overview`, `/reports` | Dashboards #1–2 and chart catalog | Pipeline value, conversion, new leads, next activities, source mix |
| `/leads`, `/deals`, `/accounts` | Orders #9–15 and Stock #16 | Table with text search, owner/source/stage/date filters, visible status labels, pagination and row actions |
| `/contacts`, `/contacts/new`, `/contacts/:id/edit` | Contact directory and empty/populated forms | Identity, organization, channel, lifecycle status, owner; use public-facing avatar/image only if appropriate |
| `/inbox`, `/inbox/:id` | Inbox list/starred/selection/thread | Replies, scoped labels, activity, accessible bulk actions |
| `/calendar`, `/calendar/new`, `/tasks` | Agenda/grid/event/detail and task rows | Calls, demos, follow-ups, due dates, owners and clear completion |
| `/team`, `/settings`, `/quotes/:id` | Roster, form panel, invoice | Membership, organization preferences, and optional commercial docs |
| `/login`, `/signup`, unmatched route | Standalone blue auth/404 | Product-specific sign-in and recovery text |

**New CRM-only patterns (not present in the reference):** For lead/account record detail, keep the shell and use a wide details/activity panel beside a narrow summary, based on the inbox/calendar split. Keep identity prominent and stage chips compact. If a Kanban pipeline is required, borrow the neutral canvas, 14 px bordered cards, 14 px type, status chips, and horizontal stage headers; keep the table as the primary fidelity reference. Do not claim the board, record detail, a mobile CRM, or loading/error skeletons are copied from existing screens.

## 8. Responsive, interaction, and accessibility defaults

These are recommendations beyond the desktop artwork. Choose breakpoints from content fit; do not scale screenshots proportionally.

- At ≥1280 px, use the expanded shell as the default, with optional compact toggle. From ~1024–1279 px prefer the 84 px rail; retain four KPI columns only if metric strings fit, else use two. Below ~1024 px use a drawer, 16–24 px content insets, and shrink column counts before shrinking text. At narrow phone widths, stack main panels; swap inbox list/thread with explicit back, and default calendar to agenda or horizontally scroll the grid if Month is essential.
- Let data tables scroll within their own container, with readable key columns and status; allow a stacked compact row layout only when it preserves the required data. Keep the form single column on narrow screens and let the main action fill the available width there. A popover can become a full-width sheet on small screens.
- Keep one selection source per pattern: table row, filter chip, sidebar link, and task completion each need distinct semantics. Apply stages the filter until confirmed; Reset restores defaults; clear stale pagination on query changes. Close popovers on Escape/outside interaction and return keyboard focus to the trigger. For drawers and true modal sheets, contain focus and restore it on close.
- Add hover, pressed, disabled, focus-visible, loading, empty, error, and overflow states. Use a visible 2 px focus ring plus offset; accessible names for icon-only actions and avatar fallback initials. Aim for ≥44 px touch targets where practical, and at least WCAG 2.2 minimum sizing/spacing; a 27 px badge is ordinarily not an interactive target. Give selection a check/label in addition to color. Use 4.5:1 for normal text and 3:1 for qualifying large text and essential non-text UI indicators.
- For dense data: preserve alignment in loading, show a helpful empty message inside the component with one actionable next step, and contain errors within the affected panel where possible. Do not invent extra visual ornament to convey these states.

## 9. Generation contract and visual acceptance

**Prompt to reuse:** “Generate a desktop-first custom CRM following this `design.md`. Start with Light Style 1, using a 240 px sidebar, 70 px top bar, approximately 30 px content gutters, Nunito Sans, #F5F6FA workspace, #FFFFFF panels, #202224 primary text, and #4880FF signature blue. Build shared shell, page header, dashboard card, table, filter popover, status chip, inbox, directory, task row, and form components first. Reuse them across routes. Use my own product name and sample records. Add dark and compact variants by switching theme and navigation density, not by redesigning screens. Treat responsive and CRM-only recommendations as extensions, not source screens.”

1. At 1440 × 1070, compare overview, leads list (default and filter open), contact form, and inbox against the reference anchors. Confirm x≈270 for expanded content and x≈115 compact; top bar is 70 px; right edge remains roughly x≈1410.
2. Overview: four equal KPI cards with 30 px gaps, chart and deals table stacked, label/value/delta distinct. Use similar visual density, not the demo copy.
3. Leads: quiet 14 px data table, explicit filter affordances, tint-based badges, clean rows, range lower left and pager lower right; open filters anchor over the table rather than pushing it downward.
4. Contact form: one generous card, centered image control, two aligned columns at desktop, and centered primary submit. Populated fields should not shift geometry.
5. Inbox: apparent two-panel structure, checkbox/star/label/time hierarchy, blue selected state and usable thread composer. Calendar and tasks should reuse the same chrome and spacing.
6. Dark palette: workspace visibly darker than surfaces, inset fields one step lighter, blue unchanged in hue. No white panel leaks unless deliberately included for content. Verify label contrast on both themes.
7. Test long names, large currency, no results, keyboard selection, scroll, small widths, and all popover edges. Replace demonstration data and fix demo spelling rather than treating test examples as product copy.