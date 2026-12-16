# Prime Stallion Cash Flow Monitoring System — Complete Documentation

**System:** Prime Stallion Finance & Cash Flow Portal (`/cashflow`)  
**Company:** Prime Stallion Construction and Development Inc.  
**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Supabase (PostgreSQL + Auth + Private Storage) · Zod  
**Access Model:** Hidden direct-URL `/login` → Authenticated RBAC `/cashflow` (Zero public navigation links)

---

## 1. System Overview & Core Principles

The Cash Flow Monitoring System is a private, internal construction accounting and liquidity console embedded directly inside the Prime Stallion Next.js website while remaining **completely invisible to public website visitors and search engines**.

### Core Design Principles
1. **Direct-URL Isolation**: Neither `/login` nor `/cashflow` is linked in the public header, mobile menu, footer, `sitemap.xml`, or `robots.txt`. Access requires typing `/login` or `/cashflow` directly in the browser address bar.
2. **Exact Integer-Centavo Precision**: Every Philippine Peso (`₱`) amount is parsed using `BigInt` math and stored in PostgreSQL as integer **centavos** (`BIGINT`, where `100` = `₱1.00`), preventing floating-point rounding drift up to `₱90,000,000,000.00`.
3. **Construction-Native Cash Accounting**: Built specifically for residential design-build, renovations, commercial fit-outs, civil works, and landscaping — supporting multiple funding accounts (Bank, GCash, Site Petty Cash, Retention Escrow), per-project cost centers, retention tracking, Post-Dated Checks (PDCs), scheduled progress billings, and 30/60-day cash runway forecasting.
4. **Immutable Financial Accountability**: Recorded transactions can **never be hard-deleted** (enforced by a PostgreSQL trigger). Errors are corrected by **Admin Voiding** with a mandatory reason, and every create, clear, void, export, and role change is permanently logged in an append-only `audit_logs` table.
5. **Defense-in-Depth Security**: Protected simultaneously at four layers — Next.js 16 `src/proxy.ts` boundary, Server-Only Data Access Layer (`import 'server-only'`), Supabase Auth (`HttpOnly` cookies + optional TOTP 2FA), and PostgreSQL Row-Level Security (RLS).

---

## 2. Route Inventory & Access Matrix

### Application Routes (Dynamic SSR — Never Cached, Never Indexed)
| Route | Purpose | Required Auth / Role | In Public Nav / Sitemap? |
|---|---|---|---|
| `/login` | Invite-only email/password sign-in + TOTP 2FA challenge | Public (direct URL only; redirects to `/cashflow` if already signed in) | **No** |
| `/cashflow` | Cash Overview: 4 KPIs (`Available cash`, `Due to pay`, `Expected collections`, `Projected`), shortfall alert banner, daily cash forecast (`7d`/`30d`/`60d`), Needs Attention with overdue reschedule, Project strip, plus Monthly Trend & Cost Groups | Active `admin`, `encoder`, or `viewer` | **No** |
| `/cashflow/transactions` | Full ledger, multi-facet filters (incl. `?account=`), 3-step guided Record Entry drawer (shortcuts, drafts, balance preview, open-item settlements), Confirm Clearing Date modal & Admin Void modal | Read: All roles · Create/Clear own pending: `admin`, `encoder` · Void: `admin` | **No** |
| `/cashflow/projects` | Portfolio of projects showing approved contract, client payments (excl. owner capital), committed cost budget, dedicated site cash on hand, and workspace links | Read: All roles · Create project: `admin`, `encoder` · Change status: `admin` | **No** |
| `/cashflow/projects/new` | 3-step guided New Project & Accounts wizard (`1 Project details` → `2 Accounts & wallets` → `3 Review`), shared bank defaults, Admin `₱0.00` site wallet or Encoder Wallet Setup Request | `admin`, `encoder` | **No** |
| `/cashflow/projects/[id]` | Dedicated Project Workspace: 4 KPIs (`Client payments`, `Expenses paid`, `Net project cash flow`, `Site cash on hand`), Contract breakdown & Cost budget segmented bars, retention release, Open items with partial settlements, and project ledger | Read: All roles · Post / Create open item / Reschedule: `admin`, `encoder` · Release retention: `admin` | **No** |
| `/cashflow/accounts` | Company shared accounts, dedicated site wallets & custodians, Wallet Setup Requests approval queue, archive guard with unresolved-item link | Read: All roles · Create/Archive/Approve wallet requests: `admin` | **No** |
| `/cashflow/reports` | Clearing-date Cash Flow Statement (`cleared_date` basis), separate Internal Transfers reconciliation table, A4 print-to-PDF layout & matching Cleared CSV export (`?scope=cleared`) | Active `admin`, `encoder`, or `viewer` | **No** |
| `/cashflow/security` | Self-service Authenticator App (TOTP 2FA) QR enrollment & password updates | Active `admin`, `encoder`, or `viewer` | **No** |
| `/cashflow/admin` | Team member role/activation management & Immutable Audit Trail viewer | **`admin` only** (other roles redirected to `/cashflow`) | **No** |

### Secured API Endpoints
| Endpoint | Method | Purpose | Unauthenticated Response |
|---|---|---|---|
| `/api/cashflow/export` | `GET` | Downloads formula-safe CSV (`?from=&to=&project=&scope=cleared`) with Entry/Cleared/Due/Expected dates and separated Inflow/Outflow/Transfer columns; audits `export` | `401 Unauthorized` JSON |
| `/api/cashflow/receipts/[id]` | `GET` | Validates session & RLS, generates a **60-second signed URL** from private storage, and issues `307` redirect | `401 Unauthorized` JSON |

---

## 3. End-to-End System Flows

### 3.1 Authentication, Proxy & 2FA Sequence
Every request to `/login`, `/cashflow/*`, or `/api/cashflow/*` passes through Next.js 16 `src/proxy.ts` first, and every protected page/action re-verifies identity directly against Supabase Auth inside the Server-Only Data Access Layer (`src/lib/cashflow/auth.ts`).

```mermaid
sequenceDiagram
    actor User
    participant Proxy as Next.js 16 Proxy (src/proxy.ts)
    participant Login as /login Server Action
    participant DAL as Server-Only DAL (auth.ts)
    participant Auth as Supabase Auth
    participant DB as PostgreSQL (RLS)

    User->>Proxy: GET /cashflow (unauthenticated)
    Proxy-->>User: 307 Redirect -> /login?next=/cashflow (+ noindex, no-store, DENY)

    User->>Login: POST email + password (+ hidden next)
    Login->>Login: Validate Zod schema & check 15-min IP+email rate limit
    Login->>Auth: signInWithPassword()
    Auth-->>Login: Session tokens (or failure -> increment limiter, generic error)
    Login->>DB: Check user_profiles.is_active = true
    alt TOTP 2FA Enrolled (aal1 -> aal2 needed)
        Login-->>User: Render 6-digit Authenticator Code form
        User->>Login: Submit 6-digit TOTP code
        Login->>Auth: mfa.challengeAndVerify()
    end
    Login-->>User: Set HttpOnly Secure SameSite=Lax cookies -> Redirect sanitizeNextPath(next)

    User->>Proxy: GET /cashflow (with HttpOnly cookie)
    Proxy->>Auth: Refresh token if needed & verify user
    Proxy->>DAL: Forward to /cashflow Server Component
    DAL->>Auth: auth.getUser() + getAuthenticatorAssuranceLevel()
    DAL->>DB: Load user_profiles + cashflow tables (RLS enforced)
    DB-->>User: Render Cash Flow Console (Cache-Control: private, no-store)
```

### 3.2 Transaction Lifecycle & Audit State Machine
Transactions follow strict accounting states so bank balances stay accurate while upcoming billings and PDCs drive cash runway forecasts.

```mermaid
stateDiagram-v2
    [*] --> Cleared: Record Entry (Cleared)\n[Admin / Encoder]
    [*] --> Pending: Record Entry (Pending Billing or PDC)\n[Admin / Encoder]

    Pending --> Cleared: Mark Cleared\n[Admin, or Encoder on own entry]\nLogs action = 'clear'
    Pending --> Void: Void Entry + Mandatory Reason\n[Admin Only]\nLogs action = 'void'
    Cleared --> Void: Void Entry + Mandatory Reason\n[Admin Only]\nLogs action = 'void'

    note right of Cleared
        Affects live Account Balance,
        Project Collected/Spent,
        KPIs & Monthly Statements.
    end note

    note right of Pending
        Excluded from Liquid Cash.
        Included in 30/60-Day Forecast
        & Upcoming Due Alerts.
    end note

    note right of Void
        Excluded from all totals.
        Hard DELETE is blocked by
        PostgreSQL trigger forever.
    end note
```

### 3.3 Private Receipt Upload & Viewing Flow
```mermaid
flowchart LR
    File["User attaches receipt\n(JPEG, PNG, WebP, or PDF <= 5 MB)"] --> Action["Server Action:\ncreateTransactionAction()"]
    Action --> Check["Verify Role (admin/encoder),\nMIME Type & Size <= 5 MB"]
    Check --> Upload["Upload with UUID filename to\nprivate bucket: cashflow-receipts"]
    Upload --> Save["Store object key in\ntransactions.receipt_path"]
    Save --> Click["Authorized user clicks\n'Receipt ↗' in Ledger"]
    Click --> Route["GET /api/cashflow/receipts/[id]\nVerify session + AAL2 + RLS"]
    Route --> Sign["Generate 60-second\nTemporary Signed URL"]
    Sign --> View["307 Redirect (no-store, no-referrer)\nView or download receipt"]
```

---

## 4. Layout & User Interface Structure

### 4.1 Complete Chrome Isolation
When the browser path is `/login` or starts with `/cashflow`, `SiteChrome.tsx` suppresses the public marketing `<header>` and `<footer>` entirely. This ensures:
- Zero marketing distractions during financial reconciliation.
- Zero accidental links between public visitor UI and private accounting tools.

### 4.2 Visual Design Tokens (Aligned with Prime Stallion Brand)
- **Top Finance Navigation Bar**: Deep Obsidian (`#111210`) sticky bar (`68px` min-height) with clipped metallic horse emblem, `PRIME STALLION / CASH FLOW MONITOR` lockup, pill-highlighted active route tabs, user name + role/2FA status pill, and **Sign Out** button.
- **Workspace Canvas**: Warm Architectural Paper (`#f7f6f2`) with crisp `#ffffff` data cards, `#d6d4cb` borders, tabular monospace numbers (`font-variant-numeric: tabular-nums`), and semantic finance indicators:
  - Inflows / Positive Net: Forest Green (`#146c43` on `#e6f4ec` badge)
  - Outflows / Overdue / Budget Warning: Deep Crimson (`#b42318` on `#fdecec` badge)
  - Transfers: Slate Blue (`#1d3b66` on `#edf1f7` badge)
  - Pending / Forecast: Warm Amber (`#7a4f01` on `#fef3d6` badge)
  - Primary Action Buttons: Prime Gold (`#dfbd77`) with Obsidian ink (`#111210`)
- **Responsive Breakpoints**:
  - Desktop (`> 1120px`): 5-column KPI grid, 2-column split (Chart 1.45fr + Alerts/Breakdown 1fr), horizontal tables.
  - Tablet (`<= 1120px`): 3-column KPI grid, stacked 1-column chart/alerts panels.
  - Phone (`<= 720px` / `<= 480px` / `320px`): 2-column → 1-column KPIs, horizontally scrollable data tables, full-width slide-over entry drawer, zero horizontal page overflow.
- **Print Layout (`@media print`)**: Automatically hides top navigation, filter controls, and action buttons; reveals a formal branded company header (`Prime Stallion Construction and Development Inc.`, date range, preparer, `CONFIDENTIAL`) formatted cleanly for A4 PDF export.

### 4.3 Screen-by-Screen Layout Map
1. **`/login` (Hidden Sign-In Card)**
   - Centered dark card (`max-width: 440px`) on an obsidian radial backdrop.
   - Displays `PRIME STALLION / FINANCE & CASH FLOW PORTAL`, *"Restricted Internal Access"*, Email & Password inputs (with Show/Hide toggle), Sign In CTA, and subtle *"Invite-only access · Protected by RLS & Audit Log"* footer with a link back to the public site.
   - Automatically transitions to a centered 6-digit numeric TOTP input if the signing-in user has 2FA enabled.
2. **`/cashflow` (Executive Overview)**
   - **Header Row**: Title, Manila date/active cost-center count, `+ Record Entry` (Gold) and `Print / Export Statement` (Outline).
   - **Row 1 — 5 KPI Cards**: Total Liquid Cash (dark emphasis card), Month Inflow, Month Outflow, Month Net Cash Flow, 30-Day Projected Cash (with 60-day runway note).
   - **Row 2 — 2-Column Analytics**:
     - Left: Interactive SVG Monthly Cash Trend (6 historical months + 2 dashed forecast months) with click-to-inspect monthly summary bar.
     - Right: Upcoming Billings & Payables list (overdue items highlighted in soft red) + Cleared Outflow Breakdown progress bars (`Direct Construction Costs`, `Operating Overhead`, `Taxes & Gov Remittances`).
   - **Row 3 — Active Accounts & Wallets**: Auto-fill grid showing live balance and pending net delta per Bank / GCash / Site Cash wallet.
   - **Row 4 — Recent Ledger Entries**: Last 8 non-voided transactions with quick link to the full ledger.
3. **`/cashflow/transactions` (Transactions Ledger)**
   - **Header Row**: Live filtered summary (entry count, filtered Inflow, Outflow, Net), `+ Record Entry`, `Download CSV`.
   - **Filter Toolbar**: Free-text search (description, supplier, OR#, project, category) + dropdowns for Type, Status, Project, and Account.
   - **Ledger Table**: Date/Due Date, Type badge, Project & Category, Description/Counterparty/Ref, Account/Payment Method, Status badge, right-aligned PHP Amount, and row Actions (`Receipt ↗`, `Mark Cleared`, Admin `Void`).
   - **Slide-Over Drawer (`+ Record Entry`)**: 3-way toggle (`Outflow` / `Inflow` / `Transfer`), dynamic fields (switches between Category+Project vs. Destination Account for transfers), PHP amount input, Status (`Cleared` / `Pending`), Date & optional PDC Due Date, Payment Method, Counterparty, Reference #, Description, and Private Receipt file input.
   - **Void Modal (Admin Only)**: Explains non-destructive voiding and requires a minimum 3-character `void_reason`.
4. **`/cashflow/projects` (Project Cash Positions)**
   - Collapsible `+ New Project / Cost Center` form (`code`, `name`, `client_name`, `location`, `project_type`, `status`, `contract_amount`, `budget`, `retention_pct`, `start_date`).
   - Table displaying Contract Value (with calculated retention amount), Collected (`%`), Spent (with pending outflow note), Net Cash Position, visual Budget Burn progress bar (turns crimson above 90%), Admin inline status selector, and click-through link (`N entries ↗`) to pre-filtered ledger.
5. **`/cashflow/accounts` (Accounts & Fund Wallets)**
   - Combined active balance header, `Record Transfer ↗` shortcut, and Admin `+ Add Account` form (captures optional last 4 digits only — never full account numbers!).
   - Account table with Opening Date, Opening Balance, Current Cleared Balance, Pending Net, and Admin Archive/Restore toggle.
6. **`/cashflow/reports` (Cash Flow Statement & Exports)**
   - Period filter bar (`From Date`, `To Date`, `Project Scope`), `Download CSV`, and `Print / Save as PDF`.
   - 3 Period Summary KPIs (Cleared Inflows, Cleared Outflows, Net Cash Movement), Cost Group Summary table, and Detailed Statement Entries table.
7. **`/cashflow/security` (Account Security & 2FA)**
   - Left panel: Active Authenticator App factors, `+ Enroll Authenticator App` flow (renders live TOTP QR code + manual backup secret + 6-digit verification), and factor removal.
   - Right panel: Strong Password update form (minimum 12 characters).
8. **`/cashflow/admin` (Admin & Immutable Audit Trail)**
   - Top panel: Authorized Team Access table allowing Admins to switch roles (`admin` / `encoder` / `viewer`) or deactivate former staff (self-demotion/self-deactivation is blocked).
   - Bottom panel: Last 250 immutable audit log entries (UTC timestamp, actor name, color-coded action badge, target table/ID, and JSON snapshot).

---

## 5. Financial Calculation Engine & Formulas (v2)

All financial calculations live in pure TypeScript inside [src/domain/cashflow.ts](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/src/domain/cashflow.ts) and are covered by automated acceptance tests **A01–A14** in [tests/cashflow.spec.ts](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/tests/cashflow.spec.ts):

- **Distinct Manila Calendar Dates (`Asia/Manila`)**:
  - `txn_date` (entry/transaction date), `due_date` (contractual due date), `expected_date` (revised expected collection/payment date), and `cleared_date` (actual clearing date).
  - Cleared balances, monthly trends, statement reports, and cleared CSV exports strictly group by `cleared_date || txn_date` (A09, A13). Pending checks never auto-clear when their due date arrives.
- **Account Cleared Balance & Archive Guard (A03, A04, A09, A11)**:
  `opening_balance_cents + Σ(cleared inflows) − Σ(cleared outflows) − Σ(cleared outgoing transfers) + Σ(cleared incoming transfers)` through the reporting date.
  - Archiving is blocked at both the server action and PostgreSQL trigger (`trg_guard_account_archive`) whenever `balanceCents ≠ 0` or `pendingCount > 0`.
- **Available Cash & Daily Forecast (`7d` / `30d` / `60d`, A01, A02, A05)**:
  - Starts from current cleared unrestricted cash (`account_type ≠ 'retention'`), carrying each day's closing balance into the next day (`today` through `today + 6` inclusive for 7d).
  - Overdue receivables without a revised `expected_date` are **excluded from the base forecast** and surfaced separately in `Needs attention` with `Follow up ›` rescheduling (preserving the original contractual `due_date`).
  - Overdue payables remain due immediately (`today`) unless rescheduled.
  - Transfers between unrestricted company accounts cancel in the consolidated total and are never counted as revenue or project expense.
  - Surfaces the first negative day, lowest projected balance, exact shortfall gap to reach `₱0`, and next expected collection after the shortfall.
- **Open Items, Partial Settlements & Retention Release (A05, A07, A08, A10)**:
  - Open items (`open_items`) track derived state (`Open`, `Partially paid`, `Settled`) from linked cleared settlements (`item_settlements`), allocated atomically via `cf_allocate_settlement` (`SELECT ... FOR UPDATE`).
  - Voiding a settlement transaction automatically reverses its allocation and restores the remaining unpaid balance.
  - Releasing retention shifts the released amount from `retentionOutstandingCents` to `outstandingCollectibleCents` without changing cleared cash or `remainingToBillCents`.
- **Project Measures (A06, A07, A08, A14)**:
  - **Approved Contract / Budget**: base value + approved `project_change_orders`.
  - **Collection %**: `Client collections (excluding owner capital & financing) ÷ approved contract × 100` (rounded to 1 decimal; `Not set` when contract is 0).
  - **Committed Budget Usage %**: `(Paid expenses + unpaid approved commitments/bills) ÷ approved budget × 100` (rounded to 1 decimal; `Not set` when budget is 0; negative uncommitted budget preserved to expose overruns).
  - **Remaining to Bill**: `Approved contract − (Applied client receipts + Billed due + Retention held)`.
  - **Site Cash on Hand**: Cleared balance of **dedicated site wallets only** (`dedicated_project_id = project.id`); never assigns the shared company bank balance to a project.
  - **Net Project Cash Flow**: Cleared operating inflows minus cleared project outflows (never labeled profit).

### Pre-Seeded Construction Chart of Accounts (19 Categories)
| Cost Group | Kind | Seeded Categories |
|---|---|---|
| **Project & Operating Inflows (`revenue`)** | `inflow` | Client Downpayment · Progress Billing · Change Order / Variation · Retention Release · Owner Capital Injection · Other Inflow |
| **Direct Construction Costs (`direct_project`)** | `outflow` | Materials & Hardware · Site Labor & Payroll · Subcontractor Progress Payment · Equipment Rental & Fuel · Delivery & Hauling · Permits, HOA Bonds & Plans |
| **Operating Overhead (`overhead`)** | `outflow` | Admin & Engineering Salaries · Office Rent & Utilities · Tools & Equipment Purchase · Marketing & Site Visits · Professional & Accounting Fees |
| **Taxes & Gov Remittances (`tax_gov`)** | `outflow` | BIR Taxes & Filings · SSS / PhilHealth / Pag-IBIG |

---

## 6. Database Schema & RLS Security Model

```mermaid
erDiagram
    user_profiles ||--o{ transactions : "created_by / voided_by"
    user_profiles ||--o{ audit_logs : "actor_id"
    accounts ||--o{ transactions : "account_id / counterpart"
    cf_projects ||--o{ transactions : "project_id"
    categories ||--o{ transactions : "category_id"

    user_profiles {
        uuid id PK
        text full_name
        text email UK
        text role "admin | encoder | viewer"
        boolean is_active
    }
    accounts {
        uuid id PK
        text name UK
        text account_type "bank | ewallet | cash | retention"
        text account_last4
        bigint opening_balance_cents
        date opening_date
        boolean is_archived
    }
    cf_projects {
        uuid id PK
        text code UK
        text name
        text project_type
        text status "active | completed | on_hold"
        bigint contract_amount_cents
        bigint budget_cents
        numeric retention_pct
    }
    categories {
        uuid id PK
        text name
        text kind "inflow | outflow"
        text cost_group
        boolean is_active
    }
    transactions {
        uuid id PK
        date txn_date
        date due_date
        text txn_type "inflow | outflow | transfer"
        text status "cleared | pending | void"
        bigint amount_cents
        uuid account_id FK
        uuid counterpart_account_id FK
        uuid project_id FK
        uuid category_id FK
        text payment_method
        text reference_no
        text counterparty
        text description
        text receipt_path
        text void_reason
    }
    audit_logs {
        bigint id PK
        uuid actor_id FK
        text action
        text entity_table
        text entity_id
        jsonb before_data
        jsonb after_data
        timestamptz created_at
    }
```

### Database-Level Integrity & Triggers ([001_cashflow_schema.sql](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/supabase/migrations/001_cashflow_schema.sql) & [002_cashflow_v2_workflows.sql](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/supabase/migrations/002_cashflow_v2_workflows.sql))
- `chk_transfer_counterpart`: Guarantees transfers always specify two distinct accounts and no category, while inflows/outflows always specify a category and no counterpart account.
- `chk_void_reason`: Enforces a non-empty reason (≥ 3 chars) whenever `status = 'void'`.
- `trg_prevent_txn_delete`: Raises a PostgreSQL exception on any `DELETE` attempt against `transactions`.
- `trg_prevent_project_delete` ([003_project_soft_delete.sql](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/supabase/migrations/003_project_soft_delete.sql)): Blocks permanent `DELETE` on `cf_projects` forever; Admins hide projects via soft-delete (`is_archived = true`), keeping historical transactions/reports intact and allowing one-click **Restore** (via `Projects → Show removed`) or direct SQL recovery.
- `trg_guard_account_archive`: Blocks archiving any account with a non-zero cleared balance or unresolved pending movements (A11).
- `idx_transactions_submission_key_unique`: Partial unique index per user ensuring retried submissions with the same `submission_key` never duplicate ledger rows (A10, A14).
- `cf_allocate_settlement(...)`: Transactional PostgreSQL RPC with row locking (`FOR UPDATE`) to validate authorization, direction, remaining open balance, and unallocated payment amount in one atomic operation (A05).
- `project_accounts`, `wallet_requests`, `transaction_drafts`, `open_items`, `item_settlements`, `project_change_orders`, and `project_memberships`: v2 tables protected with full RLS and zero `anon` permissions.
- `trg_audit_transactions`: Automatically writes `create`, `clear`, `void`, or `update` rows with `before_data` / `after_data` JSONB snapshots into `audit_logs`.
- `on_auth_user_created`: Mirrors invited Supabase Auth users into `user_profiles` with safe default role `viewer`.

### Role-Based Access Control (Enforced in Both DAL & Postgres RLS)
| Action | `anon` (Public) | `viewer` | `encoder` | `admin` |
|---|---|---|---|---|
| Read dashboards, projects, accounts, ledger, reports | Denied | Allowed | Allowed | Allowed |
| View private receipts (60s signed URL) & export CSV | Denied (`401`) | Allowed | Allowed | Allowed |
| Create transactions (`cleared` or `pending`) & upload receipts | Denied | Denied | Allowed | Allowed |
| Mark `pending` transaction as `cleared` | Denied | Denied | Own entries | All entries |
| Create new project / cost center | Denied | Denied | Allowed | Allowed |
| Void transactions (with reason) | Denied | Denied | Denied | Allowed |
| Create / archive accounts or change project status | Denied | Denied | Denied | Allowed |
| View Audit Log & manage user roles / active status | Denied | Denied | Denied | Allowed |

---

## 7. Security Controls Summary

| Threat | Implemented Defense |
|---|---|
| **Unauthorized URL Access** | `src/proxy.ts` redirects unauthenticated `/cashflow/*` to `/login` and returns `401` on `/api/cashflow/*`; fails closed even if env vars are missing. |
| **Search Engine Indexing / Caching** | `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` + `Cache-Control: private, no-store, max-age=0` on `/login`, `/cashflow/*`, and `/api/cashflow/*`. |
| **Hidden URL Leakage via Referer** | `Referrer-Policy: no-referrer` on all `/login` and `/cashflow` responses; omitted from `robots.txt` and `sitemap.xml`. |
| **Brute-Force Password Guessing** | Sliding-window rate limiter (`src/lib/cashflow/rate-limit.ts`: 5 failures per 15 minutes per IP + email) + Supabase Auth rate limits + generic `"Invalid email or password."` error. |
| **Token Theft (XSS) & Clickjacking** | `HttpOnly`, `Secure`, `SameSite=Lax` SSR cookies (zero `localStorage` tokens) + `X-Frame-Options: DENY`. |
| **Account Takeover** | Invite-only user creation (public signups disabled) + self-service Authenticator App TOTP 2FA (`aal2` enforced server-side when enrolled). |
| **Open Redirect Phishing** | `sanitizeNextPath()` rejects any `?next=` outside `^/cashflow(?:\/[a-zA-Z0-9_-]+)*$`. |
| **CSV Formula Injection** | `escapeCsvCell()` prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`. |
| **Secret Exposure in Public Repo** | `.env.local` is strictly Git-ignored (`.env*`), and `SUPABASE_SERVICE_ROLE_KEY` is never exposed to client bundles. |

---

## 8. Prime Stallion Team Operating Guide (SOP)

### Day-1 Setup Checklist (Admin — Engr. Annalyn Toledo / Engr. Martin Bajaro)
1. Apply [001_cashflow_schema.sql](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/supabase/migrations/001_cashflow_schema.sql) in Supabase SQL Editor and disable public signups per [SUPABASE_SETUP.md](file:///c:/Users/Carl/Documents/Prime%20Stallion/prime-stallion-website/SUPABASE_SETUP.md).
2. Type `/login` in the browser and sign in with your provisioned Admin email and password.
3. Open **Security** (`/cashflow/security`) and enroll your **Authenticator App (2FA)** immediately.
4. Open **Accounts** (`/cashflow/accounts`) and create your active wallets (e.g., *BDO Corporate*, *BPI Operations*, *GCash Operations*, *Site Petty Cash*) with accurate opening balances and opening dates.
5. Open **Projects** (`/cashflow/projects`) and add active jobs (e.g., *Avida Settings Nuvali*, *Amaia Series Nuvali*, *Carmona Estates*) with contract amounts, cost budgets, and retention percentages (`PS-OVERHEAD` is already pre-seeded).

### Recommended Team Cadence
- **Daily (`encoder` / `admin`)**: Record material purchases, site disbursements, and client collections in **Transactions → + Record Entry**, attaching a photo/PDF of the Official Receipt or Voucher. Record issued PDCs and upcoming client progress billings with status **Pending** + **Due Date**.
- **Weekly (`admin`)**: Review **Overview → Upcoming Billings & Payables**, check the **30-Day Projected Cash** card before Friday site payroll, mark cleared checks/billings via **Mark Cleared**, and verify site petty cash replenishments were logged as **Transfers** (not expenses).
- **Monthly (`admin` / `viewer`)**: Open **Reports**, select the month's date range, export CSV for accounting/BIR filing, print the A4 PDF Monthly Cash Flow Statement for leadership review, and spot-check **Admin & Audit** for any voided entries.

---

## 9. Codebase Reference & Verification

### Key Files
- **Database & Setup**: `supabase/migrations/001_cashflow_schema.sql`, `supabase/migrations/002_cashflow_v2_workflows.sql`, `supabase/migrations/003_project_soft_delete.sql`, `SUPABASE_SETUP.md`, `.env.example`
- **Domain & Validation**: `src/domain/cashflow.ts`
- **Security & Data Access**: `src/proxy.ts`, `next.config.ts`, `src/lib/supabase/{config,server,client}.ts`, `src/lib/cashflow/{auth,dal,rate-limit}.ts`
- **Hidden Auth**: `src/app/login/{page.tsx,LoginForm.tsx,actions.ts,login.module.css}`
- **Cash Flow Portal**: `src/app/cashflow/{layout.tsx,page.tsx,OverviewClient.tsx,DailyForecastChart.tsx,RecordEntryDrawer.tsx,actions.ts,CashflowShell.tsx,CashflowChart.tsx,cashflow.module.css}`, plus `transactions/`, `projects/` (including `projects/new/` and `projects/[id]/`), `accounts/`, `reports/`, `security/`, and `admin/`
- **Secured APIs**: `src/app/api/cashflow/export/route.ts`, `src/app/api/cashflow/receipts/[id]/route.ts`
- **Automated Tests**: `tests/cashflow.spec.ts` (route isolation, auth/headers, WCAG A/AA, and Acceptance Tests A01–A14)

### Verification Commands
```bash
npm run lint        # ESLint check
npm run typecheck   # Next.js 16 route types + TypeScript strict check
npm run build       # Production build (verifies proxy.ts, SSG, and dynamic SSR routes)
npm run test:e2e    # Playwright security, domain math, hidden-route, and WCAG A/AA tests
```

### Quick Troubleshooting
- **Locked out after 5 wrong passwords**: Wait 15 minutes for the automatic sliding-window cooldown to expire (or confirm the email/password in Supabase Auth).
- **Signed in, but redirected back to `/login`**: Verify the user has a row in `public.user_profiles` with `is_active = true`.
- **"Setup required" notice on `/login`**: Confirm `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set in `.env.local` (local) or Vercel Project Settings (production), then restart/redeploy.
- **Cannot see `Admin & Audit` tab**: Only users with `user_profiles.role = 'admin'` see and can access `/cashflow/admin`.
