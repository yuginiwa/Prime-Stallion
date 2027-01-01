import { z } from 'zod';

export type UserRole = 'admin' | 'encoder' | 'viewer';
export type AccountType = 'bank' | 'ewallet' | 'cash' | 'retention';
export type ProjectType = 'build' | 'renovate' | 'commercial' | 'develop' | 'landscape' | 'overhead';
export type ProjectStatus = 'active' | 'completed' | 'on_hold';
export type CategoryKind = 'inflow' | 'outflow';
export type CostGroup = 'revenue' | 'direct_project' | 'overhead' | 'tax_gov';
export type TxnType = 'inflow' | 'outflow' | 'transfer';
export type TxnStatus = 'cleared' | 'pending' | 'void';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'check_pdc' | 'gcash' | 'other';
export type OpenItemDirection = 'receivable' | 'payable';
export type OpenItemKind = 'billing' | 'supplier_bill' | 'commitment' | 'payroll' | 'other';
export type OpenItemState = 'open' | 'partially_paid' | 'settled';
export type WalletRequestStatus = 'pending' | 'approved' | 'rejected';

export type UserProfile = {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  can_view_sensitive_docs?: boolean;
  can_export_doc_packs?: boolean;
  created_at: string;
};

export type AccountRow = {
  id: string;
  name: string;
  account_type: AccountType;
  account_last4: string | null;
  opening_balance_cents: number;
  opening_date: string;
  is_archived: boolean;
  dedicated_project_id?: string | null;
  custodian?: string;
  created_at: string;
};

export type ProjectRow = {
  id: string;
  code: string;
  name: string;
  portfolio_slug: string | null;
  client_name: string;
  location: string;
  project_type: ProjectType;
  status: ProjectStatus;
  contract_amount_cents: number;
  budget_cents: number;
  retention_pct: number;
  start_date: string | null;
  target_end_date: string | null;
  is_archived?: boolean;
  archived_at?: string | null;
  archived_by?: string | null;
  archive_reason?: string | null;
};

export type ProjectAccountRow = {
  id: string;
  project_id: string;
  account_id: string;
  is_default_collection: boolean;
  is_default_expense: boolean;
};

export type WalletRequestRow = {
  id: string;
  project_id: string;
  requested_by: string;
  wallet_name: string;
  custodian: string;
  fund_from_account_id: string | null;
  proposed_transfer_cents: number;
  status: WalletRequestStatus;
  decision_by: string | null;
  decision_note: string;
  decision_at: string | null;
  created_account_id: string | null;
  created_at: string;
};

export type TransactionDraftRow = {
  id: string;
  created_by: string;
  title: string;
  payload: Record<string, string>;
  updated_at: string;
};

export type OpenItemRow = {
  id: string;
  project_id: string;
  direction: OpenItemDirection;
  item_kind: OpenItemKind;
  title: string;
  counterparty: string;
  reference_no: string;
  gross_amount_cents: number;
  retention_withheld_cents: number;
  retention_released_cents: number;
  due_date: string;
  expected_date: string | null;
  is_cancelled: boolean;
  notes: string;
  created_by: string;
  created_at: string;
};

export type ItemSettlementRow = {
  id: string;
  open_item_id: string;
  transaction_id: string;
  allocated_cents: number;
  created_by: string;
  created_at: string;
};

export type ChangeOrderRow = {
  id: string;
  project_id: string;
  title: string;
  contract_delta_cents: number;
  budget_delta_cents: number;
  status: 'pending' | 'approved' | 'rejected';
  approved_at: string | null;
  created_at: string;
};

export type CategoryRow = {
  id: string;
  name: string;
  kind: CategoryKind;
  cost_group: CostGroup;
  is_active: boolean;
  sort_order: number;
};

export type TransactionRow = {
  id: string;
  entry_ref?: string | null;
  txn_date: string;
  due_date: string | null;
  expected_date?: string | null;
  cleared_date?: string | null;
  txn_type: TxnType;
  status: TxnStatus;
  amount_cents: number;
  account_id: string;
  counterpart_account_id: string | null;
  project_id: string | null;
  category_id: string | null;
  payment_method: PaymentMethod;
  reference_no: string;
  counterparty: string;
  description: string;
  receipt_path: string | null;
  void_reason: string | null;
  submission_key?: string | null;
  replaces_transaction_id?: string | null;
  is_capital_or_financing?: boolean;
  created_by: string;
  voided_by: string | null;
  voided_at: string | null;
  created_at: string;
};

export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  action: string;
  entity_table: string;
  entity_id: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
};

// ============================================================================
// LABELS & CONSTANTS
// ============================================================================

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: 'Bank Account',
  ewallet: 'E-Wallet (GCash / Maya)',
  cash: 'Cash / Site Petty Cash',
  retention: 'Retention Escrow',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  check_pdc: 'Check / PDC',
  gcash: 'GCash / E-Wallet',
  other: 'Other',
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  build: 'Design & Build',
  renovate: 'Renovation & Interiors',
  commercial: 'Commercial Fit-Out',
  develop: 'Civil & Site Dev',
  landscape: 'Landscape & Exterior',
  overhead: 'Company Overhead',
};

export const COST_GROUP_LABELS: Record<CostGroup, string> = {
  revenue: 'Project & Operating Inflows',
  direct_project: 'Direct Construction Costs',
  overhead: 'Operating Overhead',
  tax_gov: 'Taxes & Gov Remittances',
};

export const OPEN_ITEM_KIND_LABELS: Record<OpenItemKind, string> = {
  billing: 'Client Billing',
  supplier_bill: 'Supplier Bill',
  commitment: 'Approved Commitment / PO',
  payroll: 'Scheduled Payroll',
  other: 'Other Scheduled Item',
};

export const ALLOWED_RECEIPT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

// ============================================================================
// EXACT INTEGER CENTAVO CURRENCY & DATE UTILITIES
// ============================================================================

const MAX_CENTS = 9_000_000_000_000n; // ₱90 Billion ceiling

export function parsePhpToCents(raw: string, allowZero = false, allowNegative = false): number | null {
  const cleaned = raw.trim().replace(/[₱,\s]/g, '');
  if (!cleaned) return null;
  const match = /^(-)?(\d{1,11})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const isNeg = Boolean(match[1]);
  if (isNeg && !allowNegative) return null;
  const whole = BigInt(match[2]);
  const frac = BigInt((match[3] ?? '').padEnd(2, '0'));
  const absCents = whole * 100n + frac;
  if (absCents > MAX_CENTS) return null;
  if (!allowZero && absCents === 0n) return null;
  const signed = isNeg ? -absCents : absCents;
  return Number(signed);
}

export function formatPhp(
  cents: number,
  options?: { signed?: boolean; wholeOnly?: boolean },
): string {
  const rounded = Math.trunc(cents);
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  const formatted =
    options?.wholeOnly && rem === '00'
      ? whole.toLocaleString('en-PH')
      : `${whole.toLocaleString('en-PH')}.${rem}`;
  if (rounded < 0) return `−₱${formatted}`;
  if (options?.signed && rounded > 0) return `+₱${formatted}`;
  return `₱${formatted}`;
}

export function formatPhpCompact(cents: number): string {
  const pesos = cents / 100;
  const abs = Math.abs(pesos);
  const sign = pesos < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${sign}₱${Math.round(abs / 1_000)}k`;
  return `${sign}₱${Math.round(abs)}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

export function formatManilaDayShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return `${days[dt.getUTCDay()]} ${d}`;
}

export function formatManilaDateReadable(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[dt.getUTCDay()]}, ${d} ${months[dt.getUTCMonth()]} ${y}`;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[(m || 1) - 1]}`;
}

/** Manila clearing date governs cleared totals and reports (A09, A13). */
export function getEffectiveClearedDate(txn: TransactionRow): string {
  return txn.cleared_date || txn.txn_date;
}

/** Detect owner capital / financing inflows so contract collection % excludes them (A06). */
export function isFinancingInflow(txn: TransactionRow, categoryMap?: Map<string, CategoryRow>): boolean {
  if (txn.is_capital_or_financing) return true;
  if (!txn.category_id || !categoryMap) return false;
  const cat = categoryMap.get(txn.category_id);
  if (!cat) return false;
  return /capital|owner|loan|financing/i.test(cat.name);
}

function roundOneDecimal(ratioPct: number): number {
  return Math.round(ratioPct * 10) / 10;
}

// ============================================================================
// SECURITY HELPERS
// ============================================================================

export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return '/portal';
  const trimmed = raw.trim();
  const allowedPrefix =
    trimmed === '/portal' ||
    trimmed.startsWith('/portal/') ||
    trimmed === '/calendar' ||
    trimmed.startsWith('/calendar/') ||
    trimmed === '/cashflow' ||
    trimmed.startsWith('/cashflow/') ||
    trimmed === '/estimates' ||
    trimmed.startsWith('/estimates/') ||
    trimmed === '/quotations' ||
    trimmed.startsWith('/quotations/') ||
    trimmed === '/pm' ||
    trimmed.startsWith('/pm/') ||
    trimmed === '/quantities' ||
    trimmed.startsWith('/quantities/') ||
    trimmed === '/procurement' ||
    trimmed.startsWith('/procurement/') ||
    trimmed === '/inventory' ||
    trimmed.startsWith('/inventory/') ||
    trimmed === '/attendance' ||
    trimmed.startsWith('/attendance/') ||
    trimmed === '/payroll' ||
    trimmed.startsWith('/payroll/') ||
    trimmed === '/me' ||
    trimmed.startsWith('/me/') ||
    trimmed === '/daily-reports' ||
    trimmed.startsWith('/daily-reports/') ||
    trimmed === '/after-sales' ||
    trimmed.startsWith('/after-sales/') ||
    trimmed === '/service' ||
    trimmed.startsWith('/service/') ||
    trimmed === '/client' ||
    trimmed.startsWith('/client/') ||
    trimmed === '/admin' ||
    trimmed.startsWith('/admin/');
  if (!allowedPrefix) return '/portal';
  if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('://')) {
    return '/portal';
  }
  if (!/^\/(?:portal|calendar|cashflow|estimates|quotations|pm|quantities|procurement|inventory|attendance|payroll|me|daily-reports|after-sales|service|client|admin)(?:\/[a-zA-Z0-9_-]+)*$/.test(trimmed)) {
    return '/portal';
  }
  return trimmed;
}

export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

// ============================================================================
// ROLE PERMISSION HELPERS (Section 5 & A12)
// ============================================================================

export function canPostEntries(role: UserRole): boolean {
  return role === 'admin' || role === 'encoder';
}

export function canClearTransaction(
  role: UserRole,
  currentUserId: string,
  txnCreatedBy: string,
): boolean {
  if (role === 'admin') return true;
  if (role === 'encoder') return currentUserId === txnCreatedBy;
  return false;
}

export function canManageAccountsOrVoid(role: UserRole): boolean {
  return role === 'admin';
}

export function canRequestDedicatedWallet(role: UserRole): boolean {
  return role === 'admin' || role === 'encoder';
}

// ============================================================================
// ZOD VALIDATION SCHEMAS
// ============================================================================

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid company email address.').max(180),
  password: z.string().min(8, 'Enter your password.').max(160),
  next: z.string().optional(),
});

export const mfaVerifySchema = z.object({
  factorId: z.string().uuid('Invalid authenticator factor.'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code.'),
});

export const createAccountSchema = z.object({
  name: z.string().trim().min(2, 'Account name is required.').max(120),
  account_type: z.enum(['bank', 'ewallet', 'cash', 'retention']),
  account_last4: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}$/.test(v), 'Last 4 digits must be exactly 4 numbers.'),
  opening_balance: z.string().trim().min(1, 'Enter opening balance (0 allowed).'),
  opening_date: z.string().regex(isoDateRegex, 'Choose a valid opening date.'),
  dedicated_project_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || z.string().uuid().safeParse(v).success, 'Invalid project ID.'),
  custodian: z.string().trim().max(120).default(''),
});

export const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Project code is required (e.g. PS-026).')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, dashes, or underscores only.'),
  name: z.string().trim().min(2, 'Project name is required.').max(160),
  client_name: z.string().trim().max(160).default(''),
  location: z.string().trim().max(160).default(''),
  project_type: z.enum(['build', 'renovate', 'commercial', 'develop', 'landscape', 'overhead']),
  status: z.enum(['active', 'completed', 'on_hold']).default('active'),
  contract_amount: z.string().trim().default('0'),
  budget: z.string().trim().default('0'),
  retention_pct: z.coerce.number().min(0).max(50).default(0),
  start_date: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || isoDateRegex.test(v), 'Invalid start date.'),
  target_end_date: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || isoDateRegex.test(v), 'Invalid target completion date.'),
});

export const createTransactionSchema = z
  .object({
    txn_date: z.string().regex(isoDateRegex, 'Choose a valid date.'),
    due_date: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || isoDateRegex.test(v), 'Invalid due/maturity date.'),
    expected_date: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || isoDateRegex.test(v), 'Invalid expected date.'),
    cleared_date: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || isoDateRegex.test(v), 'Invalid clearing date.'),
    txn_type: z.enum(['inflow', 'outflow', 'transfer']),
    status: z.enum(['cleared', 'pending']).default('cleared'),
    amount: z.string().trim().min(1, 'Enter a positive amount.'),
    account_id: z.string().uuid('Select a valid account.'),
    counterpart_account_id: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || z.string().uuid().safeParse(v).success, 'Select a valid destination account.'),
    project_id: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || z.string().uuid().safeParse(v).success, 'Select a valid project.'),
    category_id: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || z.string().uuid().safeParse(v).success, 'Select a valid category.'),
    open_item_id: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || z.string().uuid().safeParse(v).success, 'Invalid open item reference.'),
    submission_key: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((v) => (v ? v : null)),
    is_capital_or_financing: z.boolean().optional().default(false),
    payment_method: z.enum(['cash', 'bank_transfer', 'check_pdc', 'gcash', 'other']),
    reference_no: z.string().trim().max(80).default(''),
    counterparty: z.string().trim().max(160).default(''),
    description: z.string().trim().min(2, 'Enter a short work or payment description.').max(500),
  })
  .superRefine((data, ctx) => {
    if (parsePhpToCents(data.amount, false, false) === null) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Enter a valid positive PHP amount.' });
    }
    if (data.txn_type === 'transfer') {
      if (!data.counterpart_account_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['counterpart_account_id'],
          message: 'Choose a destination account for transfers.',
        });
      } else if (data.counterpart_account_id === data.account_id) {
        ctx.addIssue({
          code: 'custom',
          path: ['counterpart_account_id'],
          message: 'Destination account must differ from source account.',
        });
      }
    } else if (!data.category_id) {
      ctx.addIssue({
        code: 'custom',
        path: ['category_id'],
        message: 'Choose a category for inflows and outflows.',
      });
    }
  });

export const createOpenItemSchema = z
  .object({
    project_id: z.string().uuid('Select a valid project.'),
    direction: z.enum(['receivable', 'payable']),
    item_kind: z.enum(['billing', 'supplier_bill', 'commitment', 'payroll', 'other']),
    title: z.string().trim().min(2, 'Enter a title (e.g. Client Billing 3 or Silang Materials).').max(200),
    counterparty: z.string().trim().max(160).default(''),
    reference_no: z.string().trim().max(80).default(''),
    gross_amount: z.string().trim().min(1, 'Enter a positive gross amount.'),
    retention_withheld: z.string().trim().default('0'),
    due_date: z.string().regex(isoDateRegex, 'Choose a valid contractual due date.'),
    expected_date: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || isoDateRegex.test(v), 'Invalid revised expected date.'),
    notes: z.string().trim().max(500).default(''),
  })
  .superRefine((data, ctx) => {
    const gross = parsePhpToCents(data.gross_amount, false, false);
    const ret = parsePhpToCents(data.retention_withheld || '0', true, false);
    if (gross === null) {
      ctx.addIssue({ code: 'custom', path: ['gross_amount'], message: 'Enter a valid positive amount.' });
    }
    if (ret === null) {
      ctx.addIssue({ code: 'custom', path: ['retention_withheld'], message: 'Enter a valid retention amount.' });
    } else if (gross !== null && ret > gross) {
      ctx.addIssue({
        code: 'custom',
        path: ['retention_withheld'],
        message: 'Withheld retention cannot exceed gross billing amount.',
      });
    }
  });

export const rescheduleDateSchema = z.object({
  id: z.string().uuid('Invalid record ID.'),
  kind: z.enum(['open_item', 'transaction']),
  expected_date: z.string().regex(isoDateRegex, 'Choose a valid revised expected date.'),
});

export const releaseRetentionSchema = z.object({
  open_item_id: z.string().uuid('Invalid open item ID.'),
  release_amount: z.string().trim().min(1, 'Enter a positive release amount.'),
});

export const voidTransactionSchema = z.object({
  id: z.string().uuid('Invalid transaction ID.'),
  void_reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters) to void this entry.').max(300),
});

export const archiveProjectSchema = z.object({
  id: z.string().uuid('Invalid project ID.'),
  archive: z.boolean(),
  archive_reason: z.string().trim().max(300).default(''),
});

export const updateUserRoleSchema = z.object({
  user_id: z.string().uuid('Invalid user ID.'),
  role: z.enum(['admin', 'encoder', 'viewer']),
  is_active: z.boolean(),
});

// ============================================================================
// ACCOUNT BALANCES & ARCHIVE GUARD (A03, A04, A09, A11)
// ============================================================================

export type AccountBalance = AccountRow & {
  balanceCents: number;
  pendingInflowCents: number;
  pendingOutflowCents: number;
  pendingCount: number;
};

export function computeAccountBalances(
  accounts: AccountRow[],
  transactions: TransactionRow[],
  asOfDate?: string,
): AccountBalance[] {
  const balances = new Map<
    string,
    { balance: number; pendIn: number; pendOut: number; pendCount: number }
  >();

  for (const acc of accounts) {
    const startBal = !asOfDate || acc.opening_date <= asOfDate ? acc.opening_balance_cents : 0;
    balances.set(acc.id, { balance: startBal, pendIn: 0, pendOut: 0, pendCount: 0 });
  }

  for (const t of transactions) {
    if (t.status === 'void') continue;
    const src = balances.get(t.account_id);
    const dst = t.counterpart_account_id ? balances.get(t.counterpart_account_id) : undefined;

    if (t.status === 'cleared') {
      const clearDate = getEffectiveClearedDate(t);
      if (asOfDate && clearDate > asOfDate) continue;
      if (t.txn_type === 'inflow' && src) src.balance += t.amount_cents;
      else if (t.txn_type === 'outflow' && src) src.balance -= t.amount_cents;
      else if (t.txn_type === 'transfer') {
        if (src) src.balance -= t.amount_cents;
        if (dst) dst.balance += t.amount_cents;
      }
    } else if (t.status === 'pending') {
      if (src) src.pendCount += 1;
      if (dst) dst.pendCount += 1;
      if (t.txn_type === 'inflow' && src) src.pendIn += t.amount_cents;
      else if (t.txn_type === 'outflow' && src) src.pendOut += t.amount_cents;
    }
  }

  return accounts.map((acc) => {
    const state = balances.get(acc.id) ?? {
      balance: acc.opening_balance_cents,
      pendIn: 0,
      pendOut: 0,
      pendCount: 0,
    };
    return {
      ...acc,
      balanceCents: state.balance,
      pendingInflowCents: state.pendIn,
      pendingOutflowCents: state.pendOut,
      pendingCount: state.pendCount,
    };
  });
}

/** Archive guard (A11): blocks archiving funded accounts or accounts with pending movements. */
export function checkAccountArchivable(account: AccountBalance): {
  allowed: boolean;
  reason?: string;
} {
  if (account.balanceCents !== 0) {
    return {
      allowed: false,
      reason: `Cannot archive "${account.name}" while it holds ${formatPhp(account.balanceCents)}. Transfer remaining cash out first.`,
    };
  }
  if (account.pendingCount > 0) {
    return {
      allowed: false,
      reason: `Cannot archive "${account.name}" while ${account.pendingCount} pending check/movement${account.pendingCount === 1 ? ' is' : 's are'} unresolved.`,
    };
  }
  return { allowed: true };
}

/** Soft-delete guard for projects: keeps PS-OVERHEAD intact and protects live site wallet cash. */
export function checkProjectArchivable(project: ProjectCashPosition): {
  allowed: boolean;
  reason?: string;
} {
  if (project.code.toUpperCase() === 'PS-OVERHEAD') {
    return {
      allowed: false,
      reason: 'The built-in Company Overhead (PS-OVERHEAD) cost center cannot be removed.',
    };
  }
  if (project.siteCashCents !== 0) {
    return {
      allowed: false,
      reason: `Cannot remove "${project.name}" while its dedicated site wallet still holds ${formatPhp(project.siteCashCents)}. Transfer remaining site cash back to a company account first.`,
    };
  }
  return { allowed: true };
}

// ============================================================================
// OPEN ITEMS & PARTIAL SETTLEMENTS (A05, A07, A08, A10)
// ============================================================================

export type OpenItemSummary = OpenItemRow & {
  retentionOutstandingCents: number;
  collectibleNetCents: number;
  settledCents: number;
  remainingCents: number;
  derivedState: OpenItemState;
  settlements: (ItemSettlementRow & { txnDate: string; clearedDate: string; referenceNo: string })[];
};

export function computeOpenItemSummaries(
  openItems: OpenItemRow[],
  settlements: ItemSettlementRow[],
  transactions: TransactionRow[],
): OpenItemSummary[] {
  const txnMap = new Map(transactions.map((t) => [t.id, t]));
  const byItem = new Map<
    string,
    {
      settled: number;
      rows: (ItemSettlementRow & { txnDate: string; clearedDate: string; referenceNo: string })[];
    }
  >();

  for (const s of settlements) {
    const txn = txnMap.get(s.transaction_id);
    // Only cleared transactions count toward settlement; voided transactions reverse automatically (A10)
    if (!txn || txn.status !== 'cleared') continue;
    const entry = byItem.get(s.open_item_id) ?? { settled: 0, rows: [] };
    entry.settled += s.allocated_cents;
    entry.rows.push({
      ...s,
      txnDate: txn.txn_date,
      clearedDate: getEffectiveClearedDate(txn),
      referenceNo: txn.reference_no,
    });
    byItem.set(s.open_item_id, entry);
  }

  return openItems
    .filter((item) => !item.is_cancelled)
    .map((item) => {
      const retentionOutstandingCents = Math.max(
        0,
        item.retention_withheld_cents - item.retention_released_cents,
      );
      const collectibleNetCents = Math.max(0, item.gross_amount_cents - retentionOutstandingCents);
      const agg = byItem.get(item.id) ?? { settled: 0, rows: [] };
      const settledCents = agg.settled;
      const remainingCents = Math.max(0, collectibleNetCents - settledCents);
      const derivedState: OpenItemState =
        remainingCents === 0 ? 'settled' : settledCents > 0 ? 'partially_paid' : 'open';

      return {
        ...item,
        retentionOutstandingCents,
        collectibleNetCents,
        settledCents,
        remainingCents,
        derivedState,
        settlements: agg.rows,
      };
    });
}

// ============================================================================
// DAILY FORECAST & SHORTFALL DETECTION (A01, A02, A03, A05)
// ============================================================================

export type ScheduledCashEvent = {
  id: string;
  sourceKind: 'open_item' | 'transaction';
  direction: 'inflow' | 'outflow';
  title: string;
  projectId: string | null;
  counterparty: string;
  amountCents: number;
  dueDate: string;
  expectedDate: string | null;
  effectiveDate: string;
  isOverdue: boolean;
  excludedFromBaseForecast: boolean;
  missingDate: boolean;
};

export type DailyForecastPoint = {
  date: string;
  label: string;
  shortDate: string;
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  closingCents: number;
  events: ScheduledCashEvent[];
};

export type DailyForecastResult = {
  horizonDays: number;
  startDate: string;
  endDate: string;
  startingCashCents: number;
  closingCashCents: number;
  dueToPayCents: number;
  dueToPayCount: number;
  expectedCollectionsCents: number;
  expectedCollectionsCount: number;
  days: DailyForecastPoint[];
  firstShortfallDay: DailyForecastPoint | null;
  lowestPoint: DailyForecastPoint;
  shortfallGapCents: number;
  nextCollectionAfterShortfall: { date: string; daysLater: number; title: string; amountCents: number } | null;
  overdueReceivables: ScheduledCashEvent[];
  needsAttention: ScheduledCashEvent[];
};

export function computeDailyForecast(params: {
  accounts: AccountRow[];
  transactions: TransactionRow[];
  openItems?: OpenItemRow[];
  settlements?: ItemSettlementRow[];
  todayIso: string;
  horizonDays?: number;
  projectIdFilter?: string | null;
}): DailyForecastResult {
  const {
    accounts,
    transactions,
    openItems = [],
    settlements = [],
    todayIso,
    horizonDays = 7,
    projectIdFilter = null,
  } = params;

  const accountBalances = computeAccountBalances(accounts, transactions, todayIso);
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const unrestrictedIds = new Set(
    accounts.filter((a) => !a.is_archived && a.account_type !== 'retention').map((a) => a.id),
  );

  // Starting available cash (for a single project view, show only dedicated site cash; for company view, sum unique unrestricted accounts)
  const startingCashCents = projectIdFilter
    ? accountBalances
        .filter((a) => !a.is_archived && a.dedicated_project_id === projectIdFilter)
        .reduce((sum, a) => sum + a.balanceCents, 0)
    : accountBalances
        .filter((a) => unrestrictedIds.has(a.id))
        .reduce((sum, a) => sum + a.balanceCents, 0);

  const settledTxnIds = new Set(settlements.map((s) => s.transaction_id));
  const itemSummaries = computeOpenItemSummaries(openItems, settlements, transactions);

  const endDate = addDaysIso(todayIso, horizonDays - 1);
  const allScheduled: ScheduledCashEvent[] = [];

  // 1. Open items (only remaining unpaid balance — prevents double counting on partial payments A05)
  for (const item of itemSummaries) {
    if (item.remainingCents <= 0) continue;
    if (projectIdFilter && item.project_id !== projectIdFilter) continue;

    const direction: 'inflow' | 'outflow' = item.direction === 'receivable' ? 'inflow' : 'outflow';
    const isOverdue = item.due_date < todayIso;
    const hasRevised = Boolean(item.expected_date);

    // A02: Overdue receivables stay OUT of the base forecast until a revised expected_date is recorded!
    // Overdue unpaid payables stay due immediately (todayIso) unless rescheduled!
    const excludedFromBaseForecast = direction === 'inflow' && isOverdue && !hasRevised;
    const effectiveDate = hasRevised
      ? item.expected_date!
      : isOverdue && direction === 'outflow'
        ? todayIso
        : item.due_date;

    allScheduled.push({
      id: item.id,
      sourceKind: 'open_item',
      direction,
      title: item.title,
      projectId: item.project_id,
      counterparty: item.counterparty,
      amountCents: item.remainingCents,
      dueDate: item.due_date,
      expectedDate: item.expected_date,
      effectiveDate,
      isOverdue: isOverdue && !hasRevised,
      excludedFromBaseForecast,
      missingDate: false,
    });
  }

  // 2. Standalone pending transactions (not linked to an open item)
  for (const t of transactions) {
    if (t.status !== 'pending') continue;
    if (settledTxnIds.has(t.id)) continue;
    if (projectIdFilter && t.project_id !== projectIdFilter) continue;

    if (t.txn_type === 'transfer') {
      // Unrestricted <-> Unrestricted transfers cancel in consolidated company total (Rule 5)
      if (!projectIdFilter) {
        const srcUnrestricted = unrestrictedIds.has(t.account_id);
        const dstUnrestricted = t.counterpart_account_id
          ? unrestrictedIds.has(t.counterpart_account_id)
          : false;
        if (srcUnrestricted === dstUnrestricted) continue;
        const direction: 'inflow' | 'outflow' = srcUnrestricted ? 'outflow' : 'inflow';
        const baseDate = t.due_date ?? t.txn_date;
        const effectiveDate = t.expected_date ?? (baseDate < todayIso ? todayIso : baseDate);
        allScheduled.push({
          id: t.id,
          sourceKind: 'transaction',
          direction,
          title: t.description,
          projectId: null,
          counterparty: accountMap.get(t.counterpart_account_id ?? '')?.name ?? '',
          amountCents: t.amount_cents,
          dueDate: baseDate,
          expectedDate: t.expected_date ?? null,
          effectiveDate,
          isOverdue: baseDate < todayIso && !t.expected_date,
          excludedFromBaseForecast: false,
          missingDate: !t.due_date,
        });
      }
      continue;
    }

    const direction: 'inflow' | 'outflow' = t.txn_type === 'inflow' ? 'inflow' : 'outflow';
    const baseDue = t.due_date ?? t.txn_date;
    const isOverdue = baseDue < todayIso;
    const hasRevised = Boolean(t.expected_date);
    const excludedFromBaseForecast = direction === 'inflow' && isOverdue && !hasRevised;
    const effectiveDate = hasRevised
      ? t.expected_date!
      : isOverdue && direction === 'outflow'
        ? todayIso
        : baseDue;

    allScheduled.push({
      id: t.id,
      sourceKind: 'transaction',
      direction,
      title: t.description,
      projectId: t.project_id,
      counterparty: t.counterparty,
      amountCents: t.amount_cents,
      dueDate: baseDue,
      expectedDate: t.expected_date ?? null,
      effectiveDate,
      isOverdue: isOverdue && !hasRevised,
      excludedFromBaseForecast,
      missingDate: !t.due_date,
    });
  }

  const overdueReceivables = allScheduled
    .filter((ev) => ev.excludedFromBaseForecast)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Build daily points from todayIso .. endDate (inclusive)
  const days: DailyForecastPoint[] = [];
  let running = startingCashCents;
  let dueToPayCents = 0;
  let dueToPayCount = 0;
  let expectedCollectionsCents = 0;
  let expectedCollectionsCount = 0;

  for (let i = 0; i < horizonDays; i++) {
    const date = addDaysIso(todayIso, i);
    const dayEvents = allScheduled.filter(
      (ev) => !ev.excludedFromBaseForecast && ev.effectiveDate === date,
    );
    let inflow = 0;
    let outflow = 0;
    for (const ev of dayEvents) {
      if (ev.direction === 'inflow') {
        inflow += ev.amountCents;
        expectedCollectionsCents += ev.amountCents;
        expectedCollectionsCount += 1;
      } else {
        outflow += ev.amountCents;
        dueToPayCents += ev.amountCents;
        dueToPayCount += 1;
      }
    }
    running = running + inflow - outflow;
    days.push({
      date,
      label: formatManilaDayShort(date),
      shortDate: formatShortDate(date),
      inflowCents: inflow,
      outflowCents: outflow,
      netCents: inflow - outflow,
      closingCents: running,
      events: dayEvents,
    });
  }

  const firstShortfallDay = days.find((d) => d.closingCents < 0) ?? null;
  let lowestPoint = days[0];
  for (const d of days) {
    if (d.closingCents < lowestPoint.closingCents) {
      lowestPoint = d;
    }
  }
  const shortfallGapCents = lowestPoint.closingCents < 0 ? Math.abs(lowestPoint.closingCents) : 0;

  let nextCollectionAfterShortfall: DailyForecastResult['nextCollectionAfterShortfall'] = null;
  if (firstShortfallDay) {
    const futureCollections = allScheduled
      .filter(
        (ev) =>
          !ev.excludedFromBaseForecast &&
          ev.direction === 'inflow' &&
          ev.effectiveDate > firstShortfallDay.date,
      )
      .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    if (futureCollections[0]) {
      nextCollectionAfterShortfall = {
        date: futureCollections[0].effectiveDate,
        daysLater: diffDaysIso(firstShortfallDay.date, futureCollections[0].effectiveDate),
        title: futureCollections[0].title,
        amountCents: futureCollections[0].amountCents,
      };
    }
  }

  // Needs attention: Overdue receivables first, then scheduled items within the active window
  const windowEvents = allScheduled
    .filter(
      (ev) =>
        !ev.excludedFromBaseForecast &&
        ev.effectiveDate >= todayIso &&
        ev.effectiveDate <= endDate,
    )
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  const needsAttention = [...overdueReceivables, ...windowEvents];

  return {
    horizonDays,
    startDate: todayIso,
    endDate,
    startingCashCents,
    closingCashCents: days[days.length - 1]?.closingCents ?? startingCashCents,
    dueToPayCents,
    dueToPayCount,
    expectedCollectionsCents,
    expectedCollectionsCount,
    days,
    firstShortfallDay,
    lowestPoint,
    shortfallGapCents,
    nextCollectionAfterShortfall,
    overdueReceivables,
    needsAttention,
  };
}

// ============================================================================
// PROJECT MEASURES (A06, A07, A08, A14)
// ============================================================================

export type ProjectCashPosition = ProjectRow & {
  approvedContractCents: number;
  approvedBudgetCents: number;
  collectedCents: number; // Client contract collections only (excludes owner capital!)
  financingInflowCents: number; // Owner capital / financing shown separately (A06)
  spentCents: number;
  netCashCents: number; // Client collections minus cleared project expenses (never labeled profit)
  outstandingCollectibleCents: number; // Billed & still due (excludes unreleased retention)
  retentionOutstandingCents: number; // Actual withheld less released (A08)
  remainingToBillCents: number | null; // Contract less cumulative gross billings
  unpaidCommitmentsCents: number; // Unpaid approved commitments/supplier bills
  hasCommitmentsTracked: boolean;
  uncommittedBudgetCents: number | null; // Preserves negative values for overruns
  collectionPct: number | null; // null => display "Not set"
  budgetUsedPct: number | null; // (Paid + unpaid commitments) / budget * 100 (rounded to 1 decimal)
  siteCashCents: number; // Dedicated site wallet balance ONLY (never shared bank!)
  siteWalletNames: string[];
  pendingInflowCents: number;
  pendingOutflowCents: number;
  txnCount: number;
};

export function computeProjectPositions(
  projects: ProjectRow[],
  transactions: TransactionRow[],
  options?: {
    categories?: CategoryRow[];
    accounts?: AccountRow[];
    openItems?: OpenItemRow[];
    settlements?: ItemSettlementRow[];
    changeOrders?: ChangeOrderRow[];
  },
): ProjectCashPosition[] {
  const categoryMap = options?.categories
    ? new Map(options.categories.map((c) => [c.id, c]))
    : undefined;
  const accountBalances = options?.accounts
    ? computeAccountBalances(options.accounts, transactions)
    : [];
  const itemSummaries = computeOpenItemSummaries(
    options?.openItems ?? [],
    options?.settlements ?? [],
    transactions,
  );
  const settledTxnIds = new Set((options?.settlements ?? []).map((s) => s.transaction_id));
  const approvedCOs = (options?.changeOrders ?? []).filter((co) => co.status === 'approved');

  const stats = new Map<
    string,
    {
      collected: number;
      financing: number;
      spent: number;
      pendIn: number;
      pendOut: number;
      count: number;
    }
  >();

  for (const p of projects) {
    stats.set(p.id, { collected: 0, financing: 0, spent: 0, pendIn: 0, pendOut: 0, count: 0 });
  }

  for (const t of transactions) {
    if (!t.project_id || t.status === 'void' || t.txn_type === 'transfer') continue;
    const s = stats.get(t.project_id);
    if (!s) continue;
    s.count += 1;

    if (t.status === 'cleared') {
      if (t.txn_type === 'inflow') {
        if (isFinancingInflow(t, categoryMap)) s.financing += t.amount_cents;
        else s.collected += t.amount_cents;
      } else if (t.txn_type === 'outflow') {
        s.spent += t.amount_cents;
      }
    } else if (t.status === 'pending' && !settledTxnIds.has(t.id)) {
      if (t.txn_type === 'inflow') {
        if (!isFinancingInflow(t, categoryMap)) s.pendIn += t.amount_cents;
      } else if (t.txn_type === 'outflow') {
        s.pendOut += t.amount_cents;
      }
    }
  }

  return projects.map((p) => {
    const s = stats.get(p.id) ?? {
      collected: 0,
      financing: 0,
      spent: 0,
      pendIn: 0,
      pendOut: 0,
      count: 0,
    };

    const coContractDelta = approvedCOs
      .filter((co) => co.project_id === p.id)
      .reduce((sum, co) => sum + co.contract_delta_cents, 0);
    const coBudgetDelta = approvedCOs
      .filter((co) => co.project_id === p.id)
      .reduce((sum, co) => sum + co.budget_delta_cents, 0);

    const approvedContractCents = p.contract_amount_cents + coContractDelta;
    const approvedBudgetCents = p.budget_cents + coBudgetDelta;

    const projItems = itemSummaries.filter((item) => item.project_id === p.id);
    const receivables = projItems.filter((item) => item.direction === 'receivable');
    const payables = projItems.filter((item) => item.direction === 'payable');

    const itemReceivableDue = receivables.reduce((sum, item) => sum + item.remainingCents, 0);
    const retentionOutstandingCents = receivables.reduce(
      (sum, item) => sum + item.retentionOutstandingCents,
      0,
    );
    const outstandingCollectibleCents = itemReceivableDue + s.pendIn;

    const itemPayableDue = payables.reduce((sum, item) => sum + item.remainingCents, 0);
    const unpaidCommitmentsCents = itemPayableDue + s.pendOut;
    const hasCommitmentsTracked = payables.length > 0 || s.pendOut > 0;

    // Cumulative gross billings = applied client receipts + billed & still due + withheld retention (A08)
    const cumulativeGrossBilled = s.collected + outstandingCollectibleCents + retentionOutstandingCents;
    const remainingToBillCents =
      approvedContractCents > 0 ? approvedContractCents - cumulativeGrossBilled : null;

    const collectionPct =
      approvedContractCents > 0
        ? roundOneDecimal((s.collected / approvedContractCents) * 100)
        : null;

    const budgetUsedPct =
      approvedBudgetCents > 0
        ? roundOneDecimal(((s.spent + unpaidCommitmentsCents) / approvedBudgetCents) * 100)
        : null;

    const uncommittedBudgetCents =
      approvedBudgetCents > 0 ? approvedBudgetCents - s.spent - unpaidCommitmentsCents : null;

    const dedicatedWallets = accountBalances.filter(
      (a) => !a.is_archived && a.dedicated_project_id === p.id,
    );
    const siteCashCents = dedicatedWallets.reduce((sum, a) => sum + a.balanceCents, 0);

    return {
      ...p,
      approvedContractCents,
      approvedBudgetCents,
      collectedCents: s.collected,
      financingInflowCents: s.financing,
      spentCents: s.spent,
      netCashCents: s.collected - s.spent,
      outstandingCollectibleCents,
      retentionOutstandingCents,
      remainingToBillCents,
      unpaidCommitmentsCents,
      hasCommitmentsTracked,
      uncommittedBudgetCents,
      collectionPct,
      budgetUsedPct,
      siteCashCents,
      siteWalletNames: dedicatedWallets.map((w) => w.name),
      pendingInflowCents: outstandingCollectibleCents,
      pendingOutflowCents: unpaidCommitmentsCents,
      txnCount: s.count,
    };
  });
}

// ============================================================================
// DUPLICATE ENTRY DETECTION
// ============================================================================

export function findPotentialDuplicates(
  existing: TransactionRow[],
  candidate: {
    txn_type: TxnType;
    amount_cents: number;
    account_id: string;
    project_id: string | null;
    txn_date: string;
  },
): TransactionRow[] {
  return existing.filter((t) => {
    if (t.status === 'void') return false;
    if (t.txn_type !== candidate.txn_type) return false;
    if (t.amount_cents !== candidate.amount_cents) return false;
    if (t.account_id !== candidate.account_id) return false;
    if ((t.project_id ?? null) !== (candidate.project_id ?? null)) return false;
    return Math.abs(diffDaysIso(t.txn_date, candidate.txn_date)) <= 3;
  });
}

// ============================================================================
// CONSOLIDATED DASHBOARD METRICS (7-DAY + 30/60-DAY + MONTHLY)
// ============================================================================

export type MonthlyCashPoint = {
  monthKey: string;
  label: string;
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  isForecast: boolean;
};

function monthLabel(year: number, monthIndex0: number): string {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[monthIndex0]} ${String(year).slice(2)}`;
}

export function computeDashboardMetrics(
  accounts: AccountRow[],
  projects: ProjectRow[],
  categories: CategoryRow[],
  transactions: TransactionRow[],
  todayIso: string,
  extra?: {
    openItems?: OpenItemRow[];
    settlements?: ItemSettlementRow[];
    changeOrders?: ChangeOrderRow[];
  },
) {
  const openItems = extra?.openItems ?? [];
  const settlements = extra?.settlements ?? [];
  const changeOrders = extra?.changeOrders ?? [];

  const accountBalances = computeAccountBalances(accounts, transactions, todayIso);
  const projectPositions = computeProjectPositions(projects, transactions, {
    categories,
    accounts,
    openItems,
    settlements,
    changeOrders,
  });

  const forecast7 = computeDailyForecast({
    accounts,
    transactions,
    openItems,
    settlements,
    todayIso,
    horizonDays: 7,
  });
  const forecast30 = computeDailyForecast({
    accounts,
    transactions,
    openItems,
    settlements,
    todayIso,
    horizonDays: 30,
  });
  const forecast60 = computeDailyForecast({
    accounts,
    transactions,
    openItems,
    settlements,
    todayIso,
    horizonDays: 60,
  });

  const liquidCashCents = forecast7.startingCashCents;
  const retentionEscrowCents = accountBalances
    .filter((a) => !a.is_archived && a.account_type === 'retention')
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const currentMonth = todayIso.slice(0, 7);
  let mtdInflowCents = 0;
  let mtdOutflowCents = 0;
  let totalClearedInflowCents = 0;
  let totalClearedOutflowCents = 0;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const costGroupTotals: Record<CostGroup, number> = {
    revenue: 0,
    direct_project: 0,
    overhead: 0,
    tax_gov: 0,
  };

  const [ty, tm] = todayIso.split('-').map(Number);
  const monthPoints = new Map<string, MonthlyCashPoint>();
  for (let offset = -5; offset <= 2; offset++) {
    const dt = new Date(Date.UTC(ty, tm - 1 + offset, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    monthPoints.set(key, {
      monthKey: key,
      label: monthLabel(y, m),
      inflowCents: 0,
      outflowCents: 0,
      netCents: 0,
      isForecast: offset > 0,
    });
  }

  for (const t of transactions) {
    if (t.status === 'void' || t.txn_type === 'transfer') continue;
    if (t.status === 'cleared') {
      const clearDate = getEffectiveClearedDate(t);
      if (t.txn_type === 'inflow') {
        totalClearedInflowCents += t.amount_cents;
        if (clearDate.startsWith(currentMonth)) mtdInflowCents += t.amount_cents;
      } else {
        totalClearedOutflowCents += t.amount_cents;
        if (clearDate.startsWith(currentMonth)) mtdOutflowCents += t.amount_cents;
      }
      const cat = t.category_id ? categoryMap.get(t.category_id) : undefined;
      if (cat) costGroupTotals[cat.cost_group] += t.amount_cents;

      const pt = monthPoints.get(clearDate.slice(0, 7));
      if (pt && !pt.isForecast) {
        if (t.txn_type === 'inflow') pt.inflowCents += t.amount_cents;
        else pt.outflowCents += t.amount_cents;
        pt.netCents = pt.inflowCents - pt.outflowCents;
      }
    }
  }

  for (const ev of forecast60.needsAttention) {
    if (ev.excludedFromBaseForecast) continue;
    const pt = monthPoints.get(ev.effectiveDate.slice(0, 7));
    if (pt && pt.isForecast) {
      if (ev.direction === 'inflow') pt.inflowCents += ev.amountCents;
      else pt.outflowCents += ev.amountCents;
      pt.netCents = pt.inflowCents - pt.outflowCents;
    }
  }

  return {
    accountBalances,
    projectPositions,
    liquidCashCents,
    retentionEscrowCents,
    mtdInflowCents,
    mtdOutflowCents,
    mtdNetCents: mtdInflowCents - mtdOutflowCents,
    totalClearedInflowCents,
    totalClearedOutflowCents,
    projected7DayCents: forecast7.closingCashCents,
    projected30DayCents: forecast30.closingCashCents,
    projected60DayCents: forecast60.closingCashCents,
    forecast7,
    forecast30,
    forecast60,
    costGroupTotals,
    monthlySeries: Array.from(monthPoints.values()),
  };
}
