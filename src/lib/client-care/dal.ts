import type { ProjectRow } from '@/domain/cashflow';
import type {
  AsCaseIssueRow,
  AsCaseRow,
  AsEvidenceRow,
  AsHandoverPackRow,
  AsWarrantyComponentRow,
  AsWorkOrderRow,
  CpDecisionResponseRow,
  CpDecisionRow,
  CpMembershipRow,
  CpMessageRow,
  CpPaymentProofRow,
  CpReleaseRow,
} from '@/domain/client-care';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ClientCareDataset = {
  schemaReady: boolean;
  memberships: CpMembershipRow[];
  handoverPacks: AsHandoverPackRow[];
  components: AsWarrantyComponentRow[];
  cases: AsCaseRow[];
  issues: AsCaseIssueRow[];
  workOrders: AsWorkOrderRow[];
  releases: CpReleaseRow[];
  decisions: CpDecisionRow[];
  decisionResponses: CpDecisionResponseRow[];
  paymentProofs: CpPaymentProofRow[];
  messages: CpMessageRow[];
  evidence: AsEvidenceRow[];
  projects: ProjectRow[];
};

const EMPTY_DATASET: ClientCareDataset = {
  schemaReady: false,
  memberships: [],
  handoverPacks: [],
  components: [],
  cases: [],
  issues: [],
  workOrders: [],
  releases: [],
  decisions: [],
  decisionResponses: [],
  paymentProofs: [],
  messages: [],
  evidence: [],
  projects: [],
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export async function getClientCareDataset(): Promise<ClientCareDataset> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_DATASET;

  const [
    memRes,
    packRes,
    compRes,
    caseRes,
    issRes,
    woRes,
    relRes,
    decRes,
    decRespRes,
    proofRes,
    msgRes,
    evRes,
    projRes,
  ] = await Promise.all([
    supabase.from('cp_memberships').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('as_handover_packs').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('as_warranty_components').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('as_cases').select('*').order('received_at', { ascending: false }).limit(250),
    supabase.from('as_case_issues').select('*').order('line_no', { ascending: true }).limit(500),
    supabase.from('as_work_orders').select('*').order('slot_date', { ascending: false }).limit(250),
    supabase.from('cp_releases').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('cp_decisions').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('cp_decision_responses').select('*').order('created_at', { ascending: false }).limit(400),
    supabase.from('cp_payment_proofs').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('cp_messages').select('*').order('created_at', { ascending: true }).limit(400),
    supabase.from('as_evidence').select('*').order('created_at', { ascending: false }).limit(300),
    supabase.from('cf_projects').select('*').eq('is_archived', false).order('code', { ascending: true }),
  ]);

  if (caseRes.error || memRes.error || compRes.error) {
    return {
      ...EMPTY_DATASET,
      schemaReady: false,
      projects: (projRes.data ?? []) as ProjectRow[],
    };
  }

  return {
    schemaReady: true,
    memberships: (memRes.data ?? []) as CpMembershipRow[],
    handoverPacks: ((packRes.data ?? []) as AsHandoverPackRow[]).map((p) => ({
      ...p,
      checklist_json: Array.isArray(p.checklist_json) ? p.checklist_json : [],
      open_punch_json: Array.isArray(p.open_punch_json) ? p.open_punch_json : [],
    })),
    components: ((compRes.data ?? []) as AsWarrantyComponentRow[]).map((c) => ({
      ...c,
      history_json: Array.isArray(c.history_json) ? c.history_json : [],
    })),
    cases: ((caseRes.data ?? []) as AsCaseRow[]).map((c) => ({
      ...c,
      revision_no: num(c.revision_no) || 1,
      admin_close_contact_attempts: num(c.admin_close_contact_attempts),
    })),
    issues: ((issRes.data ?? []) as AsCaseIssueRow[]).map((i) => ({
      ...i,
      line_no: num(i.line_no) || 1,
      client_charge_cents: num(i.client_charge_cents),
      optional_paid_cents: num(i.optional_paid_cents),
    })),
    workOrders: ((woRes.data ?? []) as AsWorkOrderRow[]).map((w) => ({
      ...w,
      parts_refs: Array.isArray(w.parts_refs) ? w.parts_refs : [],
      time_refs: Array.isArray(w.time_refs) ? w.time_refs : [],
    })),
    releases: ((relRes.data ?? []) as CpReleaseRow[]).map((r) => ({
      ...r,
      version_no: num(r.version_no) || 1,
      verified_pct: r.verified_pct === null || r.verified_pct === undefined ? null : num(r.verified_pct),
      planned_pct: r.planned_pct === null || r.planned_pct === undefined ? null : num(r.planned_pct),
      approved_files_json: Array.isArray(r.approved_files_json) ? r.approved_files_json : [],
    })),
    decisions: ((decRes.data ?? []) as CpDecisionRow[]).map((d) => ({
      ...d,
      required_quorum: num(d.required_quorum) || 1,
      version_no: num(d.version_no) || 1,
      price_impact_cents:
        d.price_impact_cents === null || d.price_impact_cents === undefined
          ? null
          : num(d.price_impact_cents),
      options_json: Array.isArray(d.options_json) ? d.options_json : [],
    })),
    decisionResponses: ((decRespRes.data ?? []) as CpDecisionResponseRow[]).map((r) => ({
      ...r,
      version_no: num(r.version_no) || 1,
    })),
    paymentProofs: ((proofRes.data ?? []) as CpPaymentProofRow[]).map((p) => ({
      ...p,
      gross_billing_cents: num(p.gross_billing_cents),
      retention_held_cents: num(p.retention_held_cents),
      prior_cleared_cents: num(p.prior_cleared_cents),
      claimed_amount_cents: num(p.claimed_amount_cents),
      matched_amount_cents: num(p.matched_amount_cents),
    })),
    messages: (msgRes.data ?? []) as CpMessageRow[],
    evidence: (evRes.data ?? []) as AsEvidenceRow[],
    projects: (projRes.data ?? []) as ProjectRow[],
  };
}
