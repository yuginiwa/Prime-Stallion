import 'server-only';
import type { ProjectRow } from '@/domain/cashflow';
import {
  canAccessQuantitySet,
  compareQuantityRevisions,
  computeSupplyNetting,
  evaluateQuantityRevision,
  type QtyFileRow,
  type QtyItemResourceRow,
  type QtyMaterialLibraryRow,
  type QtyMaterialRequestRow,
  type QtyMeasurementRow,
  type QtyRevisionRow,
  type QtySetRow,
  type QtySupplySnapshotRow,
  type QtyWorkItemRow,
  type QtyWorkTemplateRow,
  type QuantityRevisionEvaluation,
  type RevisionComparisonDiff,
  type SupplyNettingSummary,
} from '@/domain/quantities';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type QuantitiesDashboardItem = {
  set: QtySetRow;
  activeRevision: QtyRevisionRow | null;
  evaluation: QuantityRevisionEvaluation;
  netting: SupplyNettingSummary;
  unverifiedCount: number;
  priceAlertCount: number;
  timingGapCount: number;
};

export type QuantitiesDashboardDataset = {
  items: QuantitiesDashboardItem[];
  cfProjects: ProjectRow[];
  pmProjects: Array<{ id: string; cf_project_id: string; municipality: string }>;
  quotations: Array<{ id: string; quotation_no: string; project_name: string }>;
  estimates: Array<{ id: string; estimate_no: string; project_name: string }>;
  templates: QtyWorkTemplateRow[];
  materials: QtyMaterialLibraryRow[];
  todayIso: string;
  schemaReady: boolean;
};

export type QuantitySetDetailDataset = {
  set: QtySetRow;
  revisions: QtyRevisionRow[];
  activeRevision: QtyRevisionRow;
  previousRevision: QtyRevisionRow | null;
  workItems: QtyWorkItemRow[];
  measurements: QtyMeasurementRow[];
  resources: QtyItemResourceRow[];
  snapshots: QtySupplySnapshotRow[];
  requests: QtyMaterialRequestRow[];
  files: QtyFileRow[];
  evaluation: QuantityRevisionEvaluation;
  previousEvaluation: QuantityRevisionEvaluation | null;
  revisionDiff: RevisionComparisonDiff | null;
  netting: SupplyNettingSummary;
  libraryMaterials: QtyMaterialLibraryRow[];
  templates: QtyWorkTemplateRow[];
  actorNames: Record<string, string>;
  todayIso: string;
};

function normMaterial(m: QtyMaterialLibraryRow): QtyMaterialLibraryRow {
  return {
    ...m,
    pack_content: Number(m.pack_content ?? 1),
    min_order_packs: Number(m.min_order_packs ?? 0),
    unit_price_cents: Number(m.unit_price_cents ?? 0),
    lead_time_days: Number(m.lead_time_days ?? 0),
  };
}

function normWorkItem(w: QtyWorkItemRow): QtyWorkItemRow {
  return {
    ...w,
    preliminary_area_qty: Number(w.preliminary_area_qty ?? 0),
    labor_rate_cents: Number(w.labor_rate_cents ?? 0),
    equipment_fixed_cents: Number(w.equipment_fixed_cents ?? 0),
    subcontract_rate_cents: Number(w.subcontract_rate_cents ?? 0),
    selling_rate_cents: Number(w.selling_rate_cents ?? 0),
    markup_or_margin_pct: Number(w.markup_or_margin_pct ?? 0),
  };
}

function normMeasurement(m: QtyMeasurementRow): QtyMeasurementRow {
  return {
    ...m,
    length_m: Number(m.length_m ?? 0),
    width_m: Number(m.width_m ?? 0),
    depth_m: Number(m.depth_m ?? 1),
    repeat_count: Number(m.repeat_count ?? 1),
    deduction_qty: Number(m.deduction_qty ?? 0),
    direct_qty: Number(m.direct_qty ?? 0),
    net_qty: Number(m.net_qty ?? 0),
  };
}

function normResource(r: QtyItemResourceRow): QtyItemResourceRow {
  return {
    ...r,
    consumption_per_unit: Number(r.consumption_per_unit ?? 0),
    waste_pct: Number(r.waste_pct ?? 0),
    pack_content: Number(r.pack_content ?? 1),
    min_order_packs: Number(r.min_order_packs ?? 0),
    price_per_pack_cents: Number(r.price_per_pack_cents ?? 0),
  };
}

function normSnapshot(s: QtySupplySnapshotRow): QtySupplySnapshotRow {
  return {
    ...s,
    available_stock_packs: Number(s.available_stock_packs ?? 0),
    confirmed_inbound_packs: Number(s.confirmed_inbound_packs ?? 0),
    prior_issued_packs: Number(s.prior_issued_packs ?? 0),
    returned_accepted_packs: Number(s.returned_accepted_packs ?? 0),
    damaged_packs: Number(s.damaged_packs ?? 0),
    prior_open_request_packs: Number(s.prior_open_request_packs ?? 0),
  };
}

function normTemplate(t: QtyWorkTemplateRow): QtyWorkTemplateRow {
  return {
    ...t,
    default_labor_rate_cents: Number(t.default_labor_rate_cents ?? 0),
    default_equipment_fixed_cents: Number(t.default_equipment_fixed_cents ?? 0),
    default_selling_rate_cents: Number(t.default_selling_rate_cents ?? 0),
    resource_rules: Array.isArray(t.resource_rules) ? t.resource_rules : [],
  };
}

export async function getQuantitiesDashboardDataset(
  nextPath = '/quantities',
): Promise<QuantitiesDashboardDataset> {
  const session = await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      items: [],
      cfProjects: [],
      pmProjects: [],
      quotations: [],
      estimates: [],
      templates: [],
      materials: [],
      todayIso,
      schemaReady: false,
    };
  }

  const [setsRes, revRes, wiRes, measRes, resRes, snapRes, cfRes, pmRes, qtnRes, estRes, tmplRes, matRes] =
    await Promise.all([
      supabase.from('qty_sets').select('*').eq('is_archived', false).order('updated_at', { ascending: false }),
      supabase.from('qty_revisions').select('*').order('revision_no', { ascending: false }),
      supabase.from('qty_work_items').select('*').order('sort_order', { ascending: true }),
      supabase.from('qty_measurements').select('*').order('sort_order', { ascending: true }),
      supabase.from('qty_item_resources').select('*').order('sort_order', { ascending: true }),
      supabase.from('qty_supply_snapshots').select('*'),
      supabase.from('cf_projects').select('*').order('name', { ascending: true }),
      supabase.from('pm_projects').select('id, cf_project_id, municipality'),
      supabase.from('qtn_quotations').select('id, quotation_no, project_name').eq('is_archived', false),
      supabase.from('est_estimates').select('id, estimate_no, project_name').eq('is_archived', false),
      supabase.from('qty_work_templates').select('*').eq('is_active', true).order('trade', { ascending: true }),
      supabase.from('qty_materials_library').select('*').eq('is_active', true).order('material_code', { ascending: true }),
    ]);

  const cfProjects = ((cfRes.data ?? []) as ProjectRow[]).filter(
    (p) => !p.is_archived && p.code.toUpperCase() !== 'PS-OVERHEAD',
  );

  if (setsRes.error) {
    return {
      items: [],
      cfProjects,
      pmProjects: (pmRes.data ?? []) as Array<{ id: string; cf_project_id: string; municipality: string }>,
      quotations: (qtnRes.data ?? []) as Array<{ id: string; quotation_no: string; project_name: string }>,
      estimates: (estRes.data ?? []) as Array<{ id: string; estimate_no: string; project_name: string }>,
      templates: [],
      materials: [],
      todayIso,
      schemaReady: false,
    };
  }

  const allRevs = (revRes.data ?? []) as QtyRevisionRow[];
  const allWorkItems = ((wiRes.data ?? []) as QtyWorkItemRow[]).map(normWorkItem);
  const allMeas = ((measRes.data ?? []) as QtyMeasurementRow[]).map(normMeasurement);
  const allRes = ((resRes.data ?? []) as QtyItemResourceRow[]).map(normResource);
  const allSnaps = ((snapRes.data ?? []) as QtySupplySnapshotRow[]).map(normSnapshot);

  const visibleSets = ((setsRes.data ?? []) as QtySetRow[]).filter((s) =>
    canAccessQuantitySet(session.profile.role, session.userId, s),
  );

  const items: QuantitiesDashboardItem[] = visibleSets.map((set) => {
    const setRevs = allRevs.filter((r) => r.qty_set_id === set.id);
    const activeRevision =
      setRevs.find((r) => r.revision_no === set.current_rev_no) ?? setRevs[0] ?? null;
    const revItems = activeRevision
      ? allWorkItems.filter((w) => w.revision_id === activeRevision.id)
      : [];
    const revMeas = activeRevision
      ? allMeas.filter((m) => m.revision_id === activeRevision.id)
      : [];
    const revRes = activeRevision
      ? allRes.filter((r) => r.revision_id === activeRevision.id)
      : [];
    const setSnaps = allSnaps.filter((s) => s.qty_set_id === set.id);

    const evaluation = evaluateQuantityRevision({
      workItems: revItems,
      measurements: revMeas,
      resources: revRes,
      todayIso,
    });
    const netting = computeSupplyNetting({
      bomGroups: evaluation.bomGroups,
      snapshots: setSnaps,
      needDateIso: activeRevision?.need_date || todayIso,
    });

    const unverifiedCount = revMeas.filter((m) => m.verification_state !== 'verified').length;
    const priceAlertCount = evaluation.bomGroups.filter(
      (b) => b.priceMissing || b.priceExpired,
    ).length;

    return {
      set,
      activeRevision,
      evaluation,
      netting,
      unverifiedCount,
      priceAlertCount,
      timingGapCount: netting.timingGaps.length,
    };
  });

  return {
    items,
    cfProjects,
    pmProjects: (pmRes.data ?? []) as Array<{ id: string; cf_project_id: string; municipality: string }>,
    quotations: (qtnRes.data ?? []) as Array<{ id: string; quotation_no: string; project_name: string }>,
    estimates: (estRes.data ?? []) as Array<{ id: string; estimate_no: string; project_name: string }>,
    templates: ((tmplRes.data ?? []) as QtyWorkTemplateRow[]).map(normTemplate),
    materials: ((matRes.data ?? []) as QtyMaterialLibraryRow[]).map(normMaterial),
    todayIso,
    schemaReady: true,
  };
}

export async function getQuantitySetDetail(
  qtySetId: string,
  selectedRevNo?: number,
  nextPath?: string,
): Promise<QuantitySetDetailDataset | null> {
  const session = await requireCashflowSession({ nextPath: nextPath ?? `/quantities/${qtySetId}/takeoff` });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: setRow, error: setErr } = await supabase
    .from('qty_sets')
    .select('*')
    .eq('id', qtySetId)
    .maybeSingle<QtySetRow>();

  if (setErr || !setRow) return null;
  if (!canAccessQuantitySet(session.profile.role, session.userId, setRow)) return null;

  const [revRes, wiRes, measRes, resRes, snapRes, reqRes, filesRes, libRes, tmplRes, profRes] =
    await Promise.all([
      supabase.from('qty_revisions').select('*').eq('qty_set_id', qtySetId).order('revision_no', { ascending: false }),
      supabase.from('qty_work_items').select('*').eq('qty_set_id', qtySetId).order('sort_order', { ascending: true }),
      supabase.from('qty_measurements').select('*').eq('qty_set_id', qtySetId).order('sort_order', { ascending: true }),
      supabase.from('qty_item_resources').select('*').eq('qty_set_id', qtySetId).order('sort_order', { ascending: true }),
      supabase.from('qty_supply_snapshots').select('*').eq('qty_set_id', qtySetId),
      supabase.from('qty_material_requests').select('*').eq('qty_set_id', qtySetId).order('created_at', { ascending: false }),
      supabase.from('qty_files').select('*').eq('qty_set_id', qtySetId).order('created_at', { ascending: false }),
      supabase.from('qty_materials_library').select('*').eq('is_active', true).order('material_code', { ascending: true }),
      supabase.from('qty_work_templates').select('*').eq('is_active', true).order('trade', { ascending: true }),
      supabase.from('user_profiles').select('id, full_name'),
    ]);

  const revisions = (revRes.data ?? []) as QtyRevisionRow[];
  if (revisions.length === 0) return null;

  const activeRevision =
    (selectedRevNo ? revisions.find((r) => r.revision_no === selectedRevNo) : null) ??
    revisions.find((r) => r.revision_no === setRow.current_rev_no) ??
    revisions[0];

  const previousRevision =
    revisions.find((r) => r.revision_no === activeRevision.revision_no - 1) ?? null;

  const allWorkItems = ((wiRes.data ?? []) as QtyWorkItemRow[]).map(normWorkItem);
  const allMeas = ((measRes.data ?? []) as QtyMeasurementRow[]).map(normMeasurement);
  const allRes = ((resRes.data ?? []) as QtyItemResourceRow[]).map(normResource);
  const snapshots = ((snapRes.data ?? []) as QtySupplySnapshotRow[]).map(normSnapshot);

  const workItems = allWorkItems.filter((w) => w.revision_id === activeRevision.id);
  const measurements = allMeas.filter((m) => m.revision_id === activeRevision.id);
  const resources = allRes.filter((r) => r.revision_id === activeRevision.id);

  const evaluation = evaluateQuantityRevision({
    workItems,
    measurements,
    resources,
    todayIso,
  });

  let previousEvaluation: QuantityRevisionEvaluation | null = null;
  let revisionDiff: RevisionComparisonDiff | null = null;
  if (previousRevision) {
    previousEvaluation = evaluateQuantityRevision({
      workItems: allWorkItems.filter((w) => w.revision_id === previousRevision.id),
      measurements: allMeas.filter((m) => m.revision_id === previousRevision.id),
      resources: allRes.filter((r) => r.revision_id === previousRevision.id),
      todayIso,
    });
    revisionDiff = compareQuantityRevisions(previousEvaluation, evaluation);
  }

  const netting = computeSupplyNetting({
    bomGroups: evaluation.bomGroups,
    snapshots,
    needDateIso: activeRevision.need_date || todayIso,
  });

  const actorNames: Record<string, string> = {};
  for (const p of (profRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    actorNames[p.id] = p.full_name;
  }

  return {
    set: setRow,
    revisions,
    activeRevision,
    previousRevision,
    workItems,
    measurements,
    resources,
    snapshots,
    requests: ((reqRes.data ?? []) as QtyMaterialRequestRow[]).map((r) => ({
      ...r,
      total_estimated_cents: Number(r.total_estimated_cents ?? 0),
      lines_snapshot: Array.isArray(r.lines_snapshot) ? r.lines_snapshot : [],
    })),
    files: (filesRes.data ?? []) as QtyFileRow[],
    evaluation,
    previousEvaluation,
    revisionDiff,
    netting,
    libraryMaterials: ((libRes.data ?? []) as QtyMaterialLibraryRow[]).map(normMaterial),
    templates: ((tmplRes.data ?? []) as QtyWorkTemplateRow[]).map(normTemplate),
    actorNames,
    todayIso,
  };
}

export async function getQuantitiesLibraryDataset(nextPath = '/quantities/library') {
  await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { materials: [] as QtyMaterialLibraryRow[], templates: [] as QtyWorkTemplateRow[], todayIso, schemaReady: false };
  }

  const [matRes, tmplRes] = await Promise.all([
    supabase.from('qty_materials_library').select('*').order('material_code', { ascending: true }),
    supabase.from('qty_work_templates').select('*').order('trade', { ascending: true }),
  ]);

  if (matRes.error) {
    return { materials: [] as QtyMaterialLibraryRow[], templates: [] as QtyWorkTemplateRow[], todayIso, schemaReady: false };
  }

  return {
    materials: ((matRes.data ?? []) as QtyMaterialLibraryRow[]).map(normMaterial),
    templates: ((tmplRes.data ?? []) as QtyWorkTemplateRow[]).map(normTemplate),
    todayIso,
    schemaReady: true,
  };
}
