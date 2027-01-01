# Receipts.online — Admin app (Angular 21)

The admin console is a standalone **Angular 21** application (standalone components, signals, zoneless,
Angular Material snackbar, SCSS) built with the same toolchain as the customer frontend
(`@angular/build:application`). It is **served by the backend at `/admin`** — the built files live in
`admin/dist/admin/browser` and every screen talks only to the Express backend API under `/api/v1/admin/*`
(the backend owns authentication, authorization, validation and all database access). The console uses a **dark theme** — deep emerald-charcoal surfaces with mint accents, defined by the design tokens at the top of `src/styles.scss` (and `color-scheme: dark` / `theme-color` in `src/index.html`).

## Access

Only admin accounts can sign in. An account is an admin when:

- its email is listed in `ADMIN_EMAILS`, or its phone is listed in `ADMIN_PHONES` (backend `.env`; promoted automatically on login), or
- its `role` is `'admin'` (set via `npm run make-admin -- <phone-or-email>`), or it was promoted earlier.

Signing in calls `POST /api/v1/auth/login` then confirms access with `GET /api/v1/admin/me`; non-admin
accounts get **403** and their tokens are discarded. Every `/api/v1/admin/*` endpoint is protected
server-side by `requireAuth` + `requireAdmin`.

## Technology & structure

```text
admin/
├── angular.json, package.json, tsconfig*.json, proxy.conf.json
├── public/                          # static assets copied into the build output
└── src/
    ├── index.html                   # <base href="/admin/">, robots noindex
    ├── main.ts, styles.scss         # global admin theme (sage/emerald, low-glare)
    └── app/
        ├── app.ts, app.config.ts, app.routes.ts   # hash routing (#/overview, #/users, #/payments…)
        ├── core/
        │   ├── config.ts            # API_BASE = /api/v1
        │   ├── models.ts            # typed API models
        │   ├── api.service.ts       # typed HttpClient wrapper for the backend admin API
        │   ├── auth.service.ts      # admin login / session restore / single-flight refresh / logout
        │   ├── auth.interceptor.ts  # Bearer token, 401 refresh + retry, 403 sign-out
        │   ├── admin.guard.ts       # protects every console route
        │   ├── toast.service.ts     # Angular Material MatSnackBar
        │   └── format.utils.ts      # money (minor units), dates, badges, attribution labels
        ├── layouts/shell/           # sidebar shell (Overview, Analytics & advice, Users, Invoices, Billing & payouts, Payments, App installs, Audit log, Webhooks & jobs, Platform)
        ├── shared/charts.ts         # lightweight SVG line/bar/donut chart components (no external chart library)
        └── features/
            ├── login/               # sign-in screen
            ├── overview/            # metrics, decision insights + sparklines, app installs rollup, attribution, Team & locations rollup, currency breakdown, plans, services
            ├── analytics/           # live decision-support analytics: finance/marketing/product charts + prioritised advice
            ├── users/               # searchable/filterable user list (plan, trial, team usage, account status)
            ├── users/user-detail    # plan, per-account overrides, account & security actions, buyer wallet summary, business moderation, Team & locations, invoices, reminders
            ├── invoices/            # cross-account search + invoice detail with support actions (links, delete/restore, payment reversal, claims, PDF)
            ├── billing/             # plan orders (verify/apply) and Paystack payout accounts (status, fee sync)
            ├── platform/            # plans/pricing, receipt designs, trial/settings/flags/announcements/maintenance, notification templates, version history/rollback
            ├── payments/            # reconciliation: online payment totals, all payment entries, flagged payments
            ├── app-installs/        # PWA download & install analytics
            ├── audit/               # admin actions, money audit, Team activity, unified Activity explorer (filters + CSV)
            └── system/              # webhooks, background jobs and automated reminder delivery/usage (with retry actions)
```

Routing uses **hash location** (`withHashLocation()`) so deep links work with plain static hosting from the
backend: `/admin/#/overview`, `/admin/#/analytics`, `/admin/#/users/<id>`, `/admin/#/payments`, `/admin/#/app-installs`, `/admin/#/invoices`, `/admin/#/invoices/<id>`, `/admin/#/billing`, `/admin/#/platform`, `/admin/#/audit`, `/admin/#/system`.
The backend serves `index.html` for `/admin` and any `/admin/*` path; hashed bundles are cached immutably and
`index.html` is always revalidated.

## Screens

| Screen | Capabilities |
|---|---|
| **Overview** | Est. MRR, paying subscribers, active Pro trials, signups (7/30d), invoices issued/billed/collected/outstanding, reminders sent (email/SMS, 30d), **online payments net + open flags**, **app installs + download clicks**, **businesses using Team & locations** (value: businesses with staff or locations; sub: staff logins + locations); auto-refreshes silently every 30s (paused when the tab is hidden) while keeping the last good snapshot; App downloads & installs summary card; **Team & locations card** (owners using team vs eligible for team access, staff logins active/disabled, locations + businesses, auto-generated login emails, temp-password pending, per-business limits 5 staff / 3 locations); **Where signups come from** (attributed signups, receipt referrals, campaign links, attributed visits, visit→signup conversion, top referring businesses / campaign refs / UTM sources with visits, signups, verified, paying); recent signups with source; owner-recorded payments by method; plans breakdown; online reconciliation summary; service readiness (DB, BulkSMSNigeria, SMTP, Paystack, Cloudinary, online payments); recent admin actions |
| **Users** | Search by name/phone/email, filter by plan or trial status, **filter by Team & locations usage** (using team / has staff / has locations / no team setup), paginate, "Came from" source column, **Team column** (staff total + active, location count, "Team available" for eligible owners, "team access lapsed" when usage remains after access ends; owners only — staff logins are hidden here) |
| **User detail** | Profile, effective/raw plan, renewal & trial dates, "Signed up via" attribution (receipt referral + business, campaign code, UTM fields, landing path, external referrer), business profile, **Team & locations card** (locked / Pro trial / Business badge, staff seats `used / 5`, locations `used / 3`, active staff, locations table with branch address & phone, staff table with name, login email + AUTO LOGIN badge, role, assigned locations, Active/Disabled status, "Temp password" flag and last login), invoice stats, recent invoices with **branch + issuer attribution**, recent automated reminders, and **manual plan management** (Free/Starter/Pro/Business, monthly/annual, custom days, audit note) |
| **Invoices** | Search across accounts by number/customer/branch/issuer, filter by status, branch, issuer (owner/receptionist), payment claim, active/deleted, currency and issued date range; **Payment claims** shortcut; **Export CSV**; columns show branch/issuer, badges for deleted/claimed. **Invoice detail** (`/invoices/:id`): full document, items, payments/reversals, owner, frozen business snapshot, signatures, audit timeline, public link; actions: download PDF, copy/open/revoke/regenerate public link, soft delete/restore, reverse payment, mark payment claim reviewed. |
| **Payments** (reconciliation) | Online totals (gross, refunds/reversals, net, estimated platform fees, open flags); **flagged payments needing review** (overpayment, invoice mismatch, invalid payment) with note + "Mark refunded" / "Ignore" (audited, prevents double resolution); all payment/reversal entries across invoices filterable by method (online/cash/transfer/POS/other), type, search (Paystack reference, invoice, customer) with estimated fee per online payment |
| **App installs** (download/install analytics) | Unique device app installs (today / 7d / 30d / all-time), download clicks, download → install conversion rate, native prompt accepted/dismissed + accept rate, installed app launches, install guide opens; 7/30/90-day activity chart + daily breakdown table (WAT); per-platform breakdown (Android, iPhone/iPad, Desktop Chrome/Edge, macOS Safari, other); latest 40 events with where/source, path and linked signed-in user/business; “How these metrics are counted” explainer |
| **Audit log** | Four tabs: **Admin actions**, **Money audit** (excludes `team.*`), **Team activity** (`team.location.*`/`team.staff.*`) and **Activity explorer** — unified AdminAudit ∪ AuditLog view with filters (source, category, action, user ID, date range, free-text search), actor links, amounts and before/after/details, plus **CSV export** |
| **Webhooks & jobs / Operations** | **Webhooks &amp; jobs**: Paystack webhook inbox + durable job queue with status filters; **Retry** unsent webhooks (replays stored payload), **Retry/Cancel** jobs. **Payment reminders**: counts (sent/failed/pending by channel), global reminder log with owner/invoice links and failure errors, **Retry** failed email/SMS reminders, **Run reminder sweep now**, SMS usage by owner vs plan allowance. Auto-refreshes every 30s. |

### Operations, control and analytics screens (added)

| Screen | Capabilities |
|---|---|
| **Analytics &amp; advice** | Live decision-support page (7/30/90-day range, 30s auto-refresh): prioritised advice cards (critical/warning/opportunity/info) with measured evidence + recommended action + deep links; KPIs; daily signup/invoice/collection charts; plan-mix donut; collections &amp; payment methods by currency; subscription/trial health; feature adoption &amp; design usage; reminder/queue signals; top zero-result searches; marketing funnel + channel table. |
| **Billing &amp; payouts** | Plan orders (status counts/filters/search, from→to plan, list price/credit/due, provider reference, stalled &gt;15m hint, **Verify &amp; apply**); payout accounts (owner/business, bank + ••••last4, Paystack subaccount, status, fee sync drift, **Sync fee**, Disable/Enable). |
| **Platform** | Edit/publish plans &amp; pricing (names, taglines, monthly/annual prices, invoice limits, SMS caps, online fee bps, feature bullets, every entitlement), receipt designs (enable/disable, minimum plan, badge, sort order), trial days/plan/SMS fair-use/toggle, global feature flags, support WhatsApp, announcement banner, maintenance mode, notification templates (reminder email/SMS + share email subject/intro with tokens), version history + rollback. |
| **User detail additions** | Per-account overrides (features force on/off, invoice limit, reminder SMS cap, fee bps, expiry, note); Account &amp; security (verify email/phone, revoke sessions incl. staff, force password reset, suspend/reactivate, export JSON, delete &amp; anonymize); Buyer wallet summary; Business moderation (branding/design/signature config, masked bank details, logo/stamp preview + remove, verify/unverify, online payments &amp; reminders toggles). |
| **Invoices operations** | Advanced filters (branch, issuer, claim, deleted, currency, date range), Payment claims shortcut, CSV export; invoice detail page with full document/snapshot/signatures/audit, PDF download, copy/open/revoke/regenerate public link, soft delete/restore, reverse payment, clear payment claim. |
| **Operations** | Webhook replay, job retry/cancel, reminder log with retry + run sweep now, SMS usage vs allowance. |
| **Activity explorer** | Unified AdminAudit ∪ AuditLog explorer with source/category/action/user/date/text filters and CSV export. |

## Backend endpoints used

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/auth/login`, `/auth/refresh`, `/auth/logout` | Admin session (regular accounts backend) |
| `GET` | `/api/v1/admin/me` | Confirm admin access + plan definitions |
| `GET` | `/api/v1/admin/overview` | Dashboard metrics, online reconciliation, app-install rollup, attribution/visits, **team & locations rollup**, service status |
| `GET` | `/api/v1/admin/app-installs?days=7\|30\|90` | PWA download/install statistics: summary, per-platform, daily series, recent events |
| `GET` | `/api/v1/admin/users?q=&plan=&team=&page=&limit=` | Search / list owner accounts (excludes staff logins; each row includes `acquisition`, `teamAccess`, `staffCount`, `activeStaffCount`, `locationCount`; `team=using\|staff\|locations\|none` filters by Team & locations usage) |
| `GET` | `/api/v1/admin/users/:id` | Account detail + acquisition/source + **Team & locations overview** (`team`: enabled, trial, plan, limits, usage, locations, staff incl. auto-generated email flag) + recent invoices (with branch + issuer) / reminders |
| `POST` | `/api/v1/admin/users/:id/plan` | `{ plan, period?, days?, note? }` — manual activation/extension/downgrade (audited; staff accounts rejected — they inherit the owner's plan) |
| `GET` | `/api/v1/admin/invoices?q=&status=&page=&limit=` | Cross-account invoice search (number, customer, branch, issuer) with `locationName` + `issuedBy { fullName, role }` |
| `GET` | `/api/v1/admin/payments?method=&type=&q=&page=&limit=` | Payment/reversal entries + online reconciliation summary |
| `GET` | `/api/v1/admin/payment-flags?status=open\|resolved\|all&page=&limit=` | Flagged payments needing review |
| `POST` | `/api/v1/admin/payment-flags/:id/resolve` | `{ resolution: 'refunded' \| 'ignored', note? }` — resolves a flag (audited) |
| `GET` | `/api/v1/admin/audit?page=&limit=` | Admin action audit log |
| `GET` | `/api/v1/admin/audit/money?page=&limit=&action=&invoiceId=` | Money & ownership audit trail (excludes `team.*` activity) |
| `GET` | `/api/v1/admin/audit/team?page=&limit=&action=` | Team & locations activity trail (`team.location.*`, `team.staff.*`) |
| `GET` | `/api/v1/admin/webhooks?status=&page=&limit=` | Paystack webhook inbox (status, attempts, last error) |
| `GET` | `/api/v1/admin/jobs?status=&page=&limit=` | Durable background job queue + status counts |
| `GET/PUT` | `/api/v1/admin/platform/config` | Read / publish versioned platform config (plans, templates, settings); `POST /platform/config/rollback`, `GET /platform/revisions/:version` |
| `GET` | `/api/v1/admin/billing/plan-orders`, `POST /billing/plan-orders/:id/verify` | Plan order list/counts and provider re-verify/apply |
| `GET` | `/api/v1/admin/billing/payment-accounts`, `POST /:id/sync-fee`, `POST /:id/status` | Payout account directory, fee sync and enable/disable |
| `GET/DELETE` | `/api/v1/admin/invoices/:id`, `/export.csv`, `/revoke-link`, `/regenerate-link`, `/restore`, `/payments/:paymentId/reverse`, `/claim/resolve`, `/pdf` | Invoice detail, export, link lifecycle, restore, payment reversal, claim resolution and PDF |
| `POST` | `/api/v1/admin/users/:id/overrides`, `/suspend`, `/reactivate`, `/revoke-sessions`, `/force-password-reset`, `/verify-contact`, `/export`, `/business`, `/media/:kind` (DELETE) | Per-account overrides, account security and business moderation (all audited) |
| `GET/POST` | `/api/v1/admin/reminders`, `/reminders/:id/retry`, `/reminders/run`, `/jobs/:id/retry`, `/jobs/:id/cancel`, `/webhooks/:id/retry` | Reminder log/usage/retry/sweep + queue operations |
| `GET` | `/api/v1/admin/analytics?days=7\|30\|90` | Live decision-support metrics, trends, adoption and advice engine |
| `GET` | `/api/v1/admin/audit/explorer?format=csv&source=&category=&action=&userId=&from=&to=&q=` | Unified admin/activity audit explorer + CSV |

## Development

```bash
cd admin
npm install
npm start          # Angular dev server on http://localhost:4201/admin/ (proxies /api and /assets to http://localhost:5000)
```

Start the backend (`cd backend && npm run dev`) and sign in with an admin account (see Access above).

> **Why `/admin/` in the dev URL?** The app's `<base href="/admin/">` matches how the backend serves the built
> console in production. `angular.json` → `serve` sets `port: 4201` and `servePath: "/admin/"`, so the dev server
> resolves `/admin/main.js`, `/admin/styles.css` and the routed pages exactly like production. Open
> **http://localhost:4201/admin/** (opening `http://localhost:4201/` without the `/admin/` path will 404).

## Production build

```bash
cd admin
npm run build      # outputs admin/dist/admin/browser
```

The Express backend automatically serves `admin/dist/admin/browser` at `/admin` (override with `ADMIN_DIST`).
`npm run build` at the repository root builds both the customer frontend and the admin console.

## Security notes

- All admin endpoints are protected server-side by `requireAuth` + `requireAdmin`; the Angular app is only a client.
- The admin app is `noindex, nofollow` and `/admin` is disallowed in `robots.txt`.
- Admin session tokens are stored in `localStorage` under `ro_admin_tokens` (separate from the customer app's `ro_tokens`).
- Access tokens are refreshed single-flight on 401; failed refreshes or 403 responses sign the admin out.
- Manual plan changes and payment-flag resolutions are recorded in `AdminAudit` with before/after values and notes.
- **Team & locations visibility is owner-scoped:** staff logins (`accountType: 'staff'`) are intentionally excluded from the admin users list, overview owner counts, and plan changes (they inherit the owner's plan). Admins see staff and locations only through the owner's record (user detail card, per-owner team counts, invoice `issuedBy`/`locationName`, and the Team activity audit tab). Auto-generated staff login emails are login identifiers, not mailboxes.
- **Platform configuration & operations:** publishing platform config, overrides, suspensions, deletions, invoice support actions, payout actions, reminder retries and queue retries are all admin-only and written to `AdminAudit` (and `AuditLog` for sensitive account/invoice actions). Payout account numbers are never returned in full (last 4 only); bank details in the business card are masked. Maintenance mode leaves `/api/v1/admin`, auth, public links, health and Paystack webhooks reachable so admins can always turn it off. Platform configuration revisions retain published snapshots for audit/rollback. Notice `frontend` static FAQ/legal/guide copy is still build-time text — runtime pricing cards and the plan comparison table read live `/public/pricing` data.
- App install analytics are device-level and privacy-light: the frontend generates a random `ro_device_id` (localStorage) used only to dedupe events and count unique devices; the backend stores no IP address or user agent, strips query strings from paths, and links an event to a user account only when the request carries a valid optional Bearer token.
