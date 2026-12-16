# Prime Stallion Cash Flow Portal (`/cashflow`) — Supabase Setup Guide

The `/login` and `/cashflow` routes are intentionally **omitted** from public navigation, footer, `sitemap.xml`, and `robots.txt`. Access them directly by URL (`/login` or `/cashflow`).

## 1. Create the Supabase Project
1. Sign in to [supabase.com](https://supabase.com) and create a new project in **Singapore (`ap-southeast-1`)**.
2. Open **SQL Editor** and run the full contents of [`supabase/migrations/001_cashflow_schema.sql`](./supabase/migrations/001_cashflow_schema.sql).
   - Creates `user_profiles`, `accounts`, `cf_projects`, `categories`, `transactions`, and immutable `audit_logs`.
   - Enables Row-Level Security (RLS) with zero `anon` permissions.
   - Creates the private `cashflow-receipts` storage bucket (5 MB limit; JPEG, PNG, WebP, PDF).
   - Seeds 19 construction cash flow categories and the `PS-OVERHEAD` cost center.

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
