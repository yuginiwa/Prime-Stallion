import { expect, test } from '@playwright/test';
import { sanitizeNextPath } from '../src/domain/cashflow';
import {
  anchorOvernightShift,
  buildClientSafeProgressUpdate,
  buildCopyYesterdayDraft,
  buildEvidenceDownloadFilename,
  carryForwardOpenActions,
  checkAttendanceCrewMismatch,
  computeReportingCoverage,
  computeWeeklyProgressSummary,
  deduplicateOfflineReportSubmission,
  evaluateLinePhotoUploadIsolation,
  evaluateNoWorkDayReport,
  evaluateWorkClaimProgress,
  linkModuleReferenceWithoutSideEffect,
  mergeOverlappingDisruptions,
  reconcileProgressSyncRetry,
  resolveReportingSlot,
  validateDcrAccessAndApproval,
} from '../src/domain/daily-reports';

// ============================================================================
// ROUTE & API AUTH PROTECTION
// ============================================================================

test('unauthenticated requests to /daily-reports and /api/daily-reports are blocked with strict headers', async ({
  request,
}) => {
  const pages = [
    '/daily-reports',
    '/daily-reports/new',
    '/daily-reports/review',
    '/daily-reports/photos',
    '/daily-reports/exports',
    '/daily-reports/00000000-0000-0000-0000-000000000001',
  ];

  for (const route of pages) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  for (const apiRoute of [
    '/api/daily-reports/forms/internal-report',
    '/api/daily-reports/forms/client-update',
    '/api/daily-reports/forms/field-record',
    '/api/daily-reports/forms/events-review',
    '/api/daily-reports/export?kind=register',
    '/api/daily-reports/export?kind=claims',
    '/api/daily-reports/export?kind=actions',
  ]) {
    const res = await request.get(apiRoute, { maxRedirects: 0 });
    expect(res.status(), apiRoute).toBe(401);
  }

  expect(sanitizeNextPath('/daily-reports')).toBe('/daily-reports');
  expect(sanitizeNextPath('/daily-reports/new')).toBe('/daily-reports/new');
  expect(sanitizeNextPath('/daily-reports/review')).toBe('/daily-reports/review');
  expect(sanitizeNextPath('/daily-reports/photos')).toBe('/daily-reports/photos');
  expect(sanitizeNextPath('/daily-reports/exports')).toBe('/daily-reports/exports');
});

// ============================================================================
// ACCEPTANCE TESTS D01–D24 (Prime Stallion Daily Construction Reports Spec)
// ============================================================================

test('D01: two supervisors opening the same reporting slot join one official report with attributed contributions', () => {
  const first = resolveReportingSlot([], {
    projectCode: 'PS-026',
    reportingArea: 'Ground Floor',
    serviceDate: '2026-12-16',
    shiftCode: 'DAY',
    supervisorId: 'sup-a',
  });
  expect(first.joinedExisting).toBe(false);
  expect(first.contributors).toEqual(['sup-a']);

  const second = resolveReportingSlot(
    [{ id: 'rep-1', slotKey: first.slotKey, contributors: first.contributors }],
    {
      projectCode: 'ps-026',
      reportingArea: 'ground floor',
      serviceDate: '2026-12-16',
      shiftCode: 'DAY',
      supervisorId: 'sup-b',
    },
  );
  expect(second.joinedExisting).toBe(true);
  expect(second.reportId).toBe('rep-1');
  expect(second.contributors).toEqual(['sup-a', 'sup-b']);
});

test('D02: rain-cancelled shift satisfied by no-work report without adding production progress', () => {
  const res = evaluateNoWorkDayReport({
    noWorkReason: 'Heavy continuous rain — exterior masonry unsafe',
    hasRestrictedIncident: false,
    deliveriesLoggedCount: 0,
    priorVerifiedProgressPct: 41.5,
  });
  expect(res.slotSatisfied).toBe(true);
  expect(res.productionProgressAddedPct).toBe(0);
  expect(res.resultingVerifiedProgressPct).toBe(41.5);
});

test('D03: overnight shift ending next morning produces one shift record anchored to original service date', () => {
  const shift = anchorOvernightShift({
    startDateIso: '2026-12-16',
    startTime: '22:00',
    endDateIso: '2026-12-17',
    endTime: '06:00',
  });
  expect(shift.anchoredServiceDate).toBe('2026-12-16');
  expect(shift.crossesMidnight).toBe(true);
  expect(shift.reportCount).toBe(1);
  expect(shift.datedEvents).toEqual([
    { event: 'shift_start', date: '2026-12-16', time: '22:00' },
    { event: 'shift_end', date: '2026-12-17', time: '06:00' },
  ]);
});

test('D04: copy yesterday carries structure & open actions only, never production, signatures, times, photos, or safety', () => {
  const draft = buildCopyYesterdayDraft({
    projectCode: 'PS-026',
    reportingArea: 'Ground Floor',
    crewSummary: '1 Foreman, 4 Masons, 2 Helpers',
    equipmentSummary: '1 Concrete Mixer',
    openActionRefs: ['A-1001'],
    reportedQty: 12,
    weatherAm: 'Clear',
    safetyStatus: 'none_reported',
    photoIds: ['ev-1', 'ev-2'],
    signedBy: 'Foreman Juan',
  });
  expect(draft.suggestedCrewSummary).toBe('1 Foreman, 4 Masons, 2 Helpers');
  expect(draft.carriedOpenActionRefs).toEqual(['A-1001']);
  expect(draft.reportedQty).toBe(0);
  expect(draft.shiftStart).toBe('');
  expect(draft.shiftEnd).toBe('');
  expect(draft.weatherAm).toBe('');
  expect(draft.weatherPm).toBe('');
  expect(draft.safetyStatus).toBe('awaiting_confirmation');
  expect(draft.photoIds).toEqual([]);
  expect(draft.signedBy).toBe('');
});

test('D05: five of six expected reports submitted and three verified yields 83.3% submitted, 50% verified, one missing', () => {
  const cov = computeReportingCoverage([
    { status: 'verified' },
    { status: 'verified' },
    { status: 'verified' },
    { status: 'submitted' },
    { status: 'in_review' },
    { status: 'missing' },
  ]);
  expect(cov.expectedCount).toBe(6);
  expect(cov.submittedCount).toBe(5);
  expect(cov.verifiedCount).toBe(3);
  expect(cov.missingCount).toBe(1);
  expect(cov.submittedPct).toBe(83.3);
  expect(cov.verifiedPct).toBe(50);
});

test('D06, D07, D08, D09: pending 10 m2 stays at 30 m2, split accept 8/hold 2 reaches 41.9%, releasing held 2 reaches 42%, and -1 m2 correction yields 39 m2', () => {
  // D06: Reported 10 m2 against 30 m2 already verified (200 m2 baseline, 10% weight, 40% other tasks)
  const d06 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 30,
    reportedQty: 10,
    acceptedQty: 0,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d06.canPostProgress).toBe(true);
  if (d06.canPostProgress) {
    expect(d06.verifiedToDateQty).toBe(30);
    expect(d06.pendingReviewQty).toBe(10);
    expect(d06.projectProgressPct).toBe(41.5);
  }

  // D07: Accept 8 m2 and hold 2 m2 -> 38 m2 verified, 2 m2 pending, 41.9% overall
  const d07 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 30,
    reportedQty: 10,
    acceptedQty: 8,
    heldQty: 2,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d07.canPostProgress).toBe(true);
  if (d07.canPostProgress) {
    expect(d07.verifiedToDateQty).toBe(38);
    expect(d07.pendingReviewQty).toBe(2);
    expect(d07.projectProgressPct).toBe(41.9);
  }

  // D08: Accept the held 2 m2 balance once -> 40 m2 verified, 42% overall
  const d08 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 38,
    reportedQty: 2,
    acceptedQty: 2,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d08.canPostProgress).toBe(true);
  if (d08.canPostProgress) {
    expect(d08.verifiedToDateQty).toBe(40);
    expect(d08.projectProgressPct).toBe(42);
    expect(d08.gapToPlanPp).toBe(-8);
  }

  // D09: Signed post-acceptance correction from 40 m2 to 39 m2 (-1 m2)
  const d09 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 40,
    reportedQty: 0,
    acceptedQty: 0,
    signedCorrectionQty: -1,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d09.canPostProgress).toBe(true);
  if (d09.canPostProgress) {
    expect(d09.verifiedToDateQty).toBe(39);
    expect(d09.projectProgressPct).toBe(41.95);
  }
});

test('D10, D11, D12: rework earns zero new quantity, excess over scope splits out, and missing/mismatched mapping blocks posting', () => {
  // D10: Rework on a previously accepted section earns 0 new qty
  const d10 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 40,
    reportedQty: 6,
    acceptedQty: 6,
    isRework: true,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d10.canPostProgress).toBe(true);
  if (d10.canPostProgress) {
    expect(d10.verifiedToDateQty).toBe(40);
  }

  // D11: Competing for last 5 m2 of 200 m2 scope with an 8 m2 claim commits 5 m2 and flags 3 m2 excess
  const d11 = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 195,
    reportedQty: 8,
    acceptedQty: 8,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d11.canPostProgress).toBe(true);
  if (d11.canPostProgress) {
    expect(d11.verifiedToDateQty).toBe(200);
    expect(d11.excessOverScopeQty).toBe(3);
  }

  // D12: Missing scope or unit mismatch blocks progress posting
  const d12Missing = evaluateWorkClaimProgress({
    approvedScopeQty: 0,
    priorVerifiedQty: 0,
    reportedQty: 12,
    acceptedQty: 12,
    missingScopeMapping: true,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d12Missing.canPostProgress).toBe(false);

  const d12Unit = evaluateWorkClaimProgress({
    approvedScopeQty: 200,
    priorVerifiedQty: 30,
    reportedQty: 12,
    acceptedQty: 12,
    unitMatchesBaseline: false,
    taskWeightPct: 10,
    otherTasksVerifiedPctPoints: 40,
    scheduledPlanPct: 50,
  });
  expect(d12Unit.canPostProgress).toBe(false);
});

test('D13 & D14: offline retry deduplicates submissions and evidence links, while failed photo holds only its linked line', () => {
  const d13 = deduplicateOfflineReportSubmission({
    existingSubmissionKeys: ['sub-offline-001'],
    existingEvidenceLinks: ['ev-photo-01'],
    incomingSubmissionKey: 'sub-offline-001',
    incomingEvidenceKeys: ['ev-photo-01', 'ev-photo-02'],
  });
  expect(d13.reused).toBe(true);
  expect(d13.serverSubmissionsCount).toBe(1);
  expect(d13.evidenceLinks).toEqual(['ev-photo-01', 'ev-photo-02']);

  const d14 = evaluateLinePhotoUploadIsolation([
    { id: 'line-a', requiresPhoto: true, photoUploadStatus: 'failed' },
    { id: 'line-b', requiresPhoto: true, photoUploadStatus: 'uploaded' },
    { id: 'line-c', requiresPhoto: false, photoUploadStatus: 'pending' },
  ]);
  expect(d14.heldLineIds).toEqual(['line-a']);
  expect(d14.reviewableLineIds).toEqual(['line-b', 'line-c']);
});

test('D15 & D16: attendance crew mismatch opens reconciliation without changing payroll, and duplicate delivery/inventory link has zero side effects', () => {
  const d15 = checkAttendanceCrewMismatch({
    observedCrewCount: 8,
    attendanceSheetHeadcount: 7,
  });
  expect(d15.mismatchDetected).toBe(true);
  expect(d15.openReconciliationCase).toBe(true);
  expect(d15.autoModifiedPayrollCents).toBe(0);

  const d16 = linkModuleReferenceWithoutSideEffect({
    existingLinkedRefs: ['INV-ISS-008'],
    incomingRef: 'INV-ISS-008',
  });
  expect(d16.alreadyLinked).toBe(true);
  expect(d16.linkedRefs).toEqual(['INV-ISS-008']);
  expect(d16.stockMovementDelta).toBe(0);
  expect(d16.cashCostDeltaCents).toBe(0);
  expect(d16.installationProgressDelta).toBe(0);
});

test('D17 & D18: two 30-min disruptions overlapping by 15 min merge to 45 distinct minutes, and open delivery actions carry forward with original due date', () => {
  const d17 = mergeOverlappingDisruptions([
    { id: '1', activity: 'MAS-01', cause: 'Heavy rain', startTime: '10:30', endTime: '11:00' },
    { id: '2', activity: 'MAS-01', cause: 'Mortar mixer fault', startTime: '10:45', endTime: '11:15' },
  ]);
  expect(d17.totalDistinctLostMinutes).toBe(45);
  expect(d17.distinctLostMinutesByActivity['mas-01']).toBe(45);
  expect(d17.preservedCauses).toEqual(['Heavy rain', 'Mortar mixer fault']);

  const d18 = carryForwardOpenActions([
    { actionRef: 'A-101', status: 'open', dueDate: '2026-12-17', owner: 'Buyer' },
    { actionRef: 'A-102', status: 'resolved', dueDate: '2026-12-16', owner: 'Foreman' },
  ]);
  expect(d18).toEqual([
    { actionRef: 'A-101', dueDate: '2026-12-17', owner: 'Buyer', reusedOriginalId: true },
  ]);
});

test('D19: foreman cannot approve their own work claim or access an unassigned site (both denied and audited)', () => {
  const selfAttempt = validateDcrAccessAndApproval({
    action: 'approve_claim',
    actorUserId: 'user-foreman',
    actorRole: 'encoder',
    claimReporterUserId: 'user-foreman',
  });
  expect(selfAttempt.allowed).toBe(false);
  expect(selfAttempt.auditEvent).toBe('self_approval_denied');

  const crossSite = validateDcrAccessAndApproval({
    action: 'access_site',
    actorUserId: 'user-foreman',
    actorRole: 'encoder',
    assignedProjectCodes: ['PS-026'],
    targetProjectCode: 'PS-099',
  });
  expect(crossSite.allowed).toBe(false);
  expect(crossSite.auditEvent).toBe('cross_site_access_denied');
});

test('D20 & D21: client update strips internal costs/people/incidents/unapproved photos, and post-release correction keeps original while queuing replacement', () => {
  const preview = buildClientSafeProgressUpdate({
    projectName: 'Residence Build',
    cutoffDate: '2026-12-16',
    verifiedPct: 42,
    plannedPct: 50,
    completedSummary: 'Verified 40 m2 of ground-floor masonry.',
    nextSummary: 'Confirm roof framing delivery.',
    agreedFinishDate: '2027-01-30',
    forecastFinishDate: '2027-02-04',
    nextUpdateDate: '2026-12-18',
    allEvidence: [
      { id: 'ev-1', caption: 'East wall finished', clientApprovedDerivative: true },
      { id: 'ev-2', caption: 'Internal cost note whiteboard', clientApprovedDerivative: false },
    ],
    existingReleaseStatus: 'released',
    postReleaseQuantityCorrected: true,
  });
  expect(preview.approvedPhotos).toEqual([{ id: 'ev-1', caption: 'East wall finished' }]);
  expect(preview.includesInternalCosts).toBe(false);
  expect(preview.includesPeopleRecords).toBe(false);
  expect(preview.includesRestrictedIncidents).toBe(false);
  expect(preview.includesRawInternalLinks).toBe(false);
  expect(preview.gapPp).toBe(-8);
  expect(preview.originalReleasePreserved).toBe(true);
  expect(preview.queuedReplacementForReview).toBe(true);
});

test('D22, D23, D24 & controlled evidence filename: dashboard outage retry, weekly late approval reconciliation, and no-work day preserving incident + delivery', () => {
  // D22: Outage marks sync_pending and blocks client release until retry succeeds without duplicate
  const outage = reconcileProgressSyncRetry({
    movementKey: 'mov-001',
    syncedKeys: [],
    dashboardAvailable: false,
  });
  expect(outage.syncStatus).toBe('sync_pending');
  expect(outage.canReleaseClientUpdate).toBe(false);

  const recovered = reconcileProgressSyncRetry({
    movementKey: 'mov-001',
    syncedKeys: [],
    dashboardAvailable: true,
  });
  expect(recovered.syncStatus).toBe('synced');
  expect(recovered.canReleaseClientUpdate).toBe(true);
  expect(recovered.syncedKeys).toEqual(['mov-001']);

  const retryDup = reconcileProgressSyncRetry({
    movementKey: 'mov-001',
    syncedKeys: recovered.syncedKeys,
    dashboardAvailable: true,
  });
  expect(retryDup.duplicatePrevented).toBe(true);
  expect(retryDup.syncedKeys).toEqual(['mov-001']);

  // D23: Late approval from previous week identified separately while equation balances
  const weekly = computeWeeklyProgressSummary({
    openingVerifiedQty: 30,
    currentWeekVerifiedDelta: 10,
    priorPeriodLateApprovalDelta: 4,
    approvedBaselineQty: 200,
  });
  expect(weekly.closingVerifiedQty).toBe(44);
  expect(weekly.earlierPublishedWeekPreserved).toBe(true);
  expect(weekly.equationBalances).toBe(true);

  // D24: No-work day with restricted incident and delivery saves both without posting production
  const d24 = evaluateNoWorkDayReport({
    noWorkReason: 'Typhoon signal stop-work order',
    hasRestrictedIncident: true,
    restrictedIncidentRef: 'INC-2026-014',
    deliveriesLoggedCount: 1,
    priorVerifiedProgressPct: 42,
  });
  expect(d24.slotSatisfied).toBe(true);
  expect(d24.productionProgressAddedPct).toBe(0);
  expect(d24.incidentPreserved).toBe(true);
  expect(d24.restrictedIncidentRef).toBe('INC-2026-014');
  expect(d24.deliveriesSavedCount).toBe(1);

  // Controlled evidence download filename convention
  expect(
    buildEvidenceDownloadFilename({
      projectCode: 'PS-026',
      serviceDate: '2026-12-16',
      shiftCode: 'DAY',
      taskCode: 'MAS-01',
      zoneCode: 'GF East',
      category: 'after',
      seqNo: 1,
      ext: 'jpg',
    }),
  ).toBe('PS-026_2026-12-16_DAY_MAS-01_GF-EAST_AFTER_001.jpg');
});
