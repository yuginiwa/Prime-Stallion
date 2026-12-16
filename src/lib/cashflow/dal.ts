import 'server-only';
import type {
  AccountRow,
  AuditLogRow,
  CategoryRow,
  ProjectRow,
  TransactionRow,
  UserProfile,
} from '@/domain/cashflow';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireCashflowSession } from './auth';

export type CashflowDataset = {
  accounts: AccountRow[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  todayIso: string;
};

export function getManilaTodayIso(): string {
  // Format YYYY-MM-DD in Asia/Manila timezone so PHP business dates align with Cavite operations
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export async function getCashflowDataset(nextPath = '/cashflow'): Promise<CashflowDataset> {
  await requireCashflowSession({ nextPath });
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      accounts: [],
      projects: [],
      categories: [],
      transactions: [],
      todayIso: getManilaTodayIso(),
    };
  }

  const [accountsRes, projectsRes, categoriesRes, txnsRes] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, name, account_type, account_last4, opening_balance_cents, opening_date, is_archived, created_at')
      .order('is_archived', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('cf_projects')
      .select(
        'id, code, name, portfolio_slug, client_name, location, project_type, status, contract_amount_cents, budget_cents, retention_pct, start_date, target_end_date',
      )
      .order('status', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('categories')
      .select('id, name, kind, cost_group, is_active, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('transactions')
      .select(
        'id, txn_date, due_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, created_by, voided_by, voided_at, created_at',
      )
      .order('txn_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000),
  ]);

  return {
    accounts: (accountsRes.data ?? []) as AccountRow[],
    projects: ((projectsRes.data ?? []) as ProjectRow[]).map((p) => ({
      ...p,
      retention_pct: Number(p.retention_pct ?? 0),
    })),
    categories: (categoriesRes.data ?? []) as CategoryRow[],
    transactions: (txnsRes.data ?? []) as TransactionRow[],
    todayIso: getManilaTodayIso(),
  };
}

export async function getAdminData(): Promise<{
  profiles: UserProfile[];
  auditLogs: AuditLogRow[];
}> {
  await requireCashflowSession({ roles: ['admin'], nextPath: '/cashflow/admin' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { profiles: [], auditLogs: [] };

  const [profilesRes, auditRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('id, full_name, email, role, is_active, created_at')
      .order('created_at', { ascending: true }),
    supabase
      .from('audit_logs')
      .select('id, actor_id, action, entity_table, entity_id, before_data, after_data, ip_address, created_at')
      .order('created_at', { ascending: false })
      .limit(250),
  ]);

  return {
    profiles: (profilesRes.data ?? []) as UserProfile[],
    auditLogs: (auditRes.data ?? []) as AuditLogRow[],
  };
}
