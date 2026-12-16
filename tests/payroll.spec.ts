import { expect, test } from '@playwright/test';
import { sanitizeNextPath } from '../src/domain/cashflow';
import {
  buildCashPayrollLedgerLegs,
  buildPaymentProofDownloadName,
  checkStaleApprovalInvalidation,
  computeMultiSiteEmployeeStatement,
  computePostLockPayAdjustment,
  deduplicateOfflineTimeEvent,
  deduplicateSettlementAndProofs,
  evaluateCombinedEmployeeDay,
  evaluateDailyAttendanceSegment,
  evaluatePaymentSubmissionGuard,
  evaluateSiteAssignmentRevocation,
  previewRosterImport,
  reconcileBankBatchDebit,
  reconcileMonthlyStatutoryContribution,
  reconcilePartialPaydaySettlement,
  resolveApplicableRateForDate,
  validatePayrollAccessAndApproval,
  type PayWorkerRateRow,
} from '../src/domain/payroll';

// ============================================================================
// ROUTE & API AUTH PROTECTION
// ============================================================================

test('unauthenticated requests to /attendance, /payroll, /me, and /api/payroll are blocked with strict headers', async ({
  request,
}) => {
  const pages = [
    '/payroll',
    '/attendance/today',
    '/attendance/review',
    '/payroll/runs',
    '/payroll/payments',
    '/payroll/settings',
    '/me/payslips',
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
    '/api/payroll/forms/daily-attendance',
    '/api/payroll/forms/time-review',
    '/api/payroll/forms/payslip',
    '/api/payroll/forms/cash-ack',
    '/api/payroll/export?kind=attendance',
    '/api/payroll/export?kind=register',
  ]) {
    const res = await request.get(apiRoute, { maxRedirects: 0 });
    expect(res.status(), apiRoute).toBe(401);
  }

  expect(sanitizeNextPath('/attendance/today')).toBe('/attendance/today');
  expect(sanitizeNextPath('/payroll/runs')).toBe('/payroll/runs');
  expect(sanitizeNextPath('/me/payslips')).toBe('/me/payslips');
});

// ============================================================================
// ACCEPTANCE TESTS P01–P24 (Prime Stallion Payroll & Attendance Spec)
// ============================================================================

test('P01: importing the same employee twice produces one unique profile and flags duplicates', () => {
  const preview = previewRosterImport(
    [
      { employeeCode: 'E-014', fullName: 'Worker A', trade: 'Tile Setter', projectCode: 'P-1', dailyRateCents: 80000 },
      { employeeCode: 'e-014', fullName: 'Worker A Duplicate', trade: 'Tile Setter', projectCode: 'P-1', dailyRateCents: 80000 },
    ],
    [],
  );

  expect(preview.uniqueProfiles).toHaveLength(1);
  expect(preview.flaggedDuplicates).toHaveLength(1);
  expect(preview.flaggedDuplicates[0].employeeCode).toBe('E-014');
});

test('P02: submitting an offline punch three times yields one immutable event and rejects conflicting payload', () => {
  const punch = {
    idempotencyKey: 'dev-1-punch-001',
    workerId: 'w-14',
    workDate: '2026-12-16',
    eventType: 'time_in' as const,
    localTimeText: '08:00',
  };

  const first = deduplicateOfflineTimeEvent([], punch);
  expect(first.ok).toBe(true);
  expect(first.reused).toBe(false);
  expect(first.events).toHaveLength(1);

  const second = deduplicateOfflineTimeEvent(first.events, punch);
  expect(second.ok).toBe(true);
  expect(second.reused).toBe(true);
  expect(second.events).toHaveLength(1);

  const third = deduplicateOfflineTimeEvent(second.events, punch);
  expect(third.ok).toBe(true);
  expect(third.reused).toBe(true);
  expect(third.events).toHaveLength(1);

  const conflict = deduplicateOfflineTimeEvent(third.events, { ...punch, localTimeText: '09:00' });
  expect(conflict.ok).toBe(false);
});

test('P03: missing checkout fabricates zero hours and assigns Needs confirmation exception', () => {
  const res = evaluateDailyAttendanceSegment({
    timeIn: '08:00',
    timeOut: '',
  });
  expect(res.status).toBe('needs_confirmation');
  expect(res.isMissingCheckout).toBe(true);
  expect(res.workedMinutes).toBe(0);
  expect(res.regularMinutes).toBe(0);
});

test('P04 & P05: simultaneous site overlap is flagged; sequential 6h + 4h site transfer evaluates as 10h ordinary day (8h reg + 2h OT)', () => {
  // P04: Overlapping intervals at two sites
  const overlap = evaluateCombinedEmployeeDay([
    {
      segmentId: 's1',
      shiftId: 'sh1',
      workDate: '2026-12-16',
      projectCode: 'SITE-A',
      workCode: 'FIN-01',
      startMinuteOfDay: 480, // 08:00
      endMinuteOfDay: 780, // 13:00
      unpaidBreakMinutes: 0,
      dayType: 'ordinary',
    },
    {
      segmentId: 's2',
      shiftId: 'sh2',
      workDate: '2026-12-16',
      projectCode: 'SITE-B',
      workCode: 'FIN-02',
      startMinuteOfDay: 720, // 12:00 (overlaps 12:00-13:00!)
      endMinuteOfDay: 1020, // 17:00
      unpaidBreakMinutes: 0,
      dayType: 'ordinary',
    },
  ]);
  expect(overlap.hasOverlap).toBe(true);
  expect(overlap.overlapPairs).toHaveLength(1);

  // P05: Move sites after 6h (08:00-14:00) and work 4h more (15:00-19:00) -> 10h combined
  const sequential = evaluateCombinedEmployeeDay([
    {
      segmentId: 's1',
      shiftId: 'sh1',
      workDate: '2026-12-16',
      projectCode: 'SITE-A',
      workCode: 'FIN-01',
      startMinuteOfDay: 480, // 08:00
      endMinuteOfDay: 840, // 14:00 (6h)
      unpaidBreakMinutes: 0,
      dayType: 'ordinary',
    },
    {
      segmentId: 's2',
      shiftId: 'sh1',
      workDate: '2026-12-16',
      projectCode: 'SITE-B',
      workCode: 'FIN-02',
      startMinuteOfDay: 900, // 15:00
      endMinuteOfDay: 1140, // 19:00 (4h)
      unpaidBreakMinutes: 0,
      dayType: 'ordinary',
    },
  ]);
  expect(sequential.hasOverlap).toBe(false);
  expect(sequential.totalWorkedMinutes).toBe(600);
  expect(sequential.regularMinutes).toBe(480);
  expect(sequential.overtimeMinutes).toBe(120);
});

test('P06, P07 & P08: 08:00-19:00 with 1h break earns ₱1,050; unauthorized OT retains interval for review; rain standby/paid leave overlap flagged', () => {
  // P06: 08:00-19:00 with 12:00-13:00 unpaid break -> 8h reg + 2h OT
  const seg = evaluateDailyAttendanceSegment({
    timeIn: '08:00',
    breakOut: '12:00',
    breakBack: '13:00',
    timeOut: '19:00',
    otPreAuthorized: true,
  });
  expect(seg.workedMinutes).toBe(600);
  expect(seg.regularMinutes).toBe(480);
  expect(seg.overtimeMinutes).toBe(120);

  const dayPay = computeMultiSiteEmployeeStatement({
    segments: [
      {
        workDate: '2026-12-16',
        projectCode: 'P-A',
        projectName: 'Site A',
        workCode: 'FIN-01',
        regularMinutes: seg.regularMinutes,
        overtimeMinutes: seg.overtimeMinutes,
        dailyRateCents: 80000,
      },
    ],
    employeeDeductionsCents: 0,
    requestedAdvanceRecoveryCents: 0,
    eligibleAdvanceBalanceCents: 0,
    employerCostCents: 0,
  });
  expect(dayPay.regularPayCents).toBe(80000);
  expect(dayPay.overtimePayCents).toBe(25000);
  expect(dayPay.grossCents).toBe(105000); // ₱1,050 exact!

  // P07: Extra work without prior authorization retains all 120 OT minutes & flags pending_review
  const unauth = evaluateDailyAttendanceSegment({
    timeIn: '08:00',
    breakOut: '12:00',
    breakBack: '13:00',
    timeOut: '19:00',
    otPreAuthorized: false,
  });
  expect(unauth.overtimeMinutes).toBe(120);
  expect(unauth.status).toBe('pending_review');

  // P08: Rain standby or paid leave overlapping work flags review without duplicating worked minutes
  const overlapLeave = evaluateDailyAttendanceSegment({
    timeIn: '08:00',
    timeOut: '17:00',
    breakOut: '12:00',
    breakBack: '13:00',
    standbyMinutes: 90,
    paidLeaveMinutes: 480,
  });
  expect(overlapLeave.workedMinutes).toBe(480);
  expect(overlapLeave.status).toBe('pending_review');
  expect(overlapLeave.flags.length).toBeGreaterThanOrEqual(2);
});

test('P09: overnight shift crossing midnight into a holiday retains one shift ID and splits dated segments accurately', () => {
  const res = evaluateCombinedEmployeeDay([
    {
      segmentId: 'ov-1',
      shiftId: 'SHIFT-NIGHT-01',
      workDate: '2026-12-24',
      projectCode: 'P-A',
      workCode: 'CON-01',
      startMinuteOfDay: 1200, // 20:00 on 24 Dec
      endMinuteOfDay: 1680, // 04:00 on 25 Dec (8h total)
      unpaidBreakMinutes: 0,
      dayType: 'special_non_working',
      nextDayType: 'regular_holiday',
    },
  ]);

  expect(res.datedSegments).toHaveLength(2);
  expect(res.datedSegments[0]).toMatchObject({
    shiftId: 'SHIFT-NIGHT-01',
    dateSide: 'same_day',
    dayType: 'special_non_working',
    minutes: 240,
  });
  expect(res.datedSegments[1]).toMatchObject({
    shiftId: 'SHIFT-NIGHT-01',
    dateSide: 'next_day',
    dayType: 'regular_holiday',
    minutes: 240,
  });
});

test('P10 & P23: mid-period rate change preserves each date rate; missing rate routes to manual fallback', () => {
  const rates: PayWorkerRateRow[] = [
    {
      id: 'r1',
      worker_id: 'w1',
      pay_basis: 'daily',
      daily_rate_cents: 80000,
      hourly_divisor: 8,
      ot_ordinary_multiplier: 1.25,
      effective_from: '2026-12-01',
      effective_to: '2026-12-16',
      wage_order_ref: 'WO-1',
      rule_version_code: 'R1',
      status: 'approved',
      notes: '',
    },
    {
      id: 'r2',
      worker_id: 'w1',
      pay_basis: 'daily',
      daily_rate_cents: 85000,
      hourly_divisor: 8,
      ot_ordinary_multiplier: 1.25,
      effective_from: '2026-12-17',
      effective_to: null,
      wage_order_ref: 'WO-2',
      rule_version_code: 'R2',
      status: 'approved',
      notes: '',
    },
  ];

  // P10
  const beforeChange = resolveApplicableRateForDate(rates, '2026-12-16');
  const afterChange = resolveApplicableRateForDate(rates, '2026-12-17');
  expect(beforeChange.ok && beforeChange.rate.daily_rate_cents).toBe(80000);
  expect(afterChange.ok && afterChange.rate.daily_rate_cents).toBe(85000);

  // P23: date before any approved rule -> manual fallback
  const missing = resolveApplicableRateForDate(rates, '2026-11-15');
  expect(missing.ok).toBe(false);
  if (!missing.ok) {
    expect(missing.requiresManualFallback).toBe(true);
  }
});

test('P11: two cutoffs in one month reconcile cumulative monthly statutory caps without duplicate deductions', () => {
  const rec = reconcileMonthlyStatutoryContribution({
    cutoff1BaseCents: 1500000, // ₱15,000
    cutoff2BaseCents: 1500000, // ₱15,000 -> total ₱30,000
    monthlyCapCents: 2500000, // cap ₱25,000
    rateDecimal: 0.045, // target monthly = ₱1,125
    alreadyDeductedInMonthCents: 67500, // cutoff 1 deducted ₱675
  });

  expect(rec.cappedMonthlyBaseCents).toBe(2500000);
  expect(rec.targetMonthlyTotalCents).toBe(112500);
  expect(rec.cutoff2DeductionCents).toBe(45000); // exact remaining ₱450, zero over-deduction!
});

test('P12, P13 & P14: two-site statement reproduces exact ₱3,500 net & ₱2,920/₱1,780 site costs; blocks excess advance recovery; zero wage deduction on missing tool', () => {
  // P12 exact worked math from specification
  const stmt = computeMultiSiteEmployeeStatement({
    segments: [
      {
        workDate: '2026-12-14',
        projectCode: 'SITE-1',
        projectName: 'Site 1',
        workCode: 'FIN-01',
        regularMinutes: 960, // 16h
        overtimeMinutes: 0,
        dailyRateCents: 80000,
      },
      {
        workDate: '2026-12-16',
        projectCode: 'SITE-1',
        projectName: 'Site 1',
        workCode: 'FIN-01',
        regularMinutes: 480, // 8h
        overtimeMinutes: 120, // 2h OT
        dailyRateCents: 80000,
      },
      {
        workDate: '2026-12-17',
        projectCode: 'SITE-2',
        projectName: 'Site 2',
        workCode: 'FIN-02',
        regularMinutes: 960, // 16h
        overtimeMinutes: 0,
        dailyRateCents: 80000,
      },
    ],
    employeeDeductionsCents: 35000, // ₱350
    requestedAdvanceRecoveryCents: 40000, // ₱400
    eligibleAdvanceBalanceCents: 100000, // ₱1,000 balance
    employerCostCents: 45000, // ₱450
    flaggedMissingToolsCount: 1, // P14
  });

  expect(stmt.regularPayCents).toBe(400000);
  expect(stmt.overtimePayCents).toBe(25000);
  expect(stmt.grossCents).toBe(425000);
  expect(stmt.advanceRecoveryCents).toBe(40000);
  expect(stmt.advanceBalanceAfterCents).toBe(60000);
  expect(stmt.netPayCents).toBe(350000); // ₱3,500 take-home!
  expect(stmt.projectLaborCostCents).toBe(470000); // ₱4,700 total!
  expect(stmt.reconcilesToCentavo).toBe(true);

  const s1 = stmt.projectSplits.find((p) => p.projectCode === 'SITE-1');
  const s2 = stmt.projectSplits.find((p) => p.projectCode === 'SITE-2');
  expect(s1?.totalProjectLaborCents).toBe(292000); // ₱2,920
  expect(s2?.totalProjectLaborCents).toBe(178000); // ₱1,780

  // P14: missing inventory tool triggers custody review with ZERO automatic wage deduction!
  expect(stmt.toolCustodyReviewRequired).toBe(true);
  expect(stmt.toolWageDeductionCents).toBe(0);

  // P13: advance recovery above eligible balance is capped/blocked
  const overAdv = computeMultiSiteEmployeeStatement({
    segments: [
      {
        workDate: '2026-12-14',
        projectCode: 'SITE-1',
        projectName: 'Site 1',
        workCode: 'FIN-01',
        regularMinutes: 480,
        overtimeMinutes: 0,
        dailyRateCents: 80000,
      },
    ],
    employeeDeductionsCents: 0,
    requestedAdvanceRecoveryCents: 50000,
    eligibleAdvanceBalanceCents: 20000,
    employerCostCents: 0,
  });
  expect(overAdv.advanceRecoveryCents).toBe(20000);
  expect(overAdv.advanceExcessBlockedCents).toBe(30000);
});

test('P15 & P16: editing approved time invalidates stale approval; self-approval & viewing another worker payslip are denied', () => {
  // P15
  const revCheck = checkStaleApprovalInvalidation({
    snapshotRevisions: { 'seg-1': 1, 'seg-2': 2 },
    currentRevisions: { 'seg-1': 1, 'seg-2': 3 },
  });
  expect(revCheck.valid).toBe(false);
  expect(revCheck.staleSegmentIds).toEqual(['seg-2']);

  // P16 self-approval denied
  const selfApprove = validatePayrollAccessAndApproval({
    action: 'approve_run',
    actorUserId: 'admin-1',
    actorRole: 'admin',
    preparerUserId: 'admin-1',
  });
  expect(selfApprove.allowed).toBe(false);
  expect(selfApprove.auditEventType).toBe('self_approval_blocked');

  // Second admin allowed
  const secondAdmin = validatePayrollAccessAndApproval({
    action: 'approve_run',
    actorUserId: 'admin-2',
    actorRole: 'admin',
    preparerUserId: 'admin-1',
  });
  expect(secondAdmin.allowed).toBe(true);

  // Employee opening another worker's payslip denied
  const otherSlip = validatePayrollAccessAndApproval({
    action: 'view_payslip',
    actorUserId: 'worker-a',
    actorRole: 'viewer',
    statementOwnerUserId: 'worker-b',
  });
  expect(otherSlip.allowed).toBe(false);
  expect(otherSlip.auditEventType).toBe('unauthorized_payslip_access_denied');
});

test('P17, P18 & P19: unknown prior payment blocks retry; partial settlement leaves ₱3,000 retryable; duplicate settlement + 2 proofs yields 1 cash posting', () => {
  // P17
  const blockedUnknown = evaluatePaymentSubmissionGuard([{ status: 'unknown_pending' }]);
  expect(blockedUnknown.canSubmitNewAttempt).toBe(false);

  const allowFailedRetry = evaluatePaymentSubmissionGuard([{ status: 'failed' }]);
  expect(allowFailedRetry.canSubmitNewAttempt).toBe(true);

  // P18: ₱3,500 settled, ₱3,000 failed -> ₱6,500 approved, ₱3,500 settled, ₱3,000 outstanding
  const partial = reconcilePartialPaydaySettlement([
    { id: 'pmt-1', expectedCents: 350000, status: 'settled' },
    { id: 'pmt-2', expectedCents: 300000, status: 'failed' },
  ]);
  expect(partial.approvedTotalCents).toBe(650000);
  expect(partial.settledTotalCents).toBe(350000);
  expect(partial.outstandingTotalCents).toBe(300000);
  expect(partial.retryableIds).toEqual(['pmt-2']);

  // P19: re-import same settlement + add 2 proofs -> zero duplicate cash posting, both proofs linked
  const dedup = deduplicateSettlementAndProofs({
    existingSettlementKeys: ['settle-001'],
    existingProofRefs: ['2026-12-22_PAY-051_PMT-014_BANK_01.pdf'],
    incomingSettlementKey: 'settle-001',
    incomingProofRefs: ['2026-12-22_PAY-051_PMT-014_BANK_02.pdf'],
  });
  expect(dedup.shouldPostCashOutflow).toBe(false);
  expect(dedup.mergedProofRefs).toHaveLength(2);

  // Privacy-safe proof filename contains no employee name, bank number, or amount
  const fname = buildPaymentProofDownloadName({
    dateIso: '2026-12-22',
    runRef: 'PAY-051',
    paymentRef: 'PMT-014',
    channelTag: 'BANK',
    seqNo: 1,
  });
  expect(fname).toBe('2026-12-22_PAY-051_PMT-014_BANK_01.pdf');
});

test('P20, P21, P22 & P24: cash payroll transfer + wage leg; linked post-lock adjustment; batch debit sum; assignment revocation preserves history', () => {
  // P20: cash withdrawal + wage release
  const cashLegs = buildCashPayrollLedgerLegs({
    bankAccountId: 'acc-bank',
    siteCashAccountId: 'acc-cash',
    netPayCents: 350000,
    voucherNo: 'CV-001',
  });
  expect(cashLegs.transferLeg.txnType).toBe('transfer');
  expect(cashLegs.transferLeg.isExpense).toBe(false);
  expect(cashLegs.wageOutflowLeg.txnType).toBe('outflow');
  expect(cashLegs.totalWageExpenseCents).toBe(350000);

  // P21: adjust a paid shift -> keeps original, posts only delta (+₱250) in Rev 2
  const adj = computePostLockPayAdjustment({
    originalPaidNetCents: 350000,
    revisedNetCents: 375000,
    originalRevisionNo: 1,
  });
  expect(adj.originalStatementPreserved).toBe(true);
  expect(adj.nextRevisionNo).toBe(2);
  expect(adj.payableDifferenceCents).toBe(25000);

  // P22: single batch bank debit reconciling 2 component payments without doubling
  const batch = reconcileBankBatchDebit({
    batchDebitCents: 650000,
    componentPaymentsCents: [350000, 300000],
    postingMode: 'aggregate_batch',
  });
  expect(batch.balanced).toBe(true);
  expect(batch.cashPostingCount).toBe(1);
  expect(batch.totalCashPostedCents).toBe(650000);

  // P24: revoking site assignment removes site access while preserving history & employee view
  const revoked = evaluateSiteAssignmentRevocation({
    assignmentIsActive: false,
    historicalStatementsCount: 4,
  });
  expect(revoked.canPunchAtSite).toBe(false);
  expect(revoked.historicalStatementsPreservedCount).toBe(4);
  expect(revoked.canEmployeeViewOwnHistory).toBe(true);
});
