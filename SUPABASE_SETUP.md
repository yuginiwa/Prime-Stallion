# Prime Stallion Cash Flow Portal (`/cashflow`) — Supabase Setup Guide

The `/login` and `/cashflow` routes are intentionally **omitted** from public navigation, footer, `sitemap.xml`, and `robots.txt`. Access them directly by URL (`/login` or `/cashflow`).

## 1. Create the Supabase Project & Run Migrations
1. Sign in to [supabase.com](https://supabase.com) and create a new project in **Singapore (`ap-southeast-1`)**.
2. Open **SQL Editor** and run [`supabase/migrations/001_cashflow_schema.sql`](./supabase/migrations/001_cashflow_schema.sql) first:
   - Creates `user_profiles`, `accounts`, `cf_projects`, `categories`, `transactions`, and immutable `audit_logs`.
   - Enables Row-Level Security (RLS) with zero `anon` permissions.
   - Creates the private `cashflow-receipts` storage bucket (5 MB limit; JPEG, PNG, WebP, PDF).
   - Seeds 19 construction cash flow categories and the `PS-OVERHEAD` cost center.
3. Then run [`supabase/migrations/002_cashflow_v2_workflows.sql`](./supabase/migrations/002_cashflow_v2_workflows.sql) in **SQL Editor**:
   - Extends `accounts` (`dedicated_project_id`, `custodian`) and `transactions` (`expected_date`, `cleared_date`, idempotent `submission_key`, `replaces_transaction_id`, `is_capital_or_financing`) and backfills `cleared_date = txn_date` on existing cleared entries.
   - Adds `trg_guard_account_archive` to prevent archiving funded accounts or accounts with pending checks/movements.
   - Adds `project_accounts`, `wallet_requests`, `transaction_drafts`, `open_items`, `item_settlements`, `project_change_orders`, `project_memberships`, and atomic settlement RPC `public.cf_allocate_settlement`.
   - Applies strict RLS policies with zero `anon` access.
4. Then run [`supabase/migrations/003_project_soft_delete.sql`](./supabase/migrations/003_project_soft_delete.sql) in **SQL Editor**:
   - Adds non-destructive soft-delete columns (`is_archived`, `archived_at`, `archived_by`, `archive_reason`) to `cf_projects`.
   - Adds `trg_prevent_project_delete` to block permanent `DELETE` of projects forever so removed projects remain recoverable in the database and historical ledger/reports stay intact.
5. Then run [`supabase/migrations/004_estimates_schema.sql`](./supabase/migrations/004_estimates_schema.sql) in **SQL Editor**:
   - Creates the private **Construction Cost Estimator** tables (`est_rate_versions`, `est_estimates`, `est_revisions`, `est_scenarios`, `est_scenario_lines`, `est_events`, `est_files`) strictly separated from `/cashflow` ledger tables.
   - Seeds the earlier reference rates (`Bare ₱22,000`, `Standard ₱27,000 / ₱28,000`, `Elegant ₱33,000`, `Rooftop ₱28,000`) as **inactive examples** until a Pricing Admin publishes approved rates in `/estimates/settings/rates`.
   - Creates the private `estimate-files` storage bucket (5 MB limit) and enforces restricted-lead RLS (`est_can_access_estimate`).
6. Then run [`supabase/migrations/005_quotations_schema.sql`](./supabase/migrations/005_quotations_schema.sql) in **SQL Editor**:
   - Creates the private **Quotation Generator** tables (`qtn_templates`, `qtn_quotations`, `qtn_revisions`, `qtn_lines`, `qtn_milestones`, `qtn_events`, `qtn_files`) with optimistic concurrency (`version_lock`), approval content hashing, immutable delete triggers, restricted-lead RLS (`qtn_can_access_quotation`), and private `quotation-files` storage bucket.
   - Seeds the reusable **Residential New Build** and **External Works** proposal templates.
7. Then run [`supabase/migrations/006_project_management_schema.sql`](./supabase/migrations/006_project_management_schema.sql) in **SQL Editor**:
   - Creates the private **Project Management** tables (`pm_projects`, `pm_memberships`, `pm_tasks`, `pm_daily_reports`, `pm_report_lines`, `pm_issues`, `pm_materials`, `pm_drawings`, `pm_change_orders`, `pm_milestones`, `pm_punch_items`, `pm_client_updates`) linked 1:1 with `cf_projects` without duplicating or altering Cash Flow balances.
   - Adds the atomic `public.pm_verify_report_line` RPC (row-locked quantity verification with over-scope protection), site-level RLS via `public.pm_can_access_project`, and private `pm-files` storage bucket (5 MB limit; JPEG, PNG, WebP, PDF).
8. Then run [`supabase/migrations/007_boq_bom_schema.sql`](./supabase/migrations/007_boq_bom_schema.sql) in **SQL Editor**:
   - Creates the private **BOQ & BOM Generator** tables (`qty_materials_library`, `qty_work_templates`, `qty_sets`, `qty_revisions`, `qty_work_items`, `qty_measurements`, `qty_item_resources`, `qty_supply_snapshots`, `qty_material_requests`, `qty_files`, immutable `qty_audit_events`).
   - Adds the atomic `public.qty_reserve_and_create_request` RPC (idempotent submission key + `FOR UPDATE` stock reservation guard with zero cash or site accomplishment posting), restricted-set RLS via `public.qty_can_access_set`, private `qty-files` storage bucket, and sample materials/trade templates matching the Silang Residence Floor Finishes pilot.
9. Then run [`supabase/migrations/008_cashflow_documents_schema.sql`](./supabase/migrations/008_cashflow_documents_schema.sql) in **SQL Editor**:
   - Adds permanent `TX-000001` entry references (`transactions.entry_ref`), multi-file `transaction_documents` (supporting **Cloudflare R2** + **Supabase legacy fallback**), `transaction_proof_exceptions`, and append-only `document_audit_events`.
   - Adds fine-grained Viewer permissions (`can_view_sensitive_docs`, `can_export_doc_packs`) on `user_profiles`, atomic concurrent sequence & SHA-256 duplicate guard RPC `public.cf_register_transaction_document`, and idempotent legacy receipt backfill keeping existing stored files in place.
10. Then run [`supabase/migrations/009_procurement_schema.sql`](./supabase/migrations/009_procurement_schema.sql) in **SQL Editor**:
    - Creates the private **Procurement Management** tables (`proc_suppliers`, `proc_requests`, `proc_request_lines`, `proc_rfqs`, `proc_offers`, `proc_orders`, `proc_order_lines`, `proc_goods_receipts`, `proc_goods_receipt_lines`, `proc_invoices`, and immutable `proc_audit_events`).
    - Adds atomic mobile receiving RPC `public.proc_post_goods_receipt` (idempotent `submission_key` + over-delivery guard, zero automatic cash or PM accomplishment postings), strict RLS, and illustrative Supplier A/B/C seed entries matching the Silang Residence pilot.
11. Then run [`supabase/migrations/010_inventory_schema.sql`](./supabase/migrations/010_inventory_schema.sql) in **SQL Editor**:
    - Creates the private **Inventory Management** tables (`inv_locations`, `inv_items`, `inv_stock_balances`, `inv_demands`, `inv_reservations`, `inv_movements`, `inv_transfers`, `inv_tools`, `inv_tool_events`, `inv_counts`, and immutable `inv_audit_events`).
    - Adds atomic `FOR UPDATE` row-locked RPCs `public.inv_post_movement` (cutover duplicate guard, idempotent `submission_key`, concurrent last-box lock, direct issue, damaged return hold, shade/pack verification) and `public.inv_checkout_tool` (single-custodian lock & inspection-hold block), and strict zero-`anon` RLS.
12. **Clean Production Start (if you ran earlier migrations with sample seeds):** Run [`supabase/migrations/011_clean_sample_data.sql`](./supabase/migrations/011_clean_sample_data.sql) in **SQL Editor** once to purge all pre-loaded sample/pilot records across Inventory, Procurement, BOQ & BOM, and Cost Estimator and reset numbering sequences to `1` (while preserving `user_profiles`, Cash Flow `categories`, and `PS-OVERHEAD`).
13. Then run [`supabase/migrations/012_payroll_attendance_schema.sql`](./supabase/migrations/012_payroll_attendance_schema.sql) in **SQL Editor**:
    - Creates the private **Payroll & Attendance** tables (`pay_workers`, `pay_worker_rates`, `pay_rule_versions`, `pay_assignments`, `pay_time_events`, `pay_time_segments`, `pay_advances`, `pay_runs`, `pay_statements`, `pay_payments`, `pay_disputes`, and immutable `pay_audit_events`).
    - Adds idempotent offline time-capture RPC `public.pay_record_time_event`, DB-level two-person payroll approval constraint (`approver_id <> preparer_id`), strict zero-`anon` RLS with private employee payslip isolation (`/me/payslips`), and **zero pre-loaded sample data**.
14. Then run [`supabase/migrations/013_daily_reports_schema.sql`](./supabase/migrations/013_daily_reports_schema.sql) in **SQL Editor**:
    - Creates the private **Daily Construction Reports (Site Diary)** tables (`dcr_slots`, `dcr_reports`, `dcr_work_claims`, `dcr_progress_movements`, `dcr_events_actions`, `dcr_evidence`, `dcr_client_releases`, and immutable `dcr_audit_events`).
    - Adds atomic row-locked verification RPC `public.dcr_decide_work_claim` (enforcing idempotent `movement_key`, self-approval block, rework zero-quantity guard, approved-scope ceiling, missing-mapping & pending-photo holds, signed post-acceptance corrections, and automatic `superseded_needs_reissue` flagging on released client updates), strict zero-`anon` RLS, and **zero pre-loaded sample data**.
15. Then run [`supabase/migrations/014_warranty_client_portal_schema.sql`](./supabase/migrations/014_warranty_client_portal_schema.sql) in **SQL Editor**:
    - Creates the private **Warranty, After-Sales & Client Portal** tables (`cp_memberships`, `as_handover_packs`, `as_warranty_components`, `as_cases`, `as_case_issues`, `as_work_orders`, `cp_releases`, `cp_decisions`, `cp_decision_responses`, `cp_payment_proofs`, `cp_messages`, `as_evidence`, and immutable `as_audit_events`).
    - Adds atomic appointment slot reservation RPC `public.as_book_appointment_slot` (preventing double-booking per W07), distinct second-reviewer dispute constraint (W13), strict unit-scoped and billing-grant RLS (`cp_has_unit_access`, `cp_has_billing_access`) with zero `anon` privileges, and **zero pre-loaded sample data**.

## 2. Lock Down Authentication (Invite-Only)
1. In Supabase Dashboard → **Authentication → Providers → Email**:
   - Ensure **Confirm email** is enabled.
2. In **Authentication → Sign In / Providers** (or **User Signups**):
   - **Disable** *"Allow new users to sign up"* so nobody on the internet can register an account.
3. In **Authentication → Multi-Factor**:
   - Enable **TOTP (App Authenticator)** so team members can enroll Google Authenticator / Authy inside `/cashflow/security`.

## 3. Provision Your First Admin Account
1. In Supabase Dashboard → **Authentication → Users**, click **Add user → Create new user** (or **Invite user**) for the CEO / President (e.g., Engr. Annalyn Toledo / Engr. Martin Bajaro).
2. The `on_auth_user_created` trigger automatically creates a `user_profiles` row with role `viewer`.
3. Promote the first owner account to `admin` in **SQL Editor**:
   ```sql
   update public.user_profiles
   set role = 'admin', full_name = 'Engr. Annalyn Toledo'
   where email = 'your-admin-email@example.com';
   ```
4. Optionally add `encoder` (Quantity Surveyor / Site Manager) or `viewer` accounts the same way — once you have an `admin`, role changes and account deactivation can be managed directly inside `/cashflow/admin`.

## 4. Configure Environment Variables
Copy `.env.example` to `.env.local` (already ignored by Git) and fill in your values from **Project Settings → API**:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

Add the exact same variables in **Vercel → Project Settings → Environment Variables** before deploying. Never commit `.env.local` or `SUPABASE_SERVICE_ROLE_KEY` to Git.

## 5. Configure Private Cloudflare R2 Storage (Recommended for Cash Flow Receipts)
Cash Flow Receipts automatically use **Cloudflare R2** (`10 GB` free storage, `1M` uploads / `10M` reads, `\$0` egress forever, 60-second presigned URLs) whenever the 4 variables below are set — and gracefully keep reading any legacy receipts stored in Supabase `cashflow-receipts` without moving files:

1. In Cloudflare Dashboard → **R2 Object Storage**, create a **private** bucket (e.g., `prime-stallion-receipts`) in the **Asia-Pacific (`APAC`)** region. Leave Public Development URL and Custom Domain **disabled**.
2. Go to **R2 → Manage R2 API Tokens → Create API Token**, grant **Object Read & Write** scoped ONLY to your `prime-stallion-receipts` bucket, and copy the Account ID, Access Key ID, and Secret Access Key.
3. Add these server-only environment variables in `.env.local` and **Vercel → Project Settings → Environment Variables** (NEVER prefix with `NEXT_PUBLIC_`):

```bash
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
R2_BUCKET_NAME=prime-stallion-receipts
```

*(If these 4 variables are omitted, Cash Flow Receipts automatically fall back to your existing private Supabase `cashflow-receipts` bucket.)*
