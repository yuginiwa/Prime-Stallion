import 'server-only';
import {
  computeOpenItemSummaries,
  computeProjectPositions,
  type AccountRow,
  type CategoryRow,
  type ChangeOrderRow,
  type ItemSettlementRow,
  type OpenItemRow,
  type OpenItemSummary,
  type ProjectCashPosition,
  type ProjectRow,
  type TransactionRow,
} from '@/domain/cashflow';
import {
  canAccessPmProject,
  computeForecastDelayDays,
  computeProjectProgress,
  type PmChangeOrderRow,
  type PmClientUpdateRow,
  type PmDailyReportRow,
  type PmDrawingRow,
  type PmIssueRow,
  type PmMaterialRow,
  type PmMembershipRow,
  type PmMilestoneRow,
  type PmProjectRow,
  type PmPunchItemRow,
  type PmReportLineRow,
  type PmTaskRow,
} from '@/domain/pm';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type PmPortfolioProjectItem = {
  pm: PmProjectRow;
  cf: ProjectRow;
  verifiedPct: number;
  plannedPct: number;
  variancePp: number;
  delayDays: number | null;
  lastReportDate: string | null;
  pendingReportLinesCount: number;
  openIssuesCount: number;
  openPunchCount: number;
};

export type PmAttentionItem = {
  id: string;
  dueLabel: string;
  title: string;
  owner: string;
  actionLabel: string;
  href: string;
  priority: 'high' | 'normal';
};

export type PmPortfolioDataset = {
  projects: PmPortfolioProjectItem[];
  attentionItems: PmAttentionItem[];
  unlinkedCfProjects: ProjectRow[];
  todayIso: string;
  schemaReady: boolean;
};

export type PmProjectDetailDataset = {
  pm: PmProjectRow;
  cf: ProjectRow;
  financePosition: ProjectCashPosition;
  tasks: PmTaskRow[];
  reports: PmDailyReportRow[];
  reportLines: PmReportLineRow[];
  issues: PmIssueRow[];
  materials: PmMaterialRow[];
  drawings: PmDrawingRow[];
  changeOrders: PmChangeOrderRow[];
  milestones: PmMilestoneRow[];
  financeOpenItemsById: Record<string, OpenItemSummary>;
  punchItems: PmPunchItemRow[];
  clientUpdates: PmClientUpdateRow[];
  memberships: PmMembershipRow[];
  actorNames: Record<string, string>;
  todayIso: string;
};

function normTask(t: PmTaskRow): PmTaskRow {
  return {
    ...t,
    approved_qty: Number(t.approved_qty ?? 1),
    verified_qty: Number(t.verified_qty ?? 0),
    weight_pct: Number(t.weight_pct ?? 0),
    planned_pct_cutoff: Number(t.planned_pct_cutoff ?? 0),
  };
}

function normReportLine(l: PmReportLineRow): PmReportLineRow {
  return {
    ...l,
    reported_qty: Number(l.reported_qty ?? 0),
    approved_qty: Number(l.approved_qty ?? 0),
    rejected_qty: Number(l.rejected_qty ?? 0),
  };
}

function normMaterial(m: PmMaterialRow): PmMaterialRow {
  return {
    ...m,
    ordered_qty: Number(m.ordered_qty ?? 0),
    delivered_qty: Number(m.delivered_qty ?? 0),
    rejected_qty: Number(m.rejected_qty ?? 0),
  };
}

export async function getPmPortfolioDataset(nextPath = '/pm'): Promise<PmPortfolioDataset> {
  const session = await requireCashflowSession({ nextPath });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { projects: [], attentionItems: [], unlinkedCfProjects: [], todayIso, schemaReady: false };
  }

  const [pmRes, cfRes, tasksRes, reportsRes, linesRes, issuesRes, punchRes, memRes] =
    await Promise.all([
      supabase.from('pm_projects').select('*').order('updated_at', { ascending: false }),
      supabase.from('cf_projects').select('*').order('name', { ascending: true }),
      supabase.from('pm_tasks').select('*').order('sort_order', { ascending: true }),
      supabase.from('pm_daily_reports').select('*').order('report_date', { ascending: false }).limit(200),
      supabase.from('pm_report_lines').select('*').eq('status', 'pending_review'),
      supabase.from('pm_issues').select('*').eq('status', 'open').order('due_date', { ascending: true }),
      supabase.from('pm_punch_items').select('*').neq('status', 'verified_closed'),
      supabase.from('pm_memberships').select('*'),
    ]);

  const cfProjects = ((cfRes.data ?? []) as ProjectRow[]).filter(
    (p) => !p.is_archived && p.code.toUpperCase() !== 'PS-OVERHEAD',
  );

  if (pmRes.error) {
    return {
      projects: [],
      attentionItems: [],
      unlinkedCfProjects: cfProjects,
      todayIso,
      schemaReady: false,
    };
  }

  const cfMap = new Map(((cfRes.data ?? []) as ProjectRow[]).map((p) => [p.id, p]));
  const memberships = (memRes.data ?? []) as PmMembershipRow[];
  const allTasks = ((tasksRes.data ?? []) as PmTaskRow[]).map(normTask);
  const allReports = (reportsRes.data ?? []) as PmDailyReportRow[];
  const pendingLines = ((linesRes.data ?? []) as PmReportLineRow[]).map(normReportLine);
  const openIssues = (issuesRes.data ?? []) as PmIssueRow[];
  const openPunch = (punchRes.data ?? []) as PmPunchItemRow[];

  const rawPmProjects = ((pmRes.data ?? []) as PmProjectRow[]).filter((p) =>
    canAccessPmProject(session.profile.role, session.userId, p, memberships),
  );

  const linkedCfIds = new Set(rawPmProjects.map((p) => p.cf_project_id));
  const unlinkedCfProjects = cfProjects.filter((p) => !linkedCfIds.has(p.id));

  const items: PmPortfolioProjectItem[] = [];
  const attentionItems: PmAttentionItem[] = [];

  for (const pm of rawPmProjects) {
    const cf = cfMap.get(pm.cf_project_id);
    if (!cf) continue;

    const projTasks = allTasks.filter((t) => t.pm_project_id === pm.id);
    const prog = computeProjectProgress(projTasks);
    const delayDays = computeForecastDelayDays(pm.agreed_finish_date, pm.forecast_finish_date);
    const projReports = allReports.filter((r) => r.pm_project_id === pm.id);
    const lastReportDate = projReports[0]?.report_date ?? null;
    const projPendingLines = pendingLines.filter((l) => l.pm_project_id === pm.id);
    const projIssues = openIssues.filter((i) => i.pm_project_id === pm.id);
    const projPunch = openPunch.filter((p) => p.pm_project_id === pm.id);

    items.push({
      pm: {
        ...pm,
        remaining_uncommitted_cents: Number(pm.remaining_uncommitted_cents ?? 0),
      },
      cf,
      verifiedPct: prog.verifiedPct,
      plannedPct: prog.plannedPct,
      variancePp: prog.variancePp,
      delayDays,
      lastReportDate,
      pendingReportLinesCount: projPendingLines.length,
      openIssuesCount: projIssues.length,
      openPunchCount: projPunch.length,
    });

    if (projPendingLines.length > 0) {
      attentionItems.push({
        id: `rep-${pm.id}`,
        dueLabel: 'Today',
        title: `Review ${projPendingLines.length} pending accomplishment report${projPendingLines.length === 1 ? '' : 's'} (${cf.name})`,
        owner: 'Site engineer',
        actionLabel: 'Open diary ›',
        href: `/pm/${pm.id}/diary`,
        priority: 'high',
      });
    }

    for (const iss of projIssues.slice(0, 3)) {
      attentionItems.push({
        id: `iss-${iss.id}`,
        dueLabel: iss.due_date || 'Open',
        title: `${iss.title} (${cf.name})`,
        owner: iss.owner_name || 'Project manager',
        actionLabel: 'Review issue ›',
        href: `/pm/${pm.id}/issues`,
        priority: iss.priority === 'high' ? 'high' : 'normal',
      });
    }

    if (pm.operational_stage === 'for_turnover' && projPunch.length > 0) {
      attentionItems.push({
        id: `punch-${pm.id}`,
        dueLabel: pm.forecast_finish_date || 'Turnover',
        title: `Verify ${projPunch.length} open punch/closeout item${projPunch.length === 1 ? '' : 's'} in ${cf.name}`,
        owner: 'Project manager',
        actionLabel: 'View items ›',
        href: `/pm/${pm.id}/turnover`,
        priority: 'normal',
      });
    }
  }

  return {
    projects: items,
    attentionItems,
    unlinkedCfProjects,
    todayIso,
    schemaReady: true,
  };
}

export async function getPmProjectDetail(
  pmProjectId: string,
  nextPath?: string,
): Promise<PmProjectDetailDataset | null> {
  const session = await requireCashflowSession({ nextPath: nextPath ?? `/pm/${pmProjectId}` });
  const todayIso = getManilaTodayIso();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const [pmRes, memRes] = await Promise.all([
    supabase.from('pm_projects').select('*').eq('id', pmProjectId).maybeSingle<PmProjectRow>(),
    supabase.from('pm_memberships').select('*').eq('pm_project_id', pmProjectId),
  ]);

  if (pmRes.error || !pmRes.data) return null;
  const memberships = (memRes.data ?? []) as PmMembershipRow[];
  const pm: PmProjectRow = {
    ...pmRes.data,
    remaining_uncommitted_cents: Number(pmRes.data.remaining_uncommitted_cents ?? 0),
  };

  if (!canAccessPmProject(session.profile.role, session.userId, pm, memberships)) {
    return null;
  }

  const [
    cfRes,
    accRes,
    catRes,
    txnRes,
    openItemsRes,
    settlementsRes,
    cfCoRes,
    tasksRes,
    reportsRes,
    linesRes,
    issuesRes,
    materialsRes,
    drawingsRes,
    pmCoRes,
    milestonesRes,
    punchRes,
    updatesRes,
    profilesRes,
  ] = await Promise.all([
    supabase.from('cf_projects').select('*').eq('id', pm.cf_project_id).maybeSingle<ProjectRow>(),
    supabase.from('accounts').select('*'),
    supabase.from('categories').select('*'),
    supabase.from('transactions').select('*').eq('project_id', pm.cf_project_id),
    supabase.from('open_items').select('*').eq('project_id', pm.cf_project_id),
    supabase.from('item_settlements').select('*'),
    supabase.from('project_change_orders').select('*').eq('project_id', pm.cf_project_id),
    supabase.from('pm_tasks').select('*').eq('pm_project_id', pm.id).order('sort_order', { ascending: true }),
    supabase.from('pm_daily_reports').select('*').eq('pm_project_id', pm.id).order('report_date', { ascending: false }).limit(60),
    supabase.from('pm_report_lines').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }).limit(200),
    supabase.from('pm_issues').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }),
    supabase.from('pm_materials').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }),
    supabase.from('pm_drawings').select('*').eq('pm_project_id', pm.id).order('sheet_no', { ascending: true }),
    supabase.from('pm_change_orders').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }),
    supabase.from('pm_milestones').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: true }),
    supabase.from('pm_punch_items').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }),
    supabase.from('pm_client_updates').select('*').eq('pm_project_id', pm.id).order('created_at', { ascending: false }),
    supabase.from('user_profiles').select('id, full_name'),
  ]);

  if (!cfRes.data) return null;
  const cf: ProjectRow = {
    ...cfRes.data,
    contract_amount_cents: Number(cfRes.data.contract_amount_cents ?? 0),
    budget_cents: Number(cfRes.data.budget_cents ?? 0),
    retention_pct: Number(cfRes.data.retention_pct ?? 0),
  };

  const txns = (txnRes.data ?? []) as TransactionRow[];
  const openItems = (openItemsRes.data ?? []) as OpenItemRow[];
  const settlements = (settlementsRes.data ?? []) as ItemSettlementRow[];

  const [financePosition] = computeProjectPositions([cf], txns, {
    categories: (catRes.data ?? []) as CategoryRow[],
    accounts: (accRes.data ?? []) as AccountRow[],
    openItems,
    settlements,
    changeOrders: (cfCoRes.data ?? []) as ChangeOrderRow[],
  });

  const openSummaries = computeOpenItemSummaries(openItems, settlements, txns);
  const financeOpenItemsById: Record<string, OpenItemSummary> = {};
  for (const s of openSummaries) {
    financeOpenItemsById[s.id] = s;
  }

  const actorNames: Record<string, string> = {};
  for (const p of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    actorNames[p.id] = p.full_name;
  }

  return {
    pm,
    cf,
    financePosition,
    tasks: ((tasksRes.data ?? []) as PmTaskRow[]).map(normTask),
    reports: (reportsRes.data ?? []) as PmDailyReportRow[],
    reportLines: ((linesRes.data ?? []) as PmReportLineRow[]).map(normReportLine),
    issues: (issuesRes.data ?? []) as PmIssueRow[],
    materials: ((materialsRes.data ?? []) as PmMaterialRow[]).map(normMaterial),
    drawings: (drawingsRes.data ?? []) as PmDrawingRow[],
    changeOrders: ((pmCoRes.data ?? []) as PmChangeOrderRow[]).map((co) => ({
      ...co,
      price_delta_cents: Number(co.price_delta_cents ?? 0),
      budget_delta_cents: Number(co.budget_delta_cents ?? 0),
    })),
    milestones: ((milestonesRes.data ?? []) as PmMilestoneRow[]).map((m) => ({
      ...m,
      gross_amount_cents: Number(m.gross_amount_cents ?? 0),
      retention_cents: Number(m.retention_cents ?? 0),
    })),
    financeOpenItemsById,
    punchItems: (punchRes.data ?? []) as PmPunchItemRow[],
    clientUpdates: (updatesRes.data ?? []) as PmClientUpdateRow[],
    memberships,
    actorNames,
    todayIso,
  };
}
