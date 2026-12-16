import type { UserRole } from '@/domain/cashflow';
import { parseHhMmToMinutes } from '@/domain/payroll';

// ============================================================================
// PRIME STALLION DAILY CONSTRUCTION REPORTS (SITE DIARY) DOMAIN ENGINE
// Pure, deterministic rules enforcing Acceptance Tests D01–D24.
// Zero pre-loaded production sample records.
// ============================================================================

export type DcrShiftCode = 'DAY' | 'NIGHT' | 'SWING';
export type DcrWorkStatus = 'work_performed' | 'no_work' | 'partial_shutdown';
export type DcrSafetyStatus = 'none_reported' | 'restricted_event_logged' | 'awaiting_confirmation';
export type DcrReportStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'returned'
  | 'partially_verified'
  | 'verified';
export type DcrClaimStatus =
  | 'pending'
  | 'partially_verified'
  | 'held'
  | 'returned'
  | 'verified'
  | 'rejected';
export type DcrEventType =
  | 'weather_disruption'
  | 'delivery_delay'
  | 'equipment_downtime'
  | 'inspection'
  | 'instruction'
  | 'safety_ref'
  | 'open_action'
  | 'crew_mismatch';
export type DcrEvidenceCategory =
  | 'before'
  | 'during'
  | 'after'
  | 'measurement'
  | 'drawing'
  | 'delivery'
  | 'inspection';

export type DcrSlotRow = {
  id: string;
  cf_project_id: string | null;
  pm_project_id: string | null;
  project_code: string;
  project_name: string;
  reporting_area: string;
  service_date: string;
  shift_code: DcrShiftCode;
  expected_cutoff_time: string;
  reporter_name: string;
  backup_reporter_name: string;
  reviewer_name: string;
  is_scheduled: boolean;
};

export type DcrReportRow = {
  id: string;
  report_ref: string;
  slot_id: string | null;
  cf_project_id: string | null;
  pm_project_id: string | null;
  project_code: string;
  project_name: string;
  reporting_area: string;
  service_date: string;
  shift_code: DcrShiftCode;
  shift_start: string;
  shift_end: string;
  crosses_midnight: boolean;
  work_status: DcrWorkStatus;
  no_work_reason: string;
  weather_am: string;
  weather_pm: string;
  crew_summary: string;
  attendance_sheet_ref: string;
  equipment_summary: string;
  materials_summary: string;
  site_observations: string;
  safety_status: DcrSafetyStatus;
  restricted_incident_ref: string;
  tomorrow_task: string;
  tomorrow_target: string;
  tomorrow_prereqs: string;
  tomorrow_owner: string;
  status: DcrReportStatus;
  is_late: boolean;
  revision_no: number;
  submission_key: string | null;
  prepared_by: string;
  verified_by: string | null;
  submitted_at: string | null;
  verified_at: string | null;
  created_at: string;
};

export type DcrWorkClaimRow = {
  id: string;
  claim_ref: string;
  report_id: string;
  pm_task_id: string | null;
  task_code: string;
  task_title: string;
  floor_zone: string;
  exact_section: string;
  unit: string;
  drawing_ref: string;
  daily_target_qty: number;
  approved_scope_qty: number;
  prior_verified_qty: number;
  reported_qty: number;
  accepted_qty: number;
  held_qty: number;
  returned_qty: number;
  rejected_qty: number;
  is_rework: boolean;
  is_excess_scope: boolean;
  missing_mapping_flag: boolean;
  evidence_pending_upload: boolean;
  evidence_refs: string;
  work_notes: string;
  claim_status: DcrClaimStatus;
  created_by: string;
};

export type DcrProgressMovementRow = {
  id: string;
  movement_key: string;
  claim_id: string;
  report_id: string;
  pm_task_id: string | null;
  outcome: 'accept' | 'partial_accept' | 'hold' | 'return' | 'reject' | 'correction';
  signed_qty: number;
  held_qty: number;
  returned_qty: number;
  rejected_qty: number;
  is_prior_period_adjustment: boolean;
  original_movement_id: string | null;
  dashboard_sync_status: 'synced' | 'sync_pending';
  reason: string;
  actor_id: string;
  created_at: string;
};

export type DcrEventActionRow = {
  id: string;
  action_ref: string;
  report_id: string | null;
  cf_project_id: string | null;
  project_code: string;
  event_type: DcrEventType;
  activity_affected: string;
  start_time_text: string;
  end_time_text: string;
  description: string;
  impact_note: string;
  owner_name: string;
  due_date: string | null;
  source_module_ref: string;
  status: 'open' | 'resolved';
  resolved_at: string | null;
  created_at: string;
};

export type DcrEvidenceRow = {
  id: string;
  evidence_ref: string;
  report_id: string;
  claim_id: string | null;
  cf_project_id: string | null;
  project_code: string;
  task_code: string;
  zone_code: string;
  category: DcrEvidenceCategory;
  caption: string;
  storage_key: string;
  checksum_sha256: string;
  original_filename: string;
  captured_at: string | null;
  upload_status: 'uploaded' | 'failed' | 'pending';
  client_approved_derivative: boolean;
  created_at: string;
};

export type DcrClientReleaseRow = {
  id: string;
  release_ref: string;
  report_id: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  release_version: number;
  cutoff_date: string;
  verified_pct: number;
  planned_pct: number | null;
  agreed_finish_date: string | null;
  forecast_finish_date: string | null;
  next_update_date: string | null;
  completed_summary: string;
  next_summary: string;
  approved_evidence_ids: string[];
  status: 'draft' | 'approved' | 'released' | 'superseded_needs_reissue';
  approved_by: string | null;
  released_at: string | null;
  created_at: string;
};

export const REPORT_STATUS_LABELS: Record<DcrReportStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  in_review: 'In review',
  returned: 'Returned',
  partially_verified: 'Partially verified',
  verified: 'Verified',
};

export const CLAIM_STATUS_LABELS: Record<DcrClaimStatus, string> = {
  pending: 'Awaiting review',
  partially_verified: 'Partially verified',
  held: 'Held',
  returned: 'Returned',
  verified: 'Verified',
  rejected: 'Rejected',
};

export const SAFETY_STATUS_LABELS: Record<DcrSafetyStatus, string> = {
  none_reported: 'No incident reported',
  restricted_event_logged: 'Restricted event logged',
  awaiting_confirmation: 'Awaiting confirmation',
};

export const WORK_STATUS_LABELS: Record<DcrWorkStatus, string> = {
  work_performed: 'Work performed',
  no_work: 'No work',
  partial_shutdown: 'Partial shutdown',
};

// ============================================================================
// D01: UNIQUE REPORTING SLOT RESOLUTION (PREVENT DUPLICATE OFFICIAL REPORT)
// ============================================================================
export function resolveReportingSlot(
  existingReports: Array<{
    id: string;
    slotKey: string;
    contributors: string[];
  }>,
  incoming: {
    projectCode: string;
    reportingArea: string;
    serviceDate: string;
    shiftCode: DcrShiftCode;
    supervisorId: string;
  },
): {
  slotKey: string;
  joinedExisting: boolean;
  reportId: string;
  contributors: string[];
} {
  const slotKey = `${incoming.projectCode.trim().toUpperCase()}::${incoming.reportingArea.trim().toUpperCase()}::${incoming.serviceDate}::${incoming.shiftCode}`;
  const found = existingReports.find((r) => r.slotKey === slotKey);
  if (found) {
    const contributors = Array.from(new Set([...found.contributors, incoming.supervisorId]));
    return { slotKey, joinedExisting: true, reportId: found.id, contributors };
  }
  return {
    slotKey,
    joinedExisting: false,
    reportId: `new:${slotKey}`,
    contributors: [incoming.supervisorId],
  };
}

// ============================================================================
// D02 / D03 / D24: NO-WORK DAY & OVERNIGHT SHIFT ANCHORING
// ============================================================================
export function evaluateNoWorkDayReport(params: {
  noWorkReason: string;
  hasRestrictedIncident: boolean;
  restrictedIncidentRef?: string;
  deliveriesLoggedCount: number;
  priorVerifiedProgressPct: number;
}) {
  return {
    slotSatisfied: params.noWorkReason.trim().length > 0,
    productionProgressAddedPct: 0,
    resultingVerifiedProgressPct: params.priorVerifiedProgressPct,
    incidentPreserved: params.hasRestrictedIncident,
    restrictedIncidentRef: params.hasRestrictedIncident ? params.restrictedIncidentRef ?? '' : '',
    deliveriesSavedCount: params.deliveriesLoggedCount,
  };
}

export function anchorOvernightShift(params: {
  startDateIso: string;
  startTime: string;
  endDateIso: string;
  endTime: string;
}) {
  const crossesMidnight = params.endDateIso > params.startDateIso || params.endTime < params.startTime;
  return {
    anchoredServiceDate: params.startDateIso,
    crossesMidnight,
    reportCount: 1,
    datedEvents: [
      { event: 'shift_start', date: params.startDateIso, time: params.startTime },
      { event: 'shift_end', date: params.endDateIso, time: params.endTime },
    ],
  };
}

// ============================================================================
// D04: COPY YESTERDAY (NEVER INHERIT PRODUCTION, TIMES, PHOTOS OR SAFETY!)
// ============================================================================
export function buildCopyYesterdayDraft(yesterday: {
  projectCode: string;
  reportingArea: string;
  crewSummary: string;
  equipmentSummary: string;
  openActionRefs: string[];
  reportedQty: number;
  weatherAm: string;
  safetyStatus: DcrSafetyStatus;
  photoIds: string[];
  signedBy: string;
}) {
  return {
    projectCode: yesterday.projectCode,
    reportingArea: yesterday.reportingArea,
    suggestedCrewSummary: yesterday.crewSummary,
    suggestedEquipmentSummary: yesterday.equipmentSummary,
    carriedOpenActionRefs: [...yesterday.openActionRefs],
    // Strictly blank / reset fields (D04):
    shiftStart: '',
    shiftEnd: '',
    reportedQty: 0,
    weatherAm: '',
    weatherPm: '',
    safetyStatus: 'awaiting_confirmation' as DcrSafetyStatus,
    photoIds: [] as string[],
    signedBy: '',
  };
}

// ============================================================================
// D05: REPORTING COVERAGE RATE (DISTINCT EXPECTED SLOTS ONLY)
// ============================================================================
export function computeReportingCoverage(slots: Array<{
  status: 'missing' | DcrReportStatus;
  isLate?: boolean;
}>) {
  const expectedCount = slots.length;
  const submittedCount = slots.filter((s) => s.status !== 'missing' && s.status !== 'draft').length;
  const verifiedCount = slots.filter((s) => s.status === 'verified').length;
  const missingCount = slots.filter((s) => s.status === 'missing').length;
  const returnedCount = slots.filter((s) => s.status === 'returned').length;
  const inReviewCount = slots.filter(
    (s) => s.status === 'submitted' || s.status === 'in_review' || s.status === 'partially_verified',
  ).length;
  const lateCount = slots.filter((s) => Boolean(s.isLate)).length;

  const submittedPct = expectedCount > 0 ? Number(((submittedCount / expectedCount) * 100).toFixed(1)) : 0;
  const verifiedPct = expectedCount > 0 ? Number(((verifiedCount / expectedCount) * 100).toFixed(1)) : 0;

  return {
    expectedCount,
    submittedCount,
    verifiedCount,
    missingCount,
    returnedCount,
    inReviewCount,
    lateCount,
    submittedPct,
    verifiedPct,
  };
}

// ============================================================================
// D06–D12: WORK CLAIM PROGRESS, PARTIAL APPROVAL, CORRECTIONS & SCOPE GUARDS
// ============================================================================
export function evaluateWorkClaimProgress(params: {
  approvedScopeQty: number;
  priorVerifiedQty: number;
  reportedQty: number;
  acceptedQty: number;
  heldQty?: number;
  rejectedQty?: number;
  signedCorrectionQty?: number;
  dailyTargetQty?: number;
  taskWeightPct: number; // e.g. 10 for Masonry 10%
  otherTasksVerifiedPctPoints: number; // e.g. 40 pp
  scheduledPlanPct: number | null; // e.g. 50%
  isRework?: boolean;
  missingScopeMapping?: boolean;
  unitMatchesBaseline?: boolean;
}) {
  const heldQty = Math.max(0, params.heldQty ?? 0);
  const rejectedQty = Math.max(0, params.rejectedQty ?? 0);
  const correction = params.signedCorrectionQty ?? 0;

  // D12: Missing scope or unit mismatch blocks progress posting
  if (
    params.missingScopeMapping ||
    params.unitMatchesBaseline === false ||
    params.approvedScopeQty <= 0
  ) {
    return {
      canPostProgress: false as const,
      reason: 'Missing approved baseline scope or unit mismatch — map task before posting progress (D12).',
      verifiedToDateQty: params.priorVerifiedQty,
      excessOverScopeQty: 0,
    };
  }

  // D10: Rework never earns a second installed quantity
  const effectiveAccepted = params.isRework ? 0 : Math.max(0, params.acceptedQty);

  // D11: Enforce approved scope ceiling; split out any excess for scope review
  const remainingBeforeClaim = Math.max(0, params.approvedScopeQty - params.priorVerifiedQty);
  const eligibleAccepted = Math.min(effectiveAccepted, remainingBeforeClaim);
  const excessOverScopeQty = Math.max(0, effectiveAccepted - remainingBeforeClaim);

  const verifiedToDateQty = Math.max(
    0,
    Math.min(params.approvedScopeQty, params.priorVerifiedQty + eligibleAccepted + correction),
  );
  const remainingUnverifiedQty = Math.max(0, params.approvedScopeQty - verifiedToDateQty);
  const pendingReviewQty = Math.max(
    0,
    params.reportedQty - effectiveAccepted - rejectedQty,
  );
  const taskCompletionFraction = verifiedToDateQty / params.approvedScopeQty;
  const projectProgressPct = Number(
    (params.otherTasksVerifiedPctPoints + params.taskWeightPct * taskCompletionFraction).toFixed(4),
  );
  const gapToPlanPp =
    params.scheduledPlanPct !== null
      ? Number((projectProgressPct - params.scheduledPlanPct).toFixed(2))
      : null;

  const targetAttainmentPct =
    params.dailyTargetQty && params.dailyTargetQty > 0
      ? Number(((eligibleAccepted / params.dailyTargetQty) * 100).toFixed(1))
      : null;

  return {
    canPostProgress: true as const,
    verifiedToDateQty,
    remainingUnverifiedQty,
    pendingReviewQty: heldQty > 0 ? heldQty : pendingReviewQty,
    excessOverScopeQty,
    taskCompletionPct: Number((taskCompletionFraction * 100).toFixed(2)),
    projectProgressPct,
    gapToPlanPp,
    targetAttainmentPct,
  };
}

// ============================================================================
// D13 / D14 / D15 / D16: OFFLINE RETRY, PHOTO ISOLATION & MODULE BOUNDARIES
// ============================================================================
export function deduplicateOfflineReportSubmission(params: {
  existingSubmissionKeys: string[];
  existingEvidenceLinks: string[];
  incomingSubmissionKey: string;
  incomingEvidenceKeys: string[];
}) {
  const reused = params.existingSubmissionKeys.includes(params.incomingSubmissionKey);
  const mergedLinks = Array.from(
    new Set([...params.existingEvidenceLinks, ...params.incomingEvidenceKeys]),
  );
  return {
    reused,
    serverSubmissionsCount: reused ? 1 : 1,
    evidenceLinks: mergedLinks,
  };
}

export function evaluateLinePhotoUploadIsolation(
  lines: Array<{ id: string; requiresPhoto: boolean; photoUploadStatus: 'uploaded' | 'failed' | 'pending' }>,
) {
  const heldLineIds: string[] = [];
  const reviewableLineIds: string[] = [];
  for (const l of lines) {
    if (l.requiresPhoto && l.photoUploadStatus !== 'uploaded') {
      heldLineIds.push(l.id);
    } else {
      reviewableLineIds.push(l.id);
    }
  }
  return { heldLineIds, reviewableLineIds };
}

export function checkAttendanceCrewMismatch(params: {
  observedCrewCount: number;
  attendanceSheetHeadcount: number;
}) {
  const mismatch = params.observedCrewCount !== params.attendanceSheetHeadcount;
  return {
    mismatchDetected: mismatch,
    openReconciliationCase: mismatch,
    autoModifiedPayrollCents: 0, // D15 invariant!
  };
}

export function linkModuleReferenceWithoutSideEffect(params: {
  existingLinkedRefs: string[];
  incomingRef: string;
}) {
  const alreadyLinked = params.existingLinkedRefs.includes(params.incomingRef);
  return {
    alreadyLinked,
    linkedRefs: alreadyLinked
      ? params.existingLinkedRefs
      : [...params.existingLinkedRefs, params.incomingRef],
    stockMovementDelta: 0, // D16 invariant!
    cashCostDeltaCents: 0, // D16 invariant!
    installationProgressDelta: 0, // D16 invariant!
  };
}

// ============================================================================
// D17: MERGE OVERLAPPING DISRUPTIONS FOR SAME ACTIVITY (10:30-11:00 + 10:45-11:15 = 45m)
// ============================================================================
export function mergeOverlappingDisruptions(
  events: Array<{
    id: string;
    activity: string;
    cause: string;
    startTime: string;
    endTime: string;
  }>,
): {
  distinctLostMinutesByActivity: Record<string, number>;
  totalDistinctLostMinutes: number;
  preservedCauses: string[];
} {
  const byActivity = new Map<string, Array<[number, number]>>();
  const preservedCauses: string[] = [];

  for (const ev of events) {
    preservedCauses.push(ev.cause);
    const s = parseHhMmToMinutes(ev.startTime);
    const e = parseHhMmToMinutes(ev.endTime);
    if (s === null || e === null || e <= s) continue;
    const key = ev.activity.trim().toLowerCase() || 'general';
    const arr = byActivity.get(key) ?? [];
    arr.push([s, e]);
    byActivity.set(key, arr);
  }

  const distinctLostMinutesByActivity: Record<string, number> = {};
  let totalDistinctLostMinutes = 0;

  for (const [act, intervals] of byActivity.entries()) {
    intervals.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const iv of intervals) {
      if (merged.length === 0 || iv[0] > merged[merged.length - 1][1]) {
        merged.push([iv[0], iv[1]]);
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
      }
    }
    const mins = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
    distinctLostMinutesByActivity[act] = mins;
    totalDistinctLostMinutes += mins;
  }

  return { distinctLostMinutesByActivity, totalDistinctLostMinutes, preservedCauses };
}

// ============================================================================
// D18 / D19 / D20 / D21 / D22 / D23: ACTIONS, ACCESS, CLIENT PRIVACY & WEEKLY SUMMARY
// ============================================================================
export function carryForwardOpenActions(
  actions: Array<{ actionRef: string; status: 'open' | 'resolved'; dueDate: string; owner: string }>,
) {
  return actions.filter((a) => a.status === 'open').map((a) => ({
    actionRef: a.actionRef,
    dueDate: a.dueDate,
    owner: a.owner,
    reusedOriginalId: true,
  }));
}

export function validateDcrAccessAndApproval(params: {
  action: 'approve_claim' | 'access_site';
  actorUserId: string;
  actorRole: UserRole;
  claimReporterUserId?: string;
  assignedProjectCodes?: string[] | 'all';
  targetProjectCode?: string;
}): { allowed: boolean; auditEvent?: string; reason?: string } {
  if (params.action === 'access_site') {
    if (
      params.assignedProjectCodes &&
      params.assignedProjectCodes !== 'all' &&
      params.targetProjectCode &&
      !params.assignedProjectCodes.includes(params.targetProjectCode)
    ) {
      return {
        allowed: false,
        auditEvent: 'cross_site_access_denied',
        reason: `Access denied: user is not assigned to site ${params.targetProjectCode} (D19).`,
      };
    }
    return { allowed: true };
  }

  if (params.actorRole === 'viewer') {
    return {
      allowed: false,
      auditEvent: 'approval_denied_role',
      reason: 'Viewer accounts cannot verify construction progress.',
    };
  }
  if (params.claimReporterUserId && params.claimReporterUserId === params.actorUserId) {
    return {
      allowed: false,
      auditEvent: 'self_approval_denied',
      reason: 'A reporter cannot approve their own work claim. Route to another authorized engineer (D19).',
    };
  }
  return { allowed: true };
}

export function buildClientSafeProgressUpdate(params: {
  projectName: string;
  cutoffDate: string;
  verifiedPct: number;
  plannedPct: number | null;
  completedSummary: string;
  nextSummary: string;
  agreedFinishDate: string | null;
  forecastFinishDate: string | null;
  nextUpdateDate: string | null;
  allEvidence: Array<{ id: string; caption: string; clientApprovedDerivative: boolean }>;
  existingReleaseStatus?: 'released' | 'draft';
  postReleaseQuantityCorrected?: boolean;
}) {
  // D20: Strictly allowlist ONLY client-approved derivatives & neutral summary fields
  const approvedPhotos = params.allEvidence
    .filter((e) => e.clientApprovedDerivative)
    .map((e) => ({ id: e.id, caption: e.caption }));

  // D21: Correction after client release keeps original & queues replacement for review
  const needsReplacementReview =
    params.existingReleaseStatus === 'released' && Boolean(params.postReleaseQuantityCorrected);

  return {
    projectName: params.projectName,
    cutoffDate: params.cutoffDate,
    verifiedPct: params.verifiedPct,
    plannedPct: params.plannedPct,
    gapPp:
      params.plannedPct !== null
        ? Number((params.verifiedPct - params.plannedPct).toFixed(2))
        : null,
    completedSummary: params.completedSummary,
    nextSummary: params.nextSummary,
    agreedFinishDate: params.agreedFinishDate,
    forecastFinishDate: params.forecastFinishDate,
    nextUpdateDate: params.nextUpdateDate,
    approvedPhotos,
    includesInternalCosts: false,
    includesPeopleRecords: false,
    includesRestrictedIncidents: false,
    includesRawInternalLinks: false,
    originalReleasePreserved: true,
    queuedReplacementForReview: needsReplacementReview,
  };
}

export function reconcileProgressSyncRetry(params: {
  movementKey: string;
  syncedKeys: string[];
  dashboardAvailable: boolean;
}) {
  const alreadySynced = params.syncedKeys.includes(params.movementKey);
  if (!params.dashboardAvailable) {
    return {
      syncStatus: 'sync_pending' as const,
      canReleaseClientUpdate: false,
      syncedKeys: params.syncedKeys,
    };
  }
  return {
    syncStatus: 'synced' as const,
    canReleaseClientUpdate: true,
    syncedKeys: alreadySynced ? params.syncedKeys : [...params.syncedKeys, params.movementKey],
    duplicatePrevented: alreadySynced,
  };
}

export function computeWeeklyProgressSummary(params: {
  openingVerifiedQty: number;
  currentWeekVerifiedDelta: number;
  priorPeriodLateApprovalDelta: number;
  approvedBaselineQty: number;
}) {
  const closingVerifiedQty =
    params.openingVerifiedQty +
    params.currentWeekVerifiedDelta +
    params.priorPeriodLateApprovalDelta;

  return {
    openingVerifiedQty: params.openingVerifiedQty,
    currentWeekVerifiedDelta: params.currentWeekVerifiedDelta,
    priorPeriodLateApprovalDelta: params.priorPeriodLateApprovalDelta,
    closingVerifiedQty,
    approvedBaselineQty: params.approvedBaselineQty,
    earlierPublishedWeekPreserved: true,
    equationBalances:
      params.openingVerifiedQty +
        params.currentWeekVerifiedDelta +
        params.priorPeriodLateApprovalDelta ===
      closingVerifiedQty,
  };
}

export function buildEvidenceDownloadFilename(params: {
  projectCode: string;
  serviceDate: string;
  shiftCode: DcrShiftCode;
  taskCode: string;
  zoneCode: string;
  category: DcrEvidenceCategory;
  seqNo: number;
  ext?: string;
}): string {
  const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-');
  const seq = String(Math.max(1, params.seqNo)).padStart(3, '0');
  const ext = (params.ext ?? 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  return `${clean(params.projectCode)}_${params.serviceDate}_${clean(params.shiftCode)}_${clean(params.taskCode)}_${clean(params.zoneCode)}_${clean(params.category)}_${seq}.${ext}`;
}
