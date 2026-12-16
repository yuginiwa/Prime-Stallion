import 'server-only';
import {
  DEFAULT_TEMPLATES,
  canAccessQuotation,
  type QuotationEventRow,
  type QuotationFileRow,
  type QuotationLineRow,
  type QuotationMilestoneRow,
  type QuotationRevisionRow,
  type QuotationRow,
  type QuotationTemplateRow,
} from '@/domain/quotations';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type QuotationListEntry = QuotationRow & {
  ownerName: string;
  preparerName: string;
  workingRevision: QuotationRevisionRow | null;
  issuedRevision: QuotationRevisionRow | null;
};

export type ImportableEstimateOption = {
  estimateId: string;
  estimateNo: string;
  clientName: string;
  projectName: string;
  municipality: string;
  province: string;
  revisionId: string;
  revisionNo: number;
  scenarioId: string;
  scenarioLabel: string;
  totalCents: number;
  totalAreaSqm: number;
};

export type QuotationsDashboardDataset = {
  quotations: QuotationListEntry[];
  templates: QuotationTemplateRow[];
  importableEstimates: ImportableEstimateOption[];
  todayIso: string;
  schemaReady: boolean;
};

export type QuotationDetailDataset = {
  quotation: QuotationRow;
  ownerName: string;
  preparerName: string;
  revisions: QuotationRevisionRow[];
  linesByRevision: Record<string, QuotationLineRow[]>;
  milestonesByRevision: Record<string, QuotationMilestoneRow[]>;
  events: QuotationEventRow[];
  files: QuotationFileRow[];
  templates: QuotationTemplateRow[];
  actorNames: Record<string, string>;
  todayIso: string;
};

function normalizeRevision(r: QuotationRevisionRow): QuotationRevisionRow {
  return {
    ...r,
    retention_pct: Number(r.retention_pct ?? 0),
    discount_cents: Number(r.discount_cents ?? 0),
    adjustment_cents: Number(r.adjustment_cents ?? 0),
    base_subtotal_cents: Number(r.base_subtotal_cents ?? 0),
    selected_options_cents: Number(r.selected_options_cents ?? 0),
    provisional_included_cents: Number(r.provisional_included_cents ?? 0),
    tax_cents: Number(r.tax_cents ?? 0),
    selected_total_cents: Number(r.selected_total_cents ?? 0),
    client_budget_cents:
      r.client_budget_cents !== null && r.client_budget_cents !== undefined
        ? Number(r.client_budget_cents)
        : null,
    decisions_list: Array.isArray(r.decisions_list) ? r.decisions_list : [],
    source_snapshot:
      r.source_snapshot && typeof r.source_snapshot === 'object' ? r.source_snapshot : {},
  };
}

function normalizeLine(l: QuotationLineRow): QuotationLineRow {
  return {
    ...l,
    quantity: Number(l.quantity ?? 0),
    deduction_qty: Number(l.deduction_qty ?? 0),
    rate_cents: l.rate_cents !== null && l.rate_cents !== undefined ? Number(l.rate_cents) : null,
    line_total_cents: Number(l.line_total_cents ?? 0),
  };
}

function normalizeMilestone(m: QuotationMilestoneRow): QuotationMilestoneRow {
  return {
    ...m,
    share_pct: m.share_pct !== null && m.share_pct !== undefined ? Number(m.share_pct) : null,
    fixed_amount_cents:
      m.fixed_amount_cents !== null && m.fixed_amount_cents !== undefined
        ? Number(m.fixed_amount_cents)
        : null,
    allocated_gross_cents: Number(m.allocated_gross_cents ?? 0),
    retention_withheld_cents: Number(m.retention_withheld_cents ?? 0),
    net_due_cents: Number(m.net_due_cents ?? 0),
  };
}

function normalizeTemplate(t: QuotationTemplateRow): QuotationTemplateRow {
  return {
    ...t,
    default_decisions: Array.isArray(t.default_decisions) ? t.default_decisions : [],
    default_milestones: Array.isArray(t.default_milestones) ? t.default_milestones : [],
    scope_sections: Array.isArray(t.scope_sections) ? t.scope_sections : [],
  };
}

export async function getImportableEstimates(): Promise<ImportableEstimateOption[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data: ests, error } = await supabase
    .from('est_estimates')
    .select('id, estimate_no, client_name, project_name, municipality, province, current_revision_no, latest_status')
    .in('latest_status', ['approved', 'issued', 'draft'])
    .eq('is_archived', false)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error || !ests || ests.length === 0) return [];

  const estIds = ests.map((e) => e.id);
  const { data: revs } = await supabase
    .from('est_revisions')
    .select('id, estimate_id, revision_no, selected_scenario_id')
    .in('estimate_id', estIds);

  const revIds = (revs ?? []).map((r) => r.id);
  const { data: scens } =
    revIds.length > 0
      ? await supabase
          .from('est_scenarios')
          .select('id, revision_id, label, preliminary_total_cents, total_area_sqm')
          .in('revision_id', revIds)
      : { data: [] };

  const results: ImportableEstimateOption[] = [];
  for (const e of ests) {
    const rev = (revs ?? []).find(
      (r) => r.estimate_id === e.id && r.revision_no === e.current_revision_no,
    );
    if (!rev) continue;
    const revScens = (scens ?? []).filter((s) => s.revision_id === rev.id);
    const scen = revScens.find((s) => s.id === rev.selected_scenario_id) ?? revScens[0];
    if (!scen) continue;

    results.push({
      estimateId: e.id,
      estimateNo: e.estimate_no,
      clientName: e.client_name || 'Client',
      projectName: e.project_name,
      municipality: e.municipality,
      province: e.province,
      revisionId: rev.id,
      revisionNo: rev.revision_no,
      scenarioId: scen.id,
      scenarioLabel: scen.label,
      totalCents: Number(scen.preliminary_total_cents ?? 0),
      totalAreaSqm: Number(scen.total_area_sqm ?? 0),
    });
  }
  return results;
}

export async function getQuotationTemplatesDataset(
  nextPath = '/quotations/settings',
): Promise<{
  templates: QuotationTemplateRow[];
  importableEstimates: ImportableEstimateOption[];
  todayIso: string;
  schemaReady: boolean;
}> {
  await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      templates: DEFAULT_TEMPLATES,
      importableEstimates: [],
      todayIso,
      schemaReady: false,
    };
  }

  const [tplRes, importableEstimates] = await Promise.all([
    supabase.from('qtn_templates').select('*').order('code', { ascending: true }),
    getImportableEstimates(),
  ]);

  if (tplRes.error) {
    return {
      templates: DEFAULT_TEMPLATES,
      importableEstimates,
      todayIso,
      schemaReady: false,
    };
  }

  const templates = ((tplRes.data ?? []) as QuotationTemplateRow[]).map(normalizeTemplate);
  return {
    templates: templates.length > 0 ? templates : DEFAULT_TEMPLATES,
    importableEstimates,
    todayIso,
    schemaReady: true,
  };
}

export async function getQuotationsDashboardDataset(
  nextPath = '/quotations',
): Promise<QuotationsDashboardDataset> {
  const session = await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      quotations: [],
      templates: DEFAULT_TEMPLATES,
      importableEstimates: [],
      todayIso,
      schemaReady: false,
    };
  }

  const [qtnRes, revRes, tplRes, profilesRes, importableEstimates] = await Promise.all([
    supabase
      .from('qtn_quotations')
      .select('*')
      .eq('is_archived', false)
      .order('updated_at', { ascending: false })
      .limit(300),
    supabase
      .from('qtn_revisions')
      .select('*')
      .order('revision_no', { ascending: false })
      .limit(600),
    supabase.from('qtn_templates').select('*').order('code', { ascending: true }),
    supabase.from('user_profiles').select('id, full_name'),
    getImportableEstimates(),
  ]);

  if (qtnRes.error) {
    return {
      quotations: [],
      templates: DEFAULT_TEMPLATES,
      importableEstimates,
      todayIso,
      schemaReady: false,
    };
  }

  const nameMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; full_name: string }>).map((p) => [
      p.id,
      p.full_name,
    ]),
  );
  const revisions = ((revRes.data ?? []) as QuotationRevisionRow[]).map(normalizeRevision);
  const templates = ((tplRes.data ?? []) as QuotationTemplateRow[]).map(normalizeTemplate);

  const rawQuotations = ((qtnRes.data ?? []) as QuotationRow[]).filter((q) =>
    canAccessQuotation(session.profile.role, session.userId, q),
  );

  const quotations: QuotationListEntry[] = rawQuotations.map((q) => {
    const qRevs = revisions.filter((r) => r.quotation_id === q.id);
    const workingRevision =
      qRevs.find((r) => r.revision_no === q.current_draft_rev_no) ?? qRevs[0] ?? null;
    const issuedRevision = q.current_issued_rev_no
      ? qRevs.find((r) => r.revision_no === q.current_issued_rev_no) ?? null
      : null;

    return {
      ...q,
      ownerName: nameMap.get(q.owner_id) ?? 'Prime Stallion Team',
      preparerName: nameMap.get(q.preparer_id) ?? 'Prime Stallion Team',
      workingRevision,
      issuedRevision,
    };
  });

  return {
    quotations,
    templates: templates.length > 0 ? templates : DEFAULT_TEMPLATES,
    importableEstimates,
    todayIso,
    schemaReady: true,
  };
}

export async function getQuotationDetail(
  quotationId: string,
  nextPath?: string,
): Promise<QuotationDetailDataset | null> {
  const session = await requireCashflowSession({ nextPath: nextPath ?? `/quotations/${quotationId}` });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: qData, error: qErr } = await supabase
    .from('qtn_quotations')
    .select('*')
    .eq('id', quotationId)
    .maybeSingle<QuotationRow>();

  if (qErr || !qData || !canAccessQuotation(session.profile.role, session.userId, qData)) {
    return null;
  }

  const [revRes, eventsRes, filesRes, tplRes, profilesRes] = await Promise.all([
    supabase
      .from('qtn_revisions')
      .select('*')
      .eq('quotation_id', qData.id)
      .order('revision_no', { ascending: false }),
    supabase
      .from('qtn_events')
      .select('*')
      .eq('quotation_id', qData.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('qtn_files')
      .select('*')
      .eq('quotation_id', qData.id)
      .order('created_at', { ascending: false }),
    supabase.from('qtn_templates').select('*').order('code', { ascending: true }),
    supabase.from('user_profiles').select('id, full_name'),
  ]);

  const revisions = ((revRes.data ?? []) as QuotationRevisionRow[]).map(normalizeRevision);
  const revIds = revisions.map((r) => r.id);

  let allLines: QuotationLineRow[] = [];
  let allMilestones: QuotationMilestoneRow[] = [];

  if (revIds.length > 0) {
    const [linesRes, msRes] = await Promise.all([
      supabase
        .from('qtn_lines')
        .select('*')
        .in('revision_id', revIds)
        .order('sort_order', { ascending: true }),
      supabase
        .from('qtn_milestones')
        .select('*')
        .in('revision_id', revIds)
        .order('sort_order', { ascending: true }),
    ]);
    allLines = ((linesRes.data ?? []) as QuotationLineRow[]).map(normalizeLine);
    allMilestones = ((msRes.data ?? []) as QuotationMilestoneRow[]).map(normalizeMilestone);
  }

  const linesByRevision: Record<string, QuotationLineRow[]> = {};
  for (const l of allLines) {
    if (!linesByRevision[l.revision_id]) linesByRevision[l.revision_id] = [];
    linesByRevision[l.revision_id].push(l);
  }

  const milestonesByRevision: Record<string, QuotationMilestoneRow[]> = {};
  for (const m of allMilestones) {
    if (!milestonesByRevision[m.revision_id]) milestonesByRevision[m.revision_id] = [];
    milestonesByRevision[m.revision_id].push(m);
  }

  const actorNames: Record<string, string> = {};
  for (const p of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    actorNames[p.id] = p.full_name;
  }

  const templates = ((tplRes.data ?? []) as QuotationTemplateRow[]).map(normalizeTemplate);

  return {
    quotation: qData,
    ownerName: actorNames[qData.owner_id] ?? 'Prime Stallion Team',
    preparerName: actorNames[qData.preparer_id] ?? 'Prime Stallion Team',
    revisions,
    linesByRevision,
    milestonesByRevision,
    events: (eventsRes.data ?? []) as QuotationEventRow[],
    files: (filesRes.data ?? []) as QuotationFileRow[],
    templates: templates.length > 0 ? templates : DEFAULT_TEMPLATES,
    actorNames,
    todayIso,
  };
}
