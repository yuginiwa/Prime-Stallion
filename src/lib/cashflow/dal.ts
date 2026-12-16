import 'server-only';
import type {
  AccountRow,
  AuditLogRow,
  CategoryRow,
  ChangeOrderRow,
  ItemSettlementRow,
  OpenItemRow,
  ProjectAccountRow,
  ProjectRow,
  TransactionDraftRow,
  TransactionRow,
  UserProfile,
  WalletRequestRow,
} from '@/domain/cashflow';
import type {
  DocStorageProvider,
  TransactionDocumentRow,
  TransactionProofExceptionRow,
} from '@/domain/cashflow-documents';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireCashflowSession } from './auth';
import { getActiveStorageProvider } from './storage';

export type CashflowDataset = {
  accounts: AccountRow[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  transactions: TransactionRow[];
  documents: TransactionDocumentRow[];
  proofExceptions: TransactionProofExceptionRow[];
  projectAccounts: ProjectAccountRow[];
  walletRequests: WalletRequestRow[];
  drafts: TransactionDraftRow[];
  openItems: OpenItemRow[];
  settlements: ItemSettlementRow[];
  changeOrders: ChangeOrderRow[];
  todayIso: string;
  v2SchemaReady: boolean;
  documentsSchemaReady: boolean;
  activeStorageProvider: DocStorageProvider;
};

export function getManilaTodayIso(): string {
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
  const session = await requireCashflowSession({ nextPath });
  const supabase = await createSupabaseServerClient();
  const empty: CashflowDataset = {
    accounts: [],
    projects: [],
    categories: [],
    transactions: [],
    documents: [],
    proofExceptions: [],
    projectAccounts: [],
    walletRequests: [],
    drafts: [],
    openItems: [],
    settlements: [],
    changeOrders: [],
    todayIso: getManilaTodayIso(),
    v2SchemaReady: false,
    documentsSchemaReady: false,
    activeStorageProvider: getActiveStorageProvider(),
  };
  if (!supabase) return empty;

  // Query core v1+v2+documents tables in parallel; fall back cleanly if migrations 002/008 aren't applied yet
  const [
    accountsV2Res,
    projectsRes,
    categoriesRes,
    txnsV2Res,
    docsRes,
    excRes,
    projectAccountsRes,
    walletRequestsRes,
    draftsRes,
    openItemsRes,
    settlementsRes,
    changeOrdersRes,
  ] = await Promise.all([
    supabase
      .from('accounts')
      .select(
        'id, name, account_type, account_last4, opening_balance_cents, opening_date, is_archived, dedicated_project_id, custodian, created_at',
      )
      .order('is_archived', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('cf_projects')
      .select(
        'id, code, name, portfolio_slug, client_name, location, project_type, status, contract_amount_cents, budget_cents, retention_pct, start_date, target_end_date, is_archived, archived_at, archived_by, archive_reason',
      )
      .order('is_archived', { ascending: true })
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
        'id, entry_ref, txn_date, due_date, expected_date, cleared_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, submission_key, replaces_transaction_id, is_capital_or_financing, created_by, voided_by, voided_at, created_at',
      )
      .order('txn_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('transaction_documents')
      .select('*')
      .order('sequence_no', { ascending: true })
      .limit(5000),
    supabase
      .from('transaction_proof_exceptions')
      .select('*'),
    supabase
      .from('project_accounts')
      .select('id, project_id, account_id, is_default_collection, is_default_expense'),
    supabase
      .from('wallet_requests')
      .select(
        'id, project_id, requested_by, wallet_name, custodian, fund_from_account_id, proposed_transfer_cents, status, decision_by, decision_note, decision_at, created_account_id, created_at',
      )
      .order('created_at', { ascending: false }),
    supabase
      .from('transaction_drafts')
      .select('id, created_by, title, payload, updated_at')
      .eq('created_by', session.userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('open_items')
      .select(
        'id, project_id, direction, item_kind, title, counterparty, reference_no, gross_amount_cents, retention_withheld_cents, retention_released_cents, due_date, expected_date, is_cancelled, notes, created_by, created_at',
      )
      .order('due_date', { ascending: true }),
    supabase
      .from('item_settlements')
      .select('id, open_item_id, transaction_id, allocated_cents, created_by, created_at')
      .order('created_at', { ascending: true }),
    supabase
      .from('project_change_orders')
      .select(
        'id, project_id, title, contract_delta_cents, budget_delta_cents, status, approved_at, created_at',
      )
      .order('created_at', { ascending: false }),
  ]);

  // Graceful fallback to earlier columns if migrations 002 or 003 haven't been applied yet
  let accounts: AccountRow[] = (accountsV2Res.data ?? []) as AccountRow[];
  let projects: ProjectRow[] = (projectsRes.data ?? []) as ProjectRow[];
  let transactions: TransactionRow[] = (txnsV2Res.data ?? []) as TransactionRow[];

  if (accountsV2Res.error) {
    const fallbackAcc = await supabase
      .from('accounts')
      .select('id, name, account_type, account_last4, opening_balance_cents, opening_date, is_archived, created_at')
      .order('is_archived', { ascending: true })
      .order('name', { ascending: true });
    accounts = (fallbackAcc.data ?? []) as AccountRow[];
  }

  if (projectsRes.error) {
    const fallbackProj = await supabase
      .from('cf_projects')
      .select(
        'id, code, name, portfolio_slug, client_name, location, project_type, status, contract_amount_cents, budget_cents, retention_pct, start_date, target_end_date',
      )
      .order('status', { ascending: true })
      .order('name', { ascending: true });
    projects = (fallbackProj.data ?? []) as ProjectRow[];
  }

  if (txnsV2Res.error) {
    // Try v2 without entry_ref first, then v1
    const fallbackV2 = await supabase
      .from('transactions')
      .select(
        'id, txn_date, due_date, expected_date, cleared_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, submission_key, replaces_transaction_id, is_capital_or_financing, created_by, voided_by, voided_at, created_at',
      )
      .order('txn_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000);
    if (!fallbackV2.error) {
      transactions = (fallbackV2.data ?? []) as TransactionRow[];
    } else {
      const fallbackTxn = await supabase
        .from('transactions')
        .select(
          'id, txn_date, due_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, created_by, voided_by, voided_at, created_at',
        )
        .order('txn_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(2000);
      transactions = (fallbackTxn.data ?? []) as TransactionRow[];
    }
  }

  const documentsSchemaReady = !docsRes.error;

  return {
    accounts,
    projects: projects.map((p) => ({
      ...p,
      is_archived: Boolean(p.is_archived),
      retention_pct: Number(p.retention_pct ?? 0),
    })),
    categories: (categoriesRes.data ?? []) as CategoryRow[],
    transactions,
    documents: documentsSchemaReady ? ((docsRes.data ?? []) as TransactionDocumentRow[]) : [],
    proofExceptions: !excRes.error ? ((excRes.data ?? []) as TransactionProofExceptionRow[]) : [],
    projectAccounts: (projectAccountsRes.data ?? []) as ProjectAccountRow[],
    walletRequests: (walletRequestsRes.data ?? []) as WalletRequestRow[],
    drafts: (draftsRes.data ?? []) as TransactionDraftRow[],
    openItems: (openItemsRes.data ?? []) as OpenItemRow[],
    settlements: (settlementsRes.data ?? []) as ItemSettlementRow[],
    changeOrders: (changeOrdersRes.data ?? []) as ChangeOrderRow[],
    todayIso: getManilaTodayIso(),
    v2SchemaReady: !accountsV2Res.error && !openItemsRes.error,
    documentsSchemaReady,
    activeStorageProvider: getActiveStorageProvider(),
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
