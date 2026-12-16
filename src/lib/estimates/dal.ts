import 'server-only';
import {
  SAMPLE_EXAMPLE_RATES,
  canAccessEstimate,
  type EstimateEventRow,
  type EstimateFileRow,
  type EstimateRevisionRow,
  type EstimateRow,
  type EstimateScenarioLineRow,
  type EstimateScenarioRow,
  type RateVersionRow,
} from '@/domain/estimates';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type EstimateListEntry = EstimateRow & {
  ownerName: string;
  latestRevision: EstimateRevisionRow | null;
  selectedScenario: EstimateScenarioRow | null;
  needsPriceRefresh: boolean;
};

export type EstimatesDashboardDataset = {
  estimates: EstimateListEntry[];
  rates: RateVersionRow[];
  todayIso: string;
  schemaReady: boolean;
};

export type EstimateDetailDataset = {
  estimate: EstimateRow;
  ownerName: string;
  revisions: EstimateRevisionRow[];
  scenariosByRevision: Record<string, EstimateScenarioRow[]>;
  linesByScenario: Record<string, EstimateScenarioLineRow[]>;
  events: EstimateEventRow[];
  files: EstimateFileRow[];
  rates: RateVersionRow[];
  actorNames: Record<string, string>;
  todayIso: string;
};

function normalizeRateRow(row: RateVersionRow): RateVersionRow {
  return {
    ...row,
    rate_cents: Number(row.rate_cents ?? 0),
    spec_rows: Array.isArray(row.spec_rows) ? row.spec_rows : [],
  };
}

function normalizeEstimateRow(row: EstimateRow): EstimateRow {
  return {
    ...row,
    lot_area_sqm: row.lot_area_sqm !== null && row.lot_area_sqm !== undefined ? Number(row.lot_area_sqm) : null,
  };
}

function normalizeRevisionRow(row: EstimateRevisionRow): EstimateRevisionRow {
  return {
    ...row,
    client_budget_cents:
      row.client_budget_cents !== null && row.client_budget_cents !== undefined
        ? Number(row.client_budget_cents)
        : null,
    declared_total_sqm:
      row.declared_total_sqm !== null && row.declared_total_sqm !== undefined
        ? Number(row.declared_total_sqm)
        : null,
  };
}

function normalizeScenarioRow(row: EstimateScenarioRow): EstimateScenarioRow {
  return {
    ...row,
    total_area_sqm: Number(row.total_area_sqm ?? 0),
    footprint_sqm:
      row.footprint_sqm !== null && row.footprint_sqm !== undefined
        ? Number(row.footprint_sqm)
        : null,
    building_subtotal_cents: Number(row.building_subtotal_cents ?? 0),
    extras_subtotal_cents: Number(row.extras_subtotal_cents ?? 0),
    allowances_subtotal_cents: Number(row.allowances_subtotal_cents ?? 0),
    adjustments_cents: Number(row.adjustments_cents ?? 0),
    discounts_cents: Number(row.discounts_cents ?? 0),
    tax_cents: Number(row.tax_cents ?? 0),
    preliminary_total_cents: Number(row.preliminary_total_cents ?? 0),
    budget_diff_cents:
      row.budget_diff_cents !== null && row.budget_diff_cents !== undefined
        ? Number(row.budget_diff_cents)
        : null,
    warnings: Array.isArray(row.warnings) ? row.warnings : [],
  };
}

function normalizeLineRow(row: EstimateScenarioLineRow): EstimateScenarioLineRow {
  return {
    ...row,
    quantity: Number(row.quantity ?? 0),
    length_m: row.length_m !== null && row.length_m !== undefined ? Number(row.length_m) : null,
    width_m: row.width_m !== null && row.width_m !== undefined ? Number(row.width_m) : null,
    deduction_qty: Number(row.deduction_qty ?? 0),
    rate_snapshot_cents:
      row.rate_snapshot_cents !== null && row.rate_snapshot_cents !== undefined
        ? Number(row.rate_snapshot_cents)
        : null,
    line_total_cents: Number(row.line_total_cents ?? 0),
  };
}

export async function getRatesDataset(nextPath = '/estimates/settings/rates'): Promise<{
  rates: RateVersionRow[];
  todayIso: string;
  schemaReady: boolean;
}> {
  await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { rates: SAMPLE_EXAMPLE_RATES, todayIso, schemaReady: false };
  }

  const { data, error } = await supabase
    .from('est_rate_versions')
    .select('*')
    .order('status', { ascending: true })
    .order('project_type', { ascending: true })
    .order('package_name', { ascending: true })
    .order('municipality', { ascending: true });

  if (error) {
    return { rates: SAMPLE_EXAMPLE_RATES, todayIso, schemaReady: false };
  }

  const rates = ((data ?? []) as RateVersionRow[]).map(normalizeRateRow);
  return {
    rates: rates.length > 0 ? rates : SAMPLE_EXAMPLE_RATES,
    todayIso,
    schemaReady: true,
  };
}

export async function getEstimatesDashboardDataset(
  nextPath = '/estimates',
): Promise<EstimatesDashboardDataset> {
  const session = await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { estimates: [], rates: SAMPLE_EXAMPLE_RATES, todayIso, schemaReady: false };
  }

  const [estRes, revRes, scenRes, ratesRes, profilesRes] = await Promise.all([
    supabase
      .from('est_estimates')
      .select('*')
      .eq('is_archived', false)
      .order('updated_at', { ascending: false })
      .limit(300),
    supabase
      .from('est_revisions')
      .select('*')
      .order('revision_no', { ascending: false })
      .limit(600),
    supabase
      .from('est_scenarios')
      .select('*')
      .order('sort_order', { ascending: true })
      .limit(1000),
    supabase
      .from('est_rate_versions')
      .select('*')
      .order('status', { ascending: true })
      .order('package_name', { ascending: true }),
    supabase.from('user_profiles').select('id, full_name'),
  ]);

  if (estRes.error || ratesRes.error) {
    return { estimates: [], rates: SAMPLE_EXAMPLE_RATES, todayIso, schemaReady: false };
  }

  const rates = ((ratesRes.data ?? []) as RateVersionRow[]).map(normalizeRateRow);
  const nameMap = new Map(
    ((profilesRes.data ?? []) as Array<{ id: string; full_name: string }>).map((p) => [
      p.id,
      p.full_name,
    ]),
  );

  const revisions = ((revRes.data ?? []) as EstimateRevisionRow[]).map(normalizeRevisionRow);
  const scenarios = ((scenRes.data ?? []) as EstimateScenarioRow[]).map(normalizeScenarioRow);

  const latestApprovedRateDate = rates
    .filter((r) => r.status === 'approved')
    .map((r) => r.effective_from)
    .sort()
    .pop();

  const rawEstimates = ((estRes.data ?? []) as EstimateRow[])
    .map(normalizeEstimateRow)
    .filter((est) => canAccessEstimate(session.profile.role, session.userId, est));

  const list: EstimateListEntry[] = rawEstimates.map((est) => {
    const estRevs = revisions.filter((r) => r.estimate_id === est.id);
    const latestRevision =
      estRevs.find((r) => r.revision_no === est.current_revision_no) ?? estRevs[0] ?? null;
    const revScenarios = latestRevision
      ? scenarios.filter((s) => s.revision_id === latestRevision.id)
      : [];
    const selectedScenario =
      revScenarios.find((s) => s.id === latestRevision?.selected_scenario_id) ??
      revScenarios[0] ??
      null;

    const needsPriceRefresh = Boolean(
      selectedScenario &&
        (selectedScenario.uses_sample_rates ||
          selectedScenario.needs_rate_review ||
          (latestApprovedRateDate && selectedScenario.pricing_date < latestApprovedRateDate)),
    );

    return {
      ...est,
      ownerName: nameMap.get(est.owner_id) ?? 'Prime Stallion Team',
      latestRevision,
      selectedScenario,
      needsPriceRefresh,
    };
  });

  return {
    estimates: list,
    rates: rates.length > 0 ? rates : SAMPLE_EXAMPLE_RATES,
    todayIso,
    schemaReady: true,
  };
}

export async function getEstimateDetail(
  estimateId: string,
  nextPath?: string,
): Promise<EstimateDetailDataset | null> {
  const session = await requireCashflowSession({ nextPath: nextPath ?? `/estimates/${estimateId}` });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: estData, error: estErr } = await supabase
    .from('est_estimates')
    .select('*')
    .eq('id', estimateId)
    .maybeSingle<EstimateRow>();

  if (estErr || !estData) return null;

  const estimate = normalizeEstimateRow(estData);
  // Server-side E15 enforcement in addition to RLS
  if (!canAccessEstimate(session.profile.role, session.userId, estimate)) {
    return null;
  }

  const [revRes, eventsRes, filesRes, ratesRes, profilesRes] = await Promise.all([
    supabase
      .from('est_revisions')
      .select('*')
      .eq('estimate_id', estimate.id)
      .order('revision_no', { ascending: false }),
    supabase
      .from('est_events')
      .select('*')
      .eq('estimate_id', estimate.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('est_files')
      .select('*')
      .eq('estimate_id', estimate.id)
      .order('created_at', { ascending: false }),
    supabase.from('est_rate_versions').select('*').order('package_name', { ascending: true }),
    supabase.from('user_profiles').select('id, full_name'),
  ]);

  const revisions = ((revRes.data ?? []) as EstimateRevisionRow[]).map(normalizeRevisionRow);
  const revIds = revisions.map((r) => r.id);

  let scenarios: EstimateScenarioRow[] = [];
  let lines: EstimateScenarioLineRow[] = [];

  if (revIds.length > 0) {
    const scenRes = await supabase
      .from('est_scenarios')
      .select('*')
      .in('revision_id', revIds)
      .order('sort_order', { ascending: true });
    scenarios = ((scenRes.data ?? []) as EstimateScenarioRow[]).map(normalizeScenarioRow);

    const scenIds = scenarios.map((s) => s.id);
    if (scenIds.length > 0) {
      const lineRes = await supabase
        .from('est_scenario_lines')
        .select('*')
        .in('scenario_id', scenIds)
        .order('sort_order', { ascending: true });
      lines = ((lineRes.data ?? []) as EstimateScenarioLineRow[]).map(normalizeLineRow);
    }
  }

  const scenariosByRevision: Record<string, EstimateScenarioRow[]> = {};
  for (const s of scenarios) {
    if (!scenariosByRevision[s.revision_id]) scenariosByRevision[s.revision_id] = [];
    scenariosByRevision[s.revision_id].push(s);
  }

  const linesByScenario: Record<string, EstimateScenarioLineRow[]> = {};
  for (const l of lines) {
    if (!linesByScenario[l.scenario_id]) linesByScenario[l.scenario_id] = [];
    linesByScenario[l.scenario_id].push(l);
  }

  const actorNames: Record<string, string> = {};
  for (const p of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    actorNames[p.id] = p.full_name;
  }

  const rates = ((ratesRes.data ?? []) as RateVersionRow[]).map(normalizeRateRow);

  return {
    estimate,
    ownerName: actorNames[estimate.owner_id] ?? 'Prime Stallion Team',
    revisions,
    scenariosByRevision,
    linesByScenario,
    events: (eventsRes.data ?? []) as EstimateEventRow[],
    files: (filesRes.data ?? []) as EstimateFileRow[],
    rates: rates.length > 0 ? rates : SAMPLE_EXAMPLE_RATES,
    actorNames,
    todayIso,
  };
}
