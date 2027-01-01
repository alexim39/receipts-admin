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
        ├── layouts/shell/           # sidebar shell (Overview, Users, Invoices, Payments, App installs, Audit log, Webhooks & jobs)
        └── features/
            ├── login/               # sign-in screen
            ├── overview/            # metrics, app installs rollup, signup attribution & visits, Team & locations rollup, plans, services, recent activity
            ├── users/               # searchable/filterable user list (plan, trial, Team & locations usage)
            ├── users/user-detail    # account profile, attribution, business, Team & locations card, invoices, reminders, plan management
            ├── invoices/            # cross-account invoice & receipt search (branch + issuer attribution)
            ├── payments/            # reconciliation: online payment totals, all payment entries, flagged payments
            ├── app-installs/        # PWA download & install analytics: stat cards, 7/30/90-day chart + daily table, platforms, recent events
            ├── audit/               # admin action log, money audit trail and Team & locations activity
            └── system/              # Paystack webhook inbox (status/attempts/errors) + durable background job queue counts
```

Routing uses **hash location** (`withHashLocation()`) so deep links work with plain static hosting from the
backend: `/admin/#/overview`, `/admin/#/users/<id>`, `/admin/#/payments`, `/admin/#/app-installs`, `/admin/#/invoices`, `/admin/#/audit`, `/admin/#/system`.
The backend serves `index.html` for `/admin` and any `/admin/*` path; hashed bundles are cached immutably and
`index.html` is always revalidated.

## Screens

| Screen | Capabilities |
|---|---|
| **Overview** | Est. MRR, paying subscribers, active Pro trials, signups (7/30d), invoices issued/billed/collected/outstanding, reminders sent (email/SMS, 30d), **online payments net + open flags**, **app installs + download clicks**, **businesses using Team & locations** (value: businesses with staff or locations; sub: staff logins + locations); auto-refreshes silently every 30s (paused when the tab is hidden) while keeping the last good snapshot; App downloads & installs summary card; **Team & locations card** (owners using team vs eligible for team access, staff logins active/disabled, locations + businesses, auto-generated login emails, temp-password pending, per-business limits 5 staff / 3 locations); **Where signups come from** (attributed signups, receipt referrals, campaign links, attributed visits, visit→signup conversion, top referring businesses / campaign refs / UTM sources with visits, signups, verified, paying); recent signups with source; owner-recorded payments by method; plans breakdown; online reconciliation summary; service readiness (DB, BulkSMSNigeria, SMTP, Paystack, Cloudinary, online payments); recent admin actions |
| **Users** | Search by name/phone/email, filter by plan or trial status, **filter by Team & locations usage** (using team / has staff / has locations / no team setup), paginate, "Came from" source column, **Team column** (staff total + active, location count, "Team available" for eligible owners, "team access lapsed" when usage remains after access ends; owners only — staff logins are hidden here) |
| **User detail** | Profile, effective/raw plan, renewal & trial dates, "Signed up via" attribution (receipt referral + business, campaign code, UTM fields, landing path, external referrer), business profile, **Team & locations card** (locked / Pro trial / Business badge, staff seats `used / 5`, locations `used / 3`, active staff, locations table with branch address & phone, staff table with name, login email + AUTO LOGIN badge, role, assigned locations, Active/Disabled status, "Temp password" flag and last login), invoice stats, recent invoices with **branch + issuer attribution**, recent automated reminders, and **manual plan management** (Free/Starter/Pro/Business, monthly/annual, custom days, audit note) |
| **Invoices** | Search across all accounts by number/customer, **branch or issuer**, filter by status, see **branch / issued by** (owner or receptionist), owner, business, totals, balances |
| **Payments** (reconciliation) | Online totals (gross, refunds/reversals, net, estimated platform fees, open flags); **flagged payments needing review** (overpayment, invoice mismatch, invalid payment) with note + "Mark refunded" / "Ignore" (audited, prevents double resolution); all payment/reversal entries across invoices filterable by method (online/cash/transfer/POS/other), type, search (Paystack reference, invoice, customer) with estimated fee per online payment |
| **App installs** (download/install analytics) | Unique device app installs (today / 7d / 30d / all-time), download clicks, download → install conversion rate, native prompt accepted/dismissed + accept rate, installed app launches, install guide opens; 7/30/90-day activity chart + daily breakdown table (WAT); per-platform breakdown (Android, iPhone/iPad, Desktop Chrome/Edge, macOS Safari, other); latest 40 events with where/source, path and linked signed-in user/business; “How these metrics are counted” explainer |
| **Audit log** | Three tabs: **Admin actions** (every manual admin action — who, what, when, before/after values, note), **Money audit** (append-only `AuditLog`: payments, reversals, online credits/reversals, payout account changes, invoice finalize/update/delete/restore, plan order apply, account delete — actor, amount, before → after balances, request id; excludes `team.*` entries) and **Team activity** (`team.location.*` and `team.staff.*` entries — owner/actor linked to the user detail, action filter, target + resulting state or prior state for deletions, including generated login emails) |
| **Webhooks & jobs** | Paystack webhook inbox with status filters (all / failed / processing / processed), attempts, last error and processed time; durable background job queue with pending/processing/done/failed counts, retry attempts, next run, tag/invoice and last error; paginated; silently auto-refreshes every 30s (paused when hidden) |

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
- App install analytics are device-level and privacy-light: the frontend generates a random `ro_device_id` (localStorage) used only to dedupe events and count unique devices; the backend stores no IP address or user agent, strips query strings from paths, and links an event to a user account only when the request carries a valid optional Bearer token.
