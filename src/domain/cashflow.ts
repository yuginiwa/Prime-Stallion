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

export type UserProfile = {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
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
  txn_date: string;
  due_date: string | null;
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

export const ALLOWED_RECEIPT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

// ============================================================================
// EXACT INTEGER CENTAVO CURRENCY UTILITIES
// ============================================================================

const MAX_CENTS = 9_000_000_000_000n; // ₱90 Billion ceiling (safe inside JS Number & PG BIGINT)

/**
 * Parse a human-entered PHP currency string (e.g. "125,450.50" or "₱5000")
 * into exact integer centavos without floating-point rounding drift.
 */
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

/** Format integer centavos into Philippine Pesos (e.g. ₱1,250,400.50). */
export function formatPhp(cents: number, options?: { signed?: boolean }): string {
  const rounded = Math.trunc(cents);
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  const formatted = `${whole.toLocaleString('en-PH')}.${rem}`;
  if (rounded < 0) return `−₱${formatted}`;
  if (options?.signed && rounded > 0) return `+₱${formatted}`;
  return `₱${formatted}`;
}

/** Compact chart label formatter (e.g. ₱1.4M, ₱320K). */
export function formatPhpCompact(cents: number): string {
  const pesos = cents / 100;
  const abs = Math.abs(pesos);
  const sign = pesos < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}₱${Math.round(abs / 1_000)}K`;
  return `${sign}₱${Math.round(abs)}`;
}

// ============================================================================
// SECURITY HELPERS (OPEN REDIRECT & CSV FORMULA INJECTION)
// ============================================================================

/**
 * Strictly validate post-login redirect target.
 * Only relative paths inside /cashflow are accepted; all external or protocol-relative paths are rejected.
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) return '/cashflow';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/cashflow')) return '/cashflow';
  if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('://')) {
    return '/cashflow';
  }
  // Allow only clean path segments under /cashflow
  if (!/^\/cashflow(?:\/[a-zA-Z0-9_-]+)*$/.test(trimmed)) {
    return '/cashflow';
  }
  return trimmed;
}

/**
 * Escape a CSV field and neutralize spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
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
});

export const createProjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Project code is required (e.g. PS-2026-001).')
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

export const voidTransactionSchema = z.object({
  id: z.string().uuid('Invalid transaction ID.'),
  void_reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters) to void this entry.').max(300),
});

export const updateUserRoleSchema = z.object({
  user_id: z.string().uuid('Invalid user ID.'),
  role: z.enum(['admin', 'encoder', 'viewer']),
  is_active: z.boolean(),
});

// ============================================================================
// FINANCIAL AGGREGATIONS & CASH RUNWAY FORECASTING
// ============================================================================

export type AccountBalance = AccountRow & {
  balanceCents: number;
  pendingInflowCents: number;
  pendingOutflowCents: number;
};

export function computeAccountBalances(
  accounts: AccountRow[],
  transactions: TransactionRow[],
): AccountBalance[] {
  const balances = new Map<string, { balance: number; pendIn: number; pendOut: number }>();
  for (const acc of accounts) {
    balances.set(acc.id, { balance: acc.opening_balance_cents, pendIn: 0, pendOut: 0 });
  }

  for (const t of transactions) {
    if (t.status === 'void') continue;
    const src = balances.get(t.account_id);
    if (t.status === 'cleared') {
      if (t.txn_type === 'inflow' && src) src.balance += t.amount_cents;
      else if (t.txn_type === 'outflow' && src) src.balance -= t.amount_cents;
      else if (t.txn_type === 'transfer') {
        if (src) src.balance -= t.amount_cents;
        const dst = t.counterpart_account_id ? balances.get(t.counterpart_account_id) : undefined;
        if (dst) dst.balance += t.amount_cents;
      }
    } else if (t.status === 'pending') {
      if (t.txn_type === 'inflow' && src) src.pendIn += t.amount_cents;
      else if (t.txn_type === 'outflow' && src) src.pendOut += t.amount_cents;
    }
  }

  return accounts.map((acc) => {
    const state = balances.get(acc.id) ?? { balance: acc.opening_balance_cents, pendIn: 0, pendOut: 0 };
    return {
      ...acc,
      balanceCents: state.balance,
      pendingInflowCents: state.pendIn,
      pendingOutflowCents: state.pendOut,
    };
  });
}

export type ProjectCashPosition = ProjectRow & {
  collectedCents: number;
  spentCents: number;
  netCashCents: number;
  pendingInflowCents: number;
  pendingOutflowCents: number;
  collectionPct: number | null;
  budgetUsedPct: number | null;
  retentionCents: number;
  txnCount: number;
};

export function computeProjectPositions(
  projects: ProjectRow[],
  transactions: TransactionRow[],
): ProjectCashPosition[] {
  const stats = new Map<
    string,
    { collected: number; spent: number; pendIn: number; pendOut: number; count: number }
  >();
  for (const p of projects) {
    stats.set(p.id, { collected: 0, spent: 0, pendIn: 0, pendOut: 0, count: 0 });
  }

  for (const t of transactions) {
    if (!t.project_id || t.status === 'void' || t.txn_type === 'transfer') continue;
    const s = stats.get(t.project_id);
    if (!s) continue;
    s.count += 1;
    if (t.status === 'cleared') {
      if (t.txn_type === 'inflow') s.collected += t.amount_cents;
      else if (t.txn_type === 'outflow') s.spent += t.amount_cents;
    } else if (t.status === 'pending') {
      if (t.txn_type === 'inflow') s.pendIn += t.amount_cents;
      else if (t.txn_type === 'outflow') s.pendOut += t.amount_cents;
    }
  }

  return projects.map((p) => {
    const s = stats.get(p.id) ?? { collected: 0, spent: 0, pendIn: 0, pendOut: 0, count: 0 };
    const collectionPct =
      p.contract_amount_cents > 0 ? Math.round((s.collected / p.contract_amount_cents) * 100) : null;
    const budgetUsedPct =
      p.budget_cents > 0 ? Math.round((s.spent / p.budget_cents) * 100) : null;
    const retentionCents =
      p.contract_amount_cents > 0 && p.retention_pct > 0
        ? Math.round((p.contract_amount_cents * p.retention_pct) / 100)
        : 0;

    return {
      ...p,
      collectedCents: s.collected,
      spentCents: s.spent,
      netCashCents: s.collected - s.spent,
      pendingInflowCents: s.pendIn,
      pendingOutflowCents: s.pendOut,
      collectionPct,
      budgetUsedPct,
      retentionCents,
      txnCount: s.count,
    };
  });
}

export type MonthlyCashPoint = {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Dec 26"
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  isForecast: boolean;
};

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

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
) {
  const accountBalances = computeAccountBalances(accounts, transactions);
  const projectPositions = computeProjectPositions(projects, transactions);

  const liquidCashCents = accountBalances
    .filter((a) => !a.is_archived && a.account_type !== 'retention')
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const retentionEscrowCents = accountBalances
    .filter((a) => !a.is_archived && a.account_type === 'retention')
    .reduce((sum, a) => sum + a.balanceCents, 0);

  const currentMonth = todayIso.slice(0, 7);
  const in30Days = addDaysIso(todayIso, 30);
  const in60Days = addDaysIso(todayIso, 60);

  let mtdInflowCents = 0;
  let mtdOutflowCents = 0;
  let totalClearedInflowCents = 0;
  let totalClearedOutflowCents = 0;
  let pendingIn30Cents = 0;
  let pendingOut30Cents = 0;
  let pendingIn60Cents = 0;
  let pendingOut60Cents = 0;

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const costGroupTotals: Record<CostGroup, number> = {
    revenue: 0,
    direct_project: 0,
    overhead: 0,
    tax_gov: 0,
  };

  // Build 6 historical months + 2 forecast months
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

  const upcomingItems: (TransactionRow & { effectiveDue: string; isOverdue: boolean })[] = [];

  for (const t of transactions) {
    if (t.status === 'void' || t.txn_type === 'transfer') continue;

    if (t.status === 'cleared') {
      if (t.txn_type === 'inflow') {
        totalClearedInflowCents += t.amount_cents;
        if (t.txn_date.startsWith(currentMonth)) mtdInflowCents += t.amount_cents;
      } else {
        totalClearedOutflowCents += t.amount_cents;
        if (t.txn_date.startsWith(currentMonth)) mtdOutflowCents += t.amount_cents;
      }

      const cat = t.category_id ? categoryMap.get(t.category_id) : undefined;
      if (cat) {
        costGroupTotals[cat.cost_group] += t.amount_cents;
      }

      const pt = monthPoints.get(t.txn_date.slice(0, 7));
      if (pt && !pt.isForecast) {
        if (t.txn_type === 'inflow') pt.inflowCents += t.amount_cents;
        else pt.outflowCents += t.amount_cents;
        pt.netCents = pt.inflowCents - pt.outflowCents;
      }
    } else if (t.status === 'pending') {
      const due = t.due_date ?? t.txn_date;
      upcomingItems.push({ ...t, effectiveDue: due, isOverdue: due < todayIso });

      if (due <= in30Days) {
        if (t.txn_type === 'inflow') pendingIn30Cents += t.amount_cents;
        else pendingOut30Cents += t.amount_cents;
      }
      if (due <= in60Days) {
        if (t.txn_type === 'inflow') pendingIn60Cents += t.amount_cents;
        else pendingOut60Cents += t.amount_cents;
      }

      const pt = monthPoints.get(due.slice(0, 7));
      if (pt && pt.isForecast) {
        if (t.txn_type === 'inflow') pt.inflowCents += t.amount_cents;
        else pt.outflowCents += t.amount_cents;
        pt.netCents = pt.inflowCents - pt.outflowCents;
      }
    }
  }

  upcomingItems.sort((a, b) => a.effectiveDue.localeCompare(b.effectiveDue));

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
    pendingIn30Cents,
    pendingOut30Cents,
    projected30DayCents: liquidCashCents + pendingIn30Cents - pendingOut30Cents,
    projected60DayCents: liquidCashCents + pendingIn60Cents - pendingOut60Cents,
    costGroupTotals,
    monthlySeries: Array.from(monthPoints.values()),
    upcomingItems,
  };
}
