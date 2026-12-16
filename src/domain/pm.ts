import { diffDaysIso, formatShortDate, type UserRole } from './cashflow';
import { numberToHundredths } from './estimates';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type OperationalStage =
  | 'setup'
  | 'planned'
  | 'active'
  | 'for_turnover'
  | 'handed_over'
  | 'closed';

export type PmSiteRole =
  | 'manager'
  | 'site_engineer'
  | 'foreman'
  | 'procurement'
  | 'client_coord'
  | 'viewer';

export type PmTaskStatus =
  | 'ready'
  | 'in_progress'
  | 'blocked'
  | 'for_inspection'
  | 'verified_complete';

export type PmTaskUnit = 'sqm' | 'lm' | 'cu_m' | 'pcs' | 'set' | 'lot' | 'step';
export type PmIssueKind = 'site_issue' | 'rfi' | 'delivery' | 'client_decision' | 'inspection';
export type PmPriority = 'high' | 'normal' | 'low';
export type PmReportLineStatus = 'pending_review' | 'approved' | 'partially_approved' | 'returned';

export type PmProjectRow = {
  id: string;
  cf_project_id: string;
  source_quotation_id: string | null;
  contract_ref: string | null;
  operational_stage: OperationalStage;
  is_on_hold: boolean;
  hold_reason: string;
  start_condition: string;
  agreed_start_date: string | null;
  agreed_finish_date: string | null;
  forecast_finish_date: string | null;
  forecast_basis: 'manual' | 'calculated';
  forecast_updated_at: string | null;
  baseline_version: number;
  baseline_approved_at: string | null;
  workweek_days: number;
  remaining_uncommitted_cents: number;
  project_manager_id: string | null;
  site_engineer_id: string | null;
  is_restricted: boolean;
  municipality: string;
  province: string;
  scope_summary: string;
  warranty_terms: string;
  handover_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type PmMembershipRow = {
  id: string;
  pm_project_id: string;
  user_id: string;
  site_role: PmSiteRole;
};

export type PmTaskRow = {
  id: string;
  pm_project_id: string;
  task_code: string;
  phase_name: string;
  title: string;
  location_zone: string;
  unit: PmTaskUnit;
  approved_qty: number;
  verified_qty: number;
  weight_pct: number;
  planned_pct_cutoff: number;
  baseline_start: string | null;
  baseline_finish: string | null;
  forecast_start: string | null;
  forecast_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  predecessor_task_code: string;
  lag_days: number;
  status: PmTaskStatus;
  requires_inspection: boolean;
  inspection_passed: boolean;
  drawing_ref: string;
  drawing_rev: string;
  owner_name: string;
  is_at_risk: boolean;
  sort_order: number;
};

export type PmDailyReportRow = {
  id: string;
  pm_project_id: string;
  report_date: string;
  shift: 'Day' | 'Night' | 'Extended';
  weather_conditions: string;
  crew_count: number;
  crew_summary: string;
  equipment_notes: string;
  tomorrow_plan: string;
  no_work_reason: string;
  submission_key: string | null;
  status: 'draft' | 'submitted' | 'reviewed';
  reported_by: string;
  created_at: string;
};

export type PmReportLineRow = {
  id: string;
  report_id: string;
  pm_project_id: string;
  task_id: string;
  reported_qty: number;
  approved_qty: number;
  rejected_qty: number;
  zone_label: string;
  evidence_note: string;
  evidence_count: number;
  status: PmReportLineStatus;
  review_comment: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type PmIssueRow = {
  id: string;
  pm_project_id: string;
  issue_kind: PmIssueKind;
  title: string;
  description: string;
  affected_task_code: string;
  drawing_ref: string;
  owner_name: string;
  due_date: string | null;
  priority: PmPriority;
  status: 'open' | 'resolved' | 'closed';
  resolution_note: string;
  created_by: string;
  created_at: string;
};

export type PmMaterialRow = {
  id: string;
  pm_project_id: string;
  task_id: string | null;
  item_name: string;
  unit: string;
  cost_code: string;
  ordered_qty: number;
  delivered_qty: number;
  rejected_qty: number;
  po_ref: string;
  dr_ref: string;
  needed_date: string | null;
  status: 'requested' | 'approved' | 'ordered' | 'partially_delivered' | 'delivered' | 'cancelled';
  created_by: string;
  created_at: string;
};

export type PmDrawingRow = {
  id: string;
  pm_project_id: string;
  discipline: string;
  sheet_no: string;
  title: string;
  revision_no: string;
  release_status: 'draft' | 'current' | 'superseded';
  effective_date: string;
  storage_path: string | null;
  file_name: string;
  is_client_visible: boolean;
  uploaded_by: string;
  created_at: string;
};

export type PmChangeOrderRow = {
  id: string;
  pm_project_id: string;
  co_code: string;
  title: string;
  scope_item_key: string;
  initiating_party: string;
  reason: string;
  price_delta_cents: number;
  budget_delta_cents: number;
  time_delta_days: number;
  status: 'pending' | 'approved' | 'rejected';
  approved_by: string | null;
  approved_at: string | null;
  created_by: string;
  created_at: string;
};

export type PmMilestoneRow = {
  id: string;
  pm_project_id: string;
  milestone_code: string;
  title: string;
  trigger_condition: string;
  gross_amount_cents: number;
  retention_cents: number;
  due_date: string | null;
  evidence_note: string;
  status: 'planned' | 'ready_for_review' | 'submitted_to_finance' | 'billed' | 'disputed';
  finance_open_item_id: string | null;
  created_by: string;
  created_at: string;
};

export type PmPunchItemRow = {
  id: string;
  pm_project_id: string;
  item_kind: 'punch' | 'closeout_doc' | 'warranty';
  location_zone: string;
  description: string;
  trade: string;
  owner_name: string;
  due_date: string | null;
  blocks_handover: boolean;
  status: 'open' | 'corrected' | 'verified_closed';
  verified_by: string | null;
  verified_at: string | null;
  created_by: string;
  created_at: string;
};

export type PmClientUpdateRow = {
  id: string;
  pm_project_id: string;
  cutoff_date: string;
  audience: 'client' | 'internal';
  summary_text: string;
  verified_pct: number;
  planned_pct: number;
  forecast_finish: string | null;
  status: 'draft' | 'approved' | 'delivered';
  recipient: string;
  channel: string;
  delivered_at: string | null;
  created_by: string;
  created_at: string;
};

export const OPERATIONAL_STAGE_LABELS: Record<OperationalStage, string> = {
  setup: 'Setup',
  planned: 'Planned',
  active: 'Active',
  for_turnover: 'For turnover',
  handed_over: 'Handed over',
  closed: 'Closed',
};

export const PM_TASK_STATUS_LABELS: Record<PmTaskStatus, string> = {
  ready: 'Ready',
  in_progress: 'In progress',
  blocked: 'Blocked',
  for_inspection: 'For inspection',
  verified_complete: 'Verified complete',
};

export const PM_ISSUE_KIND_LABELS: Record<PmIssueKind, string> = {
  site_issue: 'Site issue',
  rfi: 'Request for info (RFI)',
  delivery: 'Delivery risk',
  client_decision: 'Client decision',
  inspection: 'Inspection finding',
};

function roundOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

// ============================================================================
// BASELINE VALIDATION: 100% WEIGHTS & CYCLE DETECTION (P03)
// ============================================================================

export type BaselineValidationResult = {
  valid: boolean;
  totalWeightPct: number;
  cycleTaskCodes: string[];
  errors: string[];
};

export function validateScheduleBaseline(
  tasks: Array<Pick<PmTaskRow, 'task_code' | 'title' | 'weight_pct' | 'predecessor_task_code'>>,
): BaselineValidationResult {
  const errors: string[] = [];
  if (tasks.length === 0) {
    return {
      valid: false,
      totalWeightPct: 0,
      cycleTaskCodes: [],
      errors: ['Add at least one weighted work package before approving a baseline.'],
    };
  }

  const totalWeightBps = tasks.reduce((s, t) => s + Math.round(Number(t.weight_pct) * 100), 0);
  const totalWeightPct = totalWeightBps / 100;
  if (totalWeightBps !== 10_000) {
    errors.push(
      `Task weights total ${totalWeightPct.toFixed(2)}% — baseline weights must total exactly 100.00%.`,
    );
  }

  // DFS cycle detection on predecessor_task_code links (P03)
  const predMap = new Map<string, string>();
  const codeSet = new Set<string>();
  for (const t of tasks) {
    const code = t.task_code.trim().toUpperCase();
    codeSet.add(code);
    if (t.predecessor_task_code?.trim()) {
      predMap.set(code, t.predecessor_task_code.trim().toUpperCase());
    }
  }

  const cycleSet = new Set<string>();
  for (const startCode of codeSet) {
    const visited = new Set<string>();
    let curr: string | undefined = startCode;
    while (curr) {
      if (visited.has(curr)) {
        // Record every code in the cycle
        cycleSet.add(curr);
        let walker = predMap.get(curr);
        while (walker && walker !== curr) {
          cycleSet.add(walker);
          walker = predMap.get(walker);
        }
        break;
      }
      visited.add(curr);
      curr = predMap.get(curr);
    }
  }

  const cycleTaskCodes = Array.from(cycleSet);
  if (cycleTaskCodes.length > 0) {
    errors.push(
      `Circular dependency detected involving tasks: ${cycleTaskCodes.join(' → ')}. Break the cycle before approving.`,
    );
  }

  return {
    valid: errors.length === 0,
    totalWeightPct,
    cycleTaskCodes,
    errors,
  };
}

// ============================================================================
// WEIGHTED PROGRESS & FORECAST DELAY (P04, P05)
// ============================================================================

export type ProjectProgressMetrics = {
  plannedPct: number;
  verifiedPct: number;
  variancePp: number; // verified - planned (e.g., 42 - 50 = -8 pp)
  totalWeightPct: number;
};

export function computeProjectProgress(
  tasks: Array<Pick<PmTaskRow, 'approved_qty' | 'verified_qty' | 'weight_pct' | 'planned_pct_cutoff'>>,
): ProjectProgressMetrics {
  let plannedSum = 0;
  let verifiedSum = 0;
  let totalWeight = 0;

  for (const t of tasks) {
    const w = Number(t.weight_pct) || 0;
    const app = Number(t.approved_qty) || 0;
    const ver = Math.min(app, Math.max(0, Number(t.verified_qty) || 0));
    const taskFrac = app > 0 ? ver / app : 0;
    const plannedFrac = Math.min(1, Math.max(0, (Number(t.planned_pct_cutoff) || 0) / 100));

    totalWeight += w;
    verifiedSum += w * taskFrac;
    plannedSum += w * plannedFrac;
  }

  const plannedPct = roundOneDecimal(plannedSum);
  const verifiedPct = roundOneDecimal(verifiedSum);
  const variancePp = roundOneDecimal(verifiedPct - plannedPct);

  return {
    plannedPct,
    verifiedPct,
    variancePp,
    totalWeightPct: roundOneDecimal(totalWeight),
  };
}

export function computeForecastDelayDays(
  agreedFinishIso: string | null | undefined,
  forecastFinishIso: string | null | undefined,
): number | null {
  if (!agreedFinishIso || !forecastFinishIso) return null;
  return diffDaysIso(agreedFinishIso, forecastFinishIso);
}

// ============================================================================
// DAILY QUANTITY APPROVAL & CONCURRENCY GUARD (P06, P07, P09)
// ============================================================================

export type QuantityApprovalOutcome = {
  ok: boolean;
  conflict?: boolean;
  error?: string;
  newVerifiedQtyH: number;
  unresolvedQtyH: number;
  taskCompletionPct: number;
  lineStatus: PmReportLineStatus;
};

export function evaluateQuantityApproval(params: {
  approvedScopeQtyH: number;
  currentVerifiedQtyH: number;
  reportedQtyH: number;
  acceptQtyH: number;
}): QuantityApprovalOutcome {
  const { approvedScopeQtyH, currentVerifiedQtyH, reportedQtyH, acceptQtyH } = params;

  if (acceptQtyH < 0) {
    return {
      ok: false,
      error: 'Accepted quantity cannot be negative.',
      newVerifiedQtyH: currentVerifiedQtyH,
      unresolvedQtyH: reportedQtyH,
      taskCompletionPct: approvedScopeQtyH > 0 ? roundOneDecimal((currentVerifiedQtyH / approvedScopeQtyH) * 100) : 0,
      lineStatus: 'pending_review',
    };
  }

  if (acceptQtyH > reportedQtyH) {
    return {
      ok: false,
      error: 'Accepted quantity cannot exceed the reported quantity.',
      newVerifiedQtyH: currentVerifiedQtyH,
      unresolvedQtyH: reportedQtyH,
      taskCompletionPct: approvedScopeQtyH > 0 ? roundOneDecimal((currentVerifiedQtyH / approvedScopeQtyH) * 100) : 0,
      lineStatus: 'pending_review',
    };
  }

  const nextVerified = currentVerifiedQtyH + acceptQtyH;
  // P09: Block concurrent / excess approval beyond approved scope quantity!
  if (nextVerified > approvedScopeQtyH) {
    return {
      ok: false,
      conflict: true,
      error: `Exceeds approved scope (${(approvedScopeQtyH / 100).toFixed(2)}). Resolve change order or scope adjustment first.`,
      newVerifiedQtyH: currentVerifiedQtyH,
      unresolvedQtyH: reportedQtyH,
      taskCompletionPct: approvedScopeQtyH > 0 ? roundOneDecimal((currentVerifiedQtyH / approvedScopeQtyH) * 100) : 0,
      lineStatus: 'pending_review',
    };
  }

  const unresolved = reportedQtyH - acceptQtyH;
  const lineStatus: PmReportLineStatus =
    acceptQtyH === 0
      ? 'returned'
      : acceptQtyH < reportedQtyH
        ? 'partially_approved'
        : 'approved';

  const pct = approvedScopeQtyH > 0 ? roundOneDecimal((nextVerified / approvedScopeQtyH) * 100) : 0;

  return {
    ok: true,
    newVerifiedQtyH: nextVerified,
    unresolvedQtyH: unresolved,
    taskCompletionPct: pct,
    lineStatus,
  };
}

// ============================================================================
// MATERIALS, COMMERCIAL FORECAST, CHANGE ORDERS & BILLING (P10–P14)
// ============================================================================

export function computeMaterialBalance(params: {
  orderedQty: number;
  deliveredQty: number;
  rejectedQty: number;
}): { acceptedQty: number; remainingQty: number } {
  const orderedH = numberToHundredths(params.orderedQty);
  const deliveredH = numberToHundredths(params.deliveredQty);
  const rejectedH = Math.min(deliveredH, Math.max(0, numberToHundredths(params.rejectedQty)));
  const acceptedH = Math.max(0, deliveredH - rejectedH);
  const remainingH = Math.max(0, orderedH - acceptedH);
  return {
    acceptedQty: acceptedH / 100,
    remainingQty: remainingH / 100,
  };
}

export type CommercialSummary = {
  signedContractCents: number;
  approvedBudgetCents: number;
  paidCents: number;
  openCommitmentsCents: number;
  uncommittedBudgetCents: number;
  remainingUncommittedCents: number;
  forecastFinalCostCents: number;
  forecastVarianceCents: number; // positive = overrun (cost > budget)
  paidBudgetPct: number | null;
  committedBudgetPct: number | null;
};

/** P11: Commercial Cost Review & EAC Forecast matching Silang Mockup 04 exact math. */
export function computeCommercialSummary(params: {
  signedContractCents: number;
  approvedBudgetCents: number;
  paidCents: number;
  openCommitmentsCents: number;
  remainingUncommittedCents: number;
}): CommercialSummary {
  const {
    signedContractCents,
    approvedBudgetCents,
    paidCents,
    openCommitmentsCents,
    remainingUncommittedCents,
  } = params;

  const uncommittedBudgetCents = approvedBudgetCents - paidCents - openCommitmentsCents;
  const forecastFinalCostCents = paidCents + openCommitmentsCents + remainingUncommittedCents;
  const forecastVarianceCents = forecastFinalCostCents - approvedBudgetCents;

  const paidBudgetPct =
    approvedBudgetCents > 0 ? roundOneDecimal((paidCents / approvedBudgetCents) * 100) : null;
  const committedBudgetPct =
    approvedBudgetCents > 0
      ? roundOneDecimal(((paidCents + openCommitmentsCents) / approvedBudgetCents) * 100)
      : null;

  return {
    signedContractCents,
    approvedBudgetCents,
    paidCents,
    openCommitmentsCents,
    uncommittedBudgetCents,
    remainingUncommittedCents,
    forecastFinalCostCents,
    forecastVarianceCents,
    paidBudgetPct,
    committedBudgetPct,
  };
}

/** P12: Flags duplicate scope key in change orders; pending COs never alter signed contract value. */
export function checkDuplicateChangeOrder(
  existingScopeKeys: string[],
  candidateKey: string,
): { duplicate: boolean; message?: string } {
  const norm = candidateKey.trim().toLowerCase();
  if (!norm) return { duplicate: false };
  const exists = existingScopeKeys.some((k) => k.trim().toLowerCase() === norm);
  if (exists) {
    return {
      duplicate: true,
      message: `Duplicate scope flagged: "${candidateKey}" is already included in the signed contract or an existing change order.`,
    };
  }
  return { duplicate: false };
}

/** P14: Milestone billing reconciliation (Gross = Cleared + Still Due + Retention Held). */
export function computeMilestoneBillingStatus(params: {
  grossCents: number;
  retentionCents: number;
  clearedPaidCents: number;
}): {
  grossCents: number;
  retentionCents: number;
  collectibleBeforePaymentCents: number;
  clearedPaidCents: number;
  stillDueCents: number;
  reconciledTotalCents: number;
} {
  const collectibleBeforePaymentCents = Math.max(0, params.grossCents - params.retentionCents);
  const stillDueCents = Math.max(0, collectibleBeforePaymentCents - params.clearedPaidCents);
  return {
    grossCents: params.grossCents,
    retentionCents: params.retentionCents,
    collectibleBeforePaymentCents,
    clearedPaidCents: params.clearedPaidCents,
    stillDueCents,
    reconciledTotalCents: params.clearedPaidCents + stillDueCents + params.retentionCents,
  };
}

// ============================================================================
// DRAWINGS, INSPECTIONS, SITE ACCESS, CLIENT UPDATES & TURNOVER (P15–P17)
// ============================================================================

/** P15: Flags open tasks referencing an older drawing revision than the current released sheet. */
export function findOutdatedDrawingTasks(
  tasks: Array<Pick<PmTaskRow, 'task_code' | 'title' | 'status' | 'drawing_ref' | 'drawing_rev'>>,
  drawings: Array<Pick<PmDrawingRow, 'sheet_no' | 'revision_no' | 'release_status'>>,
): Array<{ taskCode: string; taskTitle: string; sheetNo: string; taskRev: string; currentRev: string }> {
  const currentBySheet = new Map<string, string>();
  for (const d of drawings) {
    if (d.release_status === 'current') {
      currentBySheet.set(d.sheet_no.trim().toUpperCase(), d.revision_no.trim());
    }
  }

  const flagged: Array<{
    taskCode: string;
    taskTitle: string;
    sheetNo: string;
    taskRev: string;
    currentRev: string;
  }> = [];

  for (const t of tasks) {
    if (t.status === 'verified_complete' || !t.drawing_ref.trim()) continue;
    const sheet = t.drawing_ref.trim().toUpperCase();
    const currentRev = currentBySheet.get(sheet);
    if (currentRev && t.drawing_rev.trim() && t.drawing_rev.trim() !== currentRev) {
      flagged.push({
        taskCode: t.task_code,
        taskTitle: t.title,
        sheetNo: sheet,
        taskRev: t.drawing_rev.trim(),
        currentRev,
      });
    }
  }
  return flagged;
}

/** P15: A task requiring inspection cannot be marked verified_complete until inspection passes. */
export function canMarkTaskVerifiedComplete(
  task: Pick<PmTaskRow, 'approved_qty' | 'verified_qty' | 'requires_inspection' | 'inspection_passed'>,
): { allowed: boolean; reason?: string } {
  if (task.verified_qty < task.approved_qty) {
    return { allowed: false, reason: 'Verified quantity has not yet reached approved scope quantity.' };
  }
  if (task.requires_inspection && !task.inspection_passed) {
    return {
      allowed: false,
      reason: 'Inspection check has not passed yet. Task remains unverified until reinspection passes.',
    };
  }
  return { allowed: true };
}

/** P16: Site membership boundary check (foremen/site-restricted users see assigned sites only). */
export function canAccessPmProject(
  role: UserRole,
  userId: string,
  project: Pick<PmProjectRow, 'id' | 'created_by' | 'project_manager_id' | 'site_engineer_id' | 'is_restricted'>,
  memberships: Array<Pick<PmMembershipRow, 'pm_project_id' | 'user_id' | 'site_role'>>,
): boolean {
  if (role === 'admin') return true;
  if (
    project.created_by === userId ||
    project.project_manager_id === userId ||
    project.site_engineer_id === userId
  ) {
    return true;
  }
  const hasMembership = memberships.some(
    (m) => m.pm_project_id === project.id && m.user_id === userId,
  );
  if (hasMembership) return true;
  return !project.is_restricted;
}

/** P16: Strictly client-safe weekly update text (excludes budgets, internal costs, margins & unapproved photos). */
export function buildClientSafeWeeklyUpdate(params: {
  cutoffDateIso: string;
  verifiedPct: number;
  plannedPct: number;
  highlights: string[];
  nextDecision?: string;
  agreedFinishIso: string | null;
  forecastFinishIso: string | null;
  nextPlanDateIso?: string;
}): string {
  const cutoffShort = formatShortDate(params.cutoffDateIso);
  const delayDays = computeForecastDelayDays(params.agreedFinishIso, params.forecastFinishIso);
  const highlightText =
    params.highlights.length > 0
      ? `The team has verified ${params.highlights.join(' and ')}.`
      : 'Site progress is actively being verified by our engineering team.';

  const decisionText = params.nextDecision ? ` ${params.nextDecision}` : '';

  let scheduleText = '';
  if (params.forecastFinishIso && params.agreedFinishIso) {
    const fcShort = formatShortDate(params.forecastFinishIso);
    const agShort = formatShortDate(params.agreedFinishIso);
    if (delayDays && delayDays > 0) {
      scheduleText = ` Our current forecast is ${fcShort}, ${delayDays} calendar day${delayDays === 1 ? '' : 's'} after the agreed ${agShort} date.`;
    } else {
      scheduleText = ` Our current forecast remains on track for the agreed ${agShort} completion date.`;
    }
  }

  const nextPlan = params.nextPlanDateIso
    ? ` We’ll review the sequence of remaining work and share the updated plan on ${formatShortDate(params.nextPlanDateIso)}.`
    : '';

  return `As of ${cutoffShort}, verified progress is ${params.verifiedPct}% against the planned ${params.plannedPct}%. ${highlightText}${decisionText}${scheduleText}${nextPlan}`;
}

/** P17: Blocks closing handover while any handover-blocking punch or closeout item remains open. */
export function checkTurnoverReadiness(
  punchItems: Array<Pick<PmPunchItemRow, 'blocks_handover' | 'status' | 'description'>>,
): { readyForHandover: boolean; openBlockers: number; blockerLabels: string[] } {
  const blockers = punchItems.filter(
    (item) => item.blocks_handover && item.status !== 'verified_closed',
  );
  return {
    readyForHandover: blockers.length === 0,
    openBlockers: blockers.length,
    blockerLabels: blockers.map((b) => b.description),
  };
}

// ============================================================================
// DEFAULT RESIDENTIAL WORK BREAKDOWN TEMPLATE (Matches Silang Sample 100%!)
// ============================================================================

export function buildDefaultResidentialTasks(): Array<{
  task_code: string;
  phase_name: string;
  title: string;
  unit: PmTaskUnit;
  approved_qty: number;
  weight_pct: number;
  planned_pct_cutoff: number;
  predecessor_task_code: string;
  requires_inspection: boolean;
}> {
  return [
    { task_code: 'T-01', phase_name: 'Mobilization', title: 'Mobilization & site layout', unit: 'lot', approved_qty: 1, weight_pct: 5, planned_pct_cutoff: 100, predecessor_task_code: '', requires_inspection: false },
    { task_code: 'T-02', phase_name: 'Foundations', title: 'Excavation, footings & slab on grade', unit: 'lot', approved_qty: 1, weight_pct: 15, planned_pct_cutoff: 100, predecessor_task_code: 'T-01', requires_inspection: true },
    { task_code: 'T-03', phase_name: 'Structural work', title: 'RC columns, beams & suspended slab', unit: 'lot', approved_qty: 1, weight_pct: 25, planned_pct_cutoff: 100, predecessor_task_code: 'T-02', requires_inspection: true },
    { task_code: 'T-04', phase_name: 'Masonry', title: 'Ground-floor & upper masonry', unit: 'sqm', approved_qty: 200, weight_pct: 10, planned_pct_cutoff: 50, predecessor_task_code: 'T-03', requires_inspection: false },
    { task_code: 'T-05', phase_name: 'Roofing & services', title: 'Roof framing, roofing & MEP rough-ins', unit: 'lot', approved_qty: 1, weight_pct: 15, planned_pct_cutoff: 0, predecessor_task_code: 'T-04', requires_inspection: true },
    { task_code: 'T-06', phase_name: 'Finishes', title: 'Plastering, ceilings, tiles, paint & cabinetry', unit: 'lot', approved_qty: 1, weight_pct: 20, planned_pct_cutoff: 0, predecessor_task_code: 'T-05', requires_inspection: false },
    { task_code: 'T-07', phase_name: 'Turnover', title: 'External work, final checks & turnover', unit: 'lot', approved_qty: 1, weight_pct: 10, planned_pct_cutoff: 0, predecessor_task_code: 'T-06', requires_inspection: true },
  ];
}
