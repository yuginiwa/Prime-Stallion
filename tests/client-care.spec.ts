import { expect, test } from '@playwright/test';
import { sanitizeNextPath } from '../src/domain/cashflow';
import {
  activateHandoverIdempotently,
  assembleClientReleaseSnapshot,
  buildPaymentProofDownloadFilename,
  buildServiceEvidenceFilename,
  computeBillingProofState,
  computeFirstVisitResolution,
  deduplicateOfflineClientMessage,
  deduplicateOfflineEvidenceAndMovements,
  evaluateCaseClosureAndRecurrence,
  evaluateClientDecisionSubmission,
  evaluateCoverageBoundaryAndTransfer,
  evaluateServiceIntake,
  evaluateUnitScopedAccess,
  evaluateVisitScopeAndBilling,
  reconcileHandoverPunchWithoutDuplicate,
  reserveVisitSlotAtomically,
  resolveVendorDelayOwnership,
  routeCoverageDispute,
  validateTechnicianUnitAccess,
} from '../src/domain/client-care';

// ============================================================================
// ROUTE & API AUTH PROTECTION
// ============================================================================

test('unauthenticated requests to /after-sales, /service, /client, /admin, and /api/client-care are blocked with strict headers', async ({
  request,
}) => {
  const pages = [
    '/after-sales',
    '/after-sales/register',
    '/after-sales/calendar',
    '/after-sales/cases/00000000-0000-0000-0000-000000000001',
    '/service/work-orders/00000000-0000-0000-0000-000000000001',
    '/client',
    '/client/updates',
    '/client/decisions',
    '/client/billing',
    '/client/service/new',
    '/client/cases/00000000-0000-0000-0000-000000000001',
    '/admin/client-access',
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
    '/api/client-care/forms/turnover',
    '/api/client-care/forms/warranty-register',
    '/api/client-care/forms/service-request',
    '/api/client-care/forms/visit-record',
    '/api/client-care/export?kind=cases',
    '/api/client-care/export?kind=register',
    '/api/client-care/export?kind=proofs',
  ]) {
    const res = await request.get(apiRoute, { maxRedirects: 0 });
    expect(res.status(), apiRoute).toBe(401);
  }

  expect(sanitizeNextPath('/after-sales')).toBe('/after-sales');
  expect(sanitizeNextPath('/after-sales/register')).toBe('/after-sales/register');
  expect(sanitizeNextPath('/client')).toBe('/client');
  expect(sanitizeNextPath('/client/service/new')).toBe('/client/service/new');
  expect(sanitizeNextPath('/admin/client-access')).toBe('/admin/client-access');
});

// ============================================================================
// WARRANTY & AFTER-SALES ACCEPTANCE TESTS (W01–W18)
// ============================================================================

test('W01: handover activation retries create one property link and one register entry per component and source version', () => {
  const first = activateHandoverIdempotently({
    existingActivationKeys: [],
    existingComponentKeys: [],
    activationKey: 'act-ps026-u1',
    projectCode: 'PS-026',
    unitLabel: 'Unit 1',
    components: [{ componentCode: 'CAB-K01', sourceVersion: 'v1' }],
  });
  expect(first.propertyLinksCount).toBe(1);
  expect(first.totalRegisterEntries).toBe(1);

  const retry = activateHandoverIdempotently({
    existingActivationKeys: ['act-ps026-u1'],
    existingComponentKeys: first.newlyCreatedKeys,
    activationKey: 'act-ps026-u1',
    projectCode: 'PS-026',
    unitLabel: 'Unit 1',
    components: [{ componentCode: 'CAB-K01', sourceVersion: 'v1' }],
  });
  expect(retry.reusedActivation).toBe(true);
  expect(retry.totalRegisterEntries).toBe(1);
  expect(retry.newlyCreatedKeys).toEqual([]);
});

test('W02, W03, W04, W05: missing warranty doc opens review, danger escalates without photo, punch links without due-date reset, retry deduplicates', () => {
  // W02 & W03: No warranty doc + possible immediate danger + zero photos
  const urgent = evaluateServiceIntake({
    existingCasesBySubmissionKey: {},
    submissionKey: 'sub-urgent-1',
    hasWarrantyDocOnFile: false,
    dangerFlag: 'possible_danger',
    attachedEvidenceIds: [],
  });
  expect(urgent.accepted).toBe(true);
  expect(urgent.openedRecordsReview).toBe(true);
  expect(urgent.urgentEscalated).toBe(true);
  expect(urgent.showImmediateEmergencyOptions).toBe(true);
  expect(urgent.blockedForMissingPhoto).toBe(false);

  // W04: Existing punch item linked without resetting original due date
  const punchLinked = evaluateServiceIntake({
    existingCasesBySubmissionKey: {},
    submissionKey: 'sub-punch-1',
    hasWarrantyDocOnFile: true,
    dangerFlag: 'no_danger',
    attachedEvidenceIds: ['ev-1'],
    existingPunchItem: { punchRef: 'PL-012', originalDueDate: '2027-02-20' },
  });
  expect(punchLinked.linkedPunchRef).toBe('PL-012');
  expect(punchLinked.preservedPunchDueDate).toBe('2027-02-20');
  expect(punchLinked.resetPunchDueDate).toBe(false);

  // W05: Repeated submission returns original case ref & preserves all distinct evidence
  const retry = evaluateServiceIntake({
    existingCasesBySubmissionKey: { 'sub-punch-1': { caseRef: 'AS-0042', evidenceIds: ['ev-1'] } },
    submissionKey: 'sub-punch-1',
    hasWarrantyDocOnFile: true,
    dangerFlag: 'no_danger',
    attachedEvidenceIds: ['ev-1', 'ev-2'],
  });
  expect(retry.reusedCaseRef).toBe('AS-0042');
  expect(retry.evidenceIds).toEqual(['ev-1', 'ev-2']);
});

test('W06 & W07: boundary date or ownership change requires human review, and atomic slot reservation prevents double booking', () => {
  const boundary = evaluateCoverageBoundaryAndTransfer({
    reportDateIso: '2028-02-08',
    verifiedEndDateIso: '2028-02-08',
    ownershipChanged: true,
  });
  expect(boundary.autoRejected).toBe(false);
  expect(boundary.requiresRecordedReview).toBe(true);
  expect(boundary.flags).toContain('boundary_or_post_term_date');
  expect(boundary.flags).toContain('ownership_transfer_review');

  const slotConflict = reserveVisitSlotAtomically({
    bookedSlots: [{ techName: 'Joinery Team A', dateIso: '2027-02-17', window: '09:00-11:00' }],
    requested: { techName: 'Joinery Team A', dateIso: '2027-02-17', window: '09:00-11:00' },
    alternativeWindows: ['09:00-11:00', '11:00-13:00', '13:00-15:00'],
  });
  expect(slotConflict.booked).toBe(false);
  expect(slotConflict.doubleBooked).toBe(false);
  expect(slotConflict.createdDuplicateCase).toBe(false);
  expect(slotConflict.offeredAlternatives).toEqual(['11:00-13:00', '13:00-15:00']);
});

test('W08, W09, W10: inspection assumes no paid repair auth, mixed scope keeps covered at ₱0 vs optional ₱1,800, and pending part keeps case open', () => {
  const inspection = evaluateVisitScopeAndBilling({
    visitType: 'inspection',
    coveredItemTitle: 'Kitchen drawer alignment',
    optionalPaidItem: { title: 'Drawer organizer', amountCents: 180_000, clientAuthorized: false },
    requiresAdditionalPart: false,
  });
  expect(inspection.paidRepairAuthorized).toBe(false);
  expect(inspection.coveredClientChargeCents).toBe(0);
  expect(inspection.optionalClientBillableCents).toBe(0);

  const mixedAuthorized = evaluateVisitScopeAndBilling({
    visitType: 'mixed',
    coveredItemTitle: 'Kitchen drawer alignment',
    optionalPaidItem: { title: 'Drawer organizer', amountCents: 180_000, clientAuthorized: true },
    requiresAdditionalPart: true,
  });
  expect(mixedAuthorized.coveredClientChargeCents).toBe(0);
  expect(mixedAuthorized.optionalClientBillableCents).toBe(180_000);
  expect(mixedAuthorized.caseRemainsOpen).toBe(true);
  expect(mixedAuthorized.pendingActionRequired).toBe(true);
});

test('W11, W12, W13: technician unit lock denies & logs unrelated unit, coordinator owns vendor delay updates, and dispute routes to second reviewer', () => {
  const techDenied = validateTechnicianUnitAccess({
    assignedUnitKey: 'PS-026::UNIT-A',
    requestedUnitKey: 'PS-026::UNIT-B',
    assignmentActive: true,
  });
  expect(techDenied.allowed).toBe(false);
  expect(techDenied.auditEvent).toBe('technician_unauthorized_unit_access');

  const vendorDelay = resolveVendorDelayOwnership({
    vendorResponded: false,
    internalCoordinatorName: 'Coordinator Ana',
    nextClientUpdateDue: '2027-02-20',
  });
  expect(vendorDelay.clientUpdateOwner).toBe('Coordinator Ana');
  expect(vendorDelay.vendorFollowUpRequired).toBe(true);

  const sameReviewerBlocked = routeCoverageDispute({
    firstReviewerId: 'rev-1',
    proposedSecondReviewerId: 'rev-1',
    priorOutcome: 'paid_service_offered',
  });
  expect(sameReviewerBlocked.accepted).toBe(false);
  expect(sameReviewerBlocked.priorDecisionPreserved).toBe(true);

  const secondReviewerOk = routeCoverageDispute({
    firstReviewerId: 'rev-1',
    proposedSecondReviewerId: 'rev-2',
    priorOutcome: 'paid_service_offered',
  });
  expect(secondReviewerOk.accepted).toBe(true);
  expect(secondReviewerOk.assignedSecondReviewerId).toBe('rev-2');
});

test('W14, W15, W16, W17, W18 & FVR/filenames: nonresponse unconfirmed closure, recurrence, finance preservation, offline replay, and multi-issue lock', () => {
  // W14: Nonresponse cannot claim client acceptance
  const unconfirmed = evaluateCaseClosureAndRecurrence({
    issues: [{ id: '1', status: 'resolved' }],
    clientConfirmedResolution: false,
    adminClosePolicyApplied: true,
    contactAttemptsCount: 3,
    financeReconciliationPending: true,
  });
  expect(unconfirmed.resultingStatus).toBe('closed_unconfirmed');
  expect(unconfirmed.countedAsConfirmedResolution).toBe(false);
  // W16: Closing keeps Finance accessible and adds 0 construction progress
  expect(unconfirmed.constructionProgressAddedPct).toBe(0);
  expect(unconfirmed.financeRecordsAccessible).toBe(true);

  // W15: Recurrence after closure preserves history & flags linked recurrence
  const recurrence = evaluateCaseClosureAndRecurrence({
    issues: [{ id: '1', status: 'resolved' }],
    clientConfirmedResolution: true,
    isRecurrenceAfterClosure: true,
    originalCaseRef: 'AS-0042',
  });
  expect(recurrence.resultingStatus).toBe('reopened');
  expect(recurrence.originalHistoryPreserved).toBe(true);
  expect(recurrence.linkedRecurrenceOf).toBe('AS-0042');

  // W17: Replayed offline evidence & parts movement create one link each
  const replay = deduplicateOfflineEvidenceAndMovements({
    existingFileKeys: ['ev-k1'],
    existingMovementRefs: ['ISS-0042'],
    replayedFileKey: 'ev-k1',
    replayedMovementRef: 'ISS-0042',
  });
  expect(replay.fileLinks).toEqual(['ev-k1']);
  expect(replay.movementRefs).toEqual(['ISS-0042']);
  expect(replay.duplicateFilePrevented).toBe(true);
  expect(replay.duplicateMovementPrevented).toBe(true);

  // W18: One issue fixed while second remains open keeps entire case open
  const multiIssue = evaluateCaseClosureAndRecurrence({
    issues: [
      { id: '1', status: 'resolved' },
      { id: '2', status: 'awaiting_parts', nextOwner: 'Buyer', nextDueDate: '2027-02-25' },
    ],
    clientConfirmedResolution: true,
  });
  expect(multiIssue.canCloseCase).toBe(false);
  expect(multiIssue.nextOwner).toBe('Buyer');
  expect(multiIssue.nextDueDate).toBe('2027-02-25');

  // FVR denominator excludes in-window and unconfirmed closures
  const fvr = computeFirstVisitResolution([
    { completedVisitsCount: 1, observationWindowComplete: true, hadRecurrenceInWindow: false, confirmedClientResolution: true },
    { completedVisitsCount: 2, observationWindowComplete: true, hadRecurrenceInWindow: false, confirmedClientResolution: true },
    { completedVisitsCount: 1, observationWindowComplete: false, hadRecurrenceInWindow: false, confirmedClientResolution: true },
    { completedVisitsCount: 1, observationWindowComplete: true, hadRecurrenceInWindow: false, confirmedClientResolution: false },
  ]);
  expect(fvr).toEqual({ numerator: 1, denominator: 2, ratePct: 50 });

  expect(
    buildServiceEvidenceFilename({
      projectCode: 'PS-026',
      caseRef: 'AS-0042',
      roomCode: 'Kitchen',
      category: 'after',
      seqNo: 1,
    }),
  ).toBe('PS-026_AS-0042_KITCHEN_AFTER_01.jpg');
});

// ============================================================================
// CLIENT PORTAL ACCEPTANCE TESTS (C01–C16)
// ============================================================================

test('C01, C02, C11, C14, C16: unit isolation, revoked rep session kill, non-financial viewer hide, ownership verification, and post-PM closure access', () => {
  // C01: Unit A user cannot access Unit B
  const crossUnit = evaluateUnitScopedAccess({
    membership: { status: 'active', projectCode: 'PS-026', unitLabel: 'Unit A', canViewBilling: true },
    targetProjectCode: 'PS-026',
    targetUnitLabel: 'Unit B',
  });
  expect(crossUnit.allowed).toBe(false);
  expect(crossUnit.discloseMetadata).toBe(false);

  // C02: Revoked representative denied & sessions invalidated
  const revoked = evaluateUnitScopedAccess({
    membership: { status: 'revoked', projectCode: 'PS-026', unitLabel: 'Unit A', canViewBilling: false },
    targetProjectCode: 'PS-026',
    targetUnitLabel: 'Unit A',
  });
  expect(revoked.allowed).toBe(false);
  expect(revoked.sessionsInvalidated).toBe(true);

  // C11: Non-financial viewer gets zero billing amounts/metadata
  const noBilling = evaluateUnitScopedAccess({
    membership: { status: 'active', projectCode: 'PS-026', unitLabel: 'Unit A', canViewBilling: false },
    targetProjectCode: 'PS-026',
    targetUnitLabel: 'Unit A',
    requestingBillingView: true,
  });
  expect(noBilling.allowed).toBe(false);
  expect(noBilling.discloseMetadata).toBe(false);

  // C14: Ownership change requires independent verification
  const ownerChange = evaluateUnitScopedAccess({
    membership: { status: 'active', projectCode: 'PS-026', unitLabel: 'Unit A', canViewBilling: true, ownershipVerified: false },
    targetProjectCode: 'PS-026',
    targetUnitLabel: 'Unit A',
    ownershipChanged: true,
  });
  expect(ownerChange.allowed).toBe(false);
  expect(ownerChange.requiresOwnershipVerification).toBe(true);

  // C16: Closed PM job retains authorized service & finance access
  const postPmClosure = evaluateUnitScopedAccess({
    membership: { status: 'active', projectCode: 'PS-026', unitLabel: 'Unit A', canViewBilling: true },
    targetProjectCode: 'PS-026',
    targetUnitLabel: 'Unit A',
    requestingBillingView: true,
    projectClosedInPm: true,
  });
  expect(postPmClosure.allowed).toBe(true);
  expect(postPmClosure.accessibleAfterPmClosure).toBe(true);
});

test('C03, C04, C12: approved snapshot strips hidden notes, stays frozen after internal edits, and remains visible when email fails', () => {
  const snap = assembleClientReleaseSnapshot({
    releaseRef: 'REL-001',
    approvedSummary: '42% complete against 50% planned.',
    approvedVerifiedPct: 42,
    internalNotes: ['Supplier quote margin 18%', 'Internal crew note'],
    allFiles: [
      { ref: 'F-1', label: 'East wall finished', clientApproved: true },
      { ref: 'F-2', label: 'Internal cost sheet', clientApproved: false },
    ],
    laterInternalPctEdit: 45,
    emailDeliverySucceeded: false,
  });
  expect(snap.includesInternalNotes).toBe(false);
  expect(snap.permittedFiles).toEqual([{ ref: 'F-1', label: 'East wall finished' }]);
  expect(snap.publishedVerifiedPct).toBe(42); // C04: Unchanged!
  expect(snap.visibleInPortal).toBe(true); // C12: Still visible in portal!
  expect(snap.notificationStatus).toBe('failed');
  expect(snap.requiresDeliveryRetryFollowUp).toBe(true);
});

test('C05, C06, C07: superseded revision rejected, co-owner disagreement routes to conflict review without auto-approval, and signed-scope gazebo rejected', () => {
  // C05: Superseded version rejected
  const stale = evaluateClientDecisionSubmission({
    currentVersion: 2,
    submittedVersion: 1,
    inSignedScope: false,
    requiredQuorum: 1,
    responsesOnCurrentVersion: [],
  });
  expect(stale.accepted).toBe(false);
  expect(stale.status).toBe('superseded');
  expect(stale.latestVersion).toBe(2);

  // C06: Two co-owners disagree -> conflict_review, zero auto-approval/billing
  const conflict = evaluateClientDecisionSubmission({
    currentVersion: 2,
    submittedVersion: 2,
    inSignedScope: false,
    requiredQuorum: 2,
    responsesOnCurrentVersion: [
      { responderId: 'owner-1', action: 'choose', option: 'Finish A' },
      { responderId: 'owner-2', action: 'choose', option: 'Finish B' },
    ],
  });
  expect(conflict.status).toBe('conflict_review');
  expect(conflict.routedForCoordinatorResolution).toBe(true);
  expect(conflict.triggersAutoApprovalOrBilling).toBe(false);

  // C07: Gazebo already in signed scope rejected as duplicate addition
  const dupScope = evaluateClientDecisionSubmission({
    currentVersion: 1,
    submittedVersion: 1,
    inSignedScope: true,
    requiredQuorum: 1,
    responsesOnCurrentVersion: [],
  });
  expect(dupScope.accepted).toBe(false);
  expect(dupScope.triggersAutoApprovalOrBilling).toBe(false);
});

test('C08, C09, C10, C13, C15 & proof filename: ₱40k proof dedup/match/unmatched math, handover punch preservation, and offline message retry', () => {
  // C08: ₱200k billing, ₱10k held, ₱50k cleared -> submit ₱40k proof TWICE -> 1 review item, Outstanding stays ₱140k
  const pendingState = computeBillingProofState({
    grossBillingCents: 20_000_000,
    retentionHeldCents: 1_000_000,
    priorClearedCents: 5_000_000,
    proofs: [
      { submissionKey: 'prf-40k', claimedAmountCents: 4_000_000, status: 'pending_review' },
      { submissionKey: 'prf-40k', claimedAmountCents: 4_000_000, status: 'pending_review' },
    ],
  });
  expect(pendingState.reviewItemsCount).toBe(1);
  expect(pendingState.clearedToDateCents).toBe(5_000_000);
  expect(pendingState.pendingReviewCents).toBe(4_000_000);
  expect(pendingState.outstandingCents).toBe(14_000_000);
  expect(pendingState.heldRetentionCents).toBe(1_000_000);

  // C09: Finance confirms ₱40k and notification retries -> Cleared becomes ₱90k & Outstanding ₱100k ONCE
  const confirmedState = computeBillingProofState({
    grossBillingCents: 20_000_000,
    retentionHeldCents: 1_000_000,
    priorClearedCents: 5_000_000,
    proofs: [
      { submissionKey: 'prf-40k-a', allocationKey: 'alloc-1', claimedAmountCents: 4_000_000, status: 'matched', matchedAmountCents: 4_000_000 },
      { submissionKey: 'prf-40k-b', allocationKey: 'alloc-1', claimedAmountCents: 4_000_000, status: 'matched', matchedAmountCents: 4_000_000 },
    ],
  });
  expect(confirmedState.clearedToDateCents).toBe(9_000_000);
  expect(confirmedState.pendingReviewCents).toBe(0);
  expect(confirmedState.outstandingCents).toBe(10_000_000);

  // C10: Unmatched proof or returned cheque -> Cleared stays ₱50k, Outstanding ₱140k, private next step shown
  const unmatchedState = computeBillingProofState({
    grossBillingCents: 20_000_000,
    retentionHeldCents: 1_000_000,
    priorClearedCents: 5_000_000,
    proofs: [
      { submissionKey: 'prf-40k', claimedAmountCents: 4_000_000, status: 'unmatched' },
    ],
  });
  expect(unmatchedState.clearedToDateCents).toBe(5_000_000);
  expect(unmatchedState.outstandingCents).toBe(14_000_000);
  expect(unmatchedState.privateNextStepRequired).toBe(true);

  // C13: Handover pack preserves unresolved punch item without duplicating
  const punch = reconcileHandoverPunchWithoutDuplicate({
    existingPunchRefs: ['PL-012'],
    punchRef: 'PL-012',
  });
  expect(punch.createdDuplicate).toBe(false);
  expect(punch.serviceRouteAvailable).toBe(true);
  expect(punch.punchRefs).toEqual(['PL-012']);

  // C15: Offline question retried creates exactly 1 message
  const msg1 = deduplicateOfflineClientMessage({
    existingKeys: [],
    idempotencyKey: 'offline-msg-1',
    body: 'When will tiles arrive?',
  });
  expect(msg1.createdMessagesCount).toBe(1);
  const msg2 = deduplicateOfflineClientMessage({
    existingKeys: msg1.keys,
    idempotencyKey: 'offline-msg-1',
    body: 'When will tiles arrive?',
  });
  expect(msg2.reused).toBe(true);
  expect(msg2.createdMessagesCount).toBe(0);

  expect(
    buildPaymentProofDownloadFilename({
      projectCode: 'PS-026',
      billingRef: 'BIL-003',
      proofRef: 'PRF-0041',
      seqNo: 1,
    }),
  ).toBe('PS-026_BIL-003_PRF-0041_01.pdf');
});
