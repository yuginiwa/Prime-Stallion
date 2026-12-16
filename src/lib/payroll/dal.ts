import type { AccountRow, ProjectRow } from '@/domain/cashflow';
import type {
  PayAdvanceRow,
  PayAssignmentRow,
  PayDisputeRow,
  PayPaymentRow,
  PayRuleVersionRow,
  PayRunRow,
  PayStatementLine,
  PayProjectSplit,
  PayStatementRow,
  PayTimeSegmentRow,
  PayWorkerRateRow,
  PayWorkerRow,
} from '@/domain/payroll';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type PayrollDataset = {
  schemaReady: boolean;
  workers: PayWorkerRow[];
  rates: PayWorkerRateRow[];
  rules: PayRuleVersionRow[];
  assignments: PayAssignmentRow[];
  segments: PayTimeSegmentRow[];
  advances: PayAdvanceRow[];
  runs: PayRunRow[];
  statements: PayStatementRow[];
  payments: PayPaymentRow[];
  disputes: PayDisputeRow[];
  projects: ProjectRow[];
  accounts: AccountRow[];
  myWorker: PayWorkerRow | null;
};

const EMPTY_DATASET: PayrollDataset = {
  schemaReady: false,
  workers: [],
  rates: [],
  rules: [],
  assignments: [],
  segments: [],
  advances: [],
  runs: [],
  statements: [],
  payments: [],
  disputes: [],
  projects: [],
  accounts: [],
  myWorker: null,
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export async function getPayrollDataset(params: {
  userId: string;
  includeRestrictedFinancials: boolean;
}): Promise<PayrollDataset> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_DATASET;

  const [
    wRes,
    rateRes,
    ruleRes,
    asgRes,
    segRes,
    advRes,
    runRes,
    stmtRes,
    pmtRes,
    dispRes,
    projRes,
    accRes,
  ] = await Promise.all([
    supabase.from('pay_workers').select('*').order('employee_code', { ascending: true }),
    params.includeRestrictedFinancials
      ? supabase.from('pay_worker_rates').select('*').order('effective_from', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    supabase.from('pay_rule_versions').select('*').order('effective_from', { ascending: false }),
    supabase.from('pay_assignments').select('*').order('created_at', { ascending: false }),
    supabase
      .from('pay_time_segments')
      .select('*')
      .order('work_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300),
    params.includeRestrictedFinancials
      ? supabase.from('pay_advances').select('*').order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    params.includeRestrictedFinancials
      ? supabase.from('pay_runs').select('*').order('period_end', { ascending: false }).limit(50)
      : Promise.resolve({ data: [], error: null }),
    supabase.from('pay_statements').select('*').order('created_at', { ascending: false }).limit(200),
    params.includeRestrictedFinancials
      ? supabase.from('pay_payments').select('*').order('created_at', { ascending: false }).limit(200)
      : Promise.resolve({ data: [], error: null }),
    supabase.from('pay_disputes').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('cf_projects').select('*').eq('is_archived', false).order('code', { ascending: true }),
    params.includeRestrictedFinancials
      ? supabase.from('accounts').select('*').eq('is_archived', false).order('name', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (wRes.error || asgRes.error || segRes.error) {
    return {
      ...EMPTY_DATASET,
      schemaReady: false,
      projects: (projRes.data ?? []) as ProjectRow[],
    };
  }

  // Strip restricted bank details when caller is not authorized for financials (site view isolation!)
  const workers = ((wRes.data ?? []) as PayWorkerRow[]).map((w) =>
    params.includeRestrictedFinancials || w.user_profile_id === params.userId
      ? w
      : {
          ...w,
          bank_name: '',
          bank_account_masked: '',
          bank_beneficiary_name: '',
        },
  );

  const myWorker = workers.find((w) => w.user_profile_id === params.userId) ?? null;

  return {
    schemaReady: true,
    workers,
    rates: ((rateRes.data ?? []) as PayWorkerRateRow[]).map((r) => ({
      ...r,
      daily_rate_cents: num(r.daily_rate_cents),
      hourly_divisor: num(r.hourly_divisor) || 8,
      ot_ordinary_multiplier: num(r.ot_ordinary_multiplier) || 1.25,
    })),
    rules: (ruleRes.data ?? []) as PayRuleVersionRow[],
    assignments: (asgRes.data ?? []) as PayAssignmentRow[],
    segments: ((segRes.data ?? []) as PayTimeSegmentRow[]).map((s) => ({
      ...s,
      unpaid_break_minutes: num(s.unpaid_break_minutes),
      worked_minutes: num(s.worked_minutes),
      regular_minutes: num(s.regular_minutes),
      overtime_minutes: num(s.overtime_minutes),
      standby_minutes: num(s.standby_minutes),
      revision_no: num(s.revision_no) || 1,
    })),
    advances: ((advRes.data ?? []) as PayAdvanceRow[]).map((a) => ({
      ...a,
      principal_cents: num(a.principal_cents),
      recovered_cents: num(a.recovered_cents),
      installment_cap_cents: num(a.installment_cap_cents),
    })),
    runs: ((runRes.data ?? []) as PayRunRow[]).map((r) => ({
      ...r,
      revision_no: num(r.revision_no) || 1,
      total_gross_cents: num(r.total_gross_cents),
      total_deductions_cents: num(r.total_deductions_cents),
      total_advance_recovery_cents: num(r.total_advance_recovery_cents),
      total_net_cents: num(r.total_net_cents),
      total_employer_cost_cents: num(r.total_employer_cost_cents),
      exception_count: num(r.exception_count),
    })),
    statements: ((stmtRes.data ?? []) as PayStatementRow[]).map((st) => ({
      ...st,
      revision_no: num(st.revision_no) || 1,
      regular_minutes: num(st.regular_minutes),
      overtime_minutes: num(st.overtime_minutes),
      gross_cents: num(st.gross_cents),
      employee_deductions_cents: num(st.employee_deductions_cents),
      advance_recovery_cents: num(st.advance_recovery_cents),
      net_pay_cents: num(st.net_pay_cents),
      employer_cost_cents: num(st.employer_cost_cents),
      project_labor_cost_cents: num(st.project_labor_cost_cents),
      advance_balance_after_cents: num(st.advance_balance_after_cents),
      lines_json: Array.isArray(st.lines_json) ? (st.lines_json as PayStatementLine[]) : [],
      project_splits_json: Array.isArray(st.project_splits_json)
        ? (st.project_splits_json as PayProjectSplit[])
        : [],
      source_segment_revisions:
        st.source_segment_revisions && typeof st.source_segment_revisions === 'object'
          ? (st.source_segment_revisions as Record<string, number>)
          : {},
    })),
    payments: ((pmtRes.data ?? []) as PayPaymentRow[]).map((p) => ({
      ...p,
      attempt_no: num(p.attempt_no) || 1,
      expected_amount_cents: num(p.expected_amount_cents),
      settled_amount_cents: num(p.settled_amount_cents),
      proof_refs: Array.isArray(p.proof_refs) ? (p.proof_refs as string[]) : [],
    })),
    disputes: (dispRes.data ?? []) as PayDisputeRow[],
    projects: (projRes.data ?? []) as ProjectRow[],
    accounts: (accRes.data ?? []) as AccountRow[],
    myWorker,
  };
}
