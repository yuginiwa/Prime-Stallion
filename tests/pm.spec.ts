import { test, expect } from '@playwright/test';
import {
  buildClientSafeWeeklyUpdate,
  buildDefaultResidentialTasks,
  canAccessPmProject,
  canMarkTaskVerifiedComplete,
  checkDuplicateChangeOrder,
  checkTurnoverReadiness,
  computeCommercialSummary,
  computeForecastDelayDays,
  computeMaterialBalance,
  computeMilestoneBillingStatus,
  computeProjectProgress,
  evaluateQuantityApproval,
  findOutdatedDrawingTasks,
  validateScheduleBaseline,
  type PmDrawingRow,
  type PmMembershipRow,
  type PmProjectRow,
  type PmPunchItemRow,
  type PmTaskRow,
} from '../src/domain/pm';

// ============================================================================
// ROUTE PROTECTION, HARDENED HEADERS & PUBLIC /projects PRESERVATION (P18)
// ============================================================================

test('P18: unauthenticated requests to /pm/* and /api/pm/* are blocked while public /projects showcase remains open', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';
  for (const route of [
    '/pm',
    '/pm/new',
    `/pm/${sampleUuid}`,
    `/pm/${sampleUuid}/schedule`,
    `/pm/${sampleUuid}/diary`,
    `/pm/${sampleUuid}/issues`,
    `/pm/${sampleUuid}/commercial`,
    `/pm/${sampleUuid}/files`,
    `/pm/${sampleUuid}/reports`,
    `/pm/${sampleUuid}/turnover`,
  ]) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  const fileRes = await request.get(`/api/pm/files/${sampleUuid}`, { maxRedirects: 0 });
  expect(fileRes.status()).toBe(401);

  // Public marketing portfolio /projects stays 100% accessible
  const publicProjects = await request.get('/projects');
  expect(publicProjects.status()).toBe(200);

  // Mobile 320px browser navigation to /pm redirects cleanly to /login without overflow
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/pm');
  await expect(page).toHaveURL(/\/login\?next=%2Fpm$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

// ============================================================================
// ACCEPTANCE TESTS P01–P17 (Prime Stallion Project Management Specification)
// ============================================================================

test('P01, P02 & P03: default residential template sums to 100% cleanly; baseline blocks 95% weights and circular dependencies', () => {
  const defaults = buildDefaultResidentialTasks();
  const defaultCheck = validateScheduleBaseline(defaults);
  expect(defaultCheck.valid).toBe(true);
  expect(defaultCheck.totalWeightPct).toBe(100);
  expect(defaultCheck.cycleTaskCodes).toEqual([]);

  // P03a: Weights totaling 95% must be blocked
  const underWeighted = defaults.map((t) =>
    t.task_code === 'T-07' ? { ...t, weight_pct: 5 } : t,
  );
  const underCheck = validateScheduleBaseline(underWeighted);
  expect(underCheck.valid).toBe(false);
  expect(underCheck.totalWeightPct).toBe(95);
  expect(underCheck.errors.some((e) => e.includes('95.00%'))).toBe(true);

  // P03b: Circular dependency T-01 -> T-02 -> T-01 must be detected and blocked
  const cyclic = defaults.map((t) =>
    t.task_code === 'T-01' ? { ...t, predecessor_task_code: 'T-02' } : t,
  );
  const cyclicCheck = validateScheduleBaseline(cyclic);
  expect(cyclicCheck.valid).toBe(false);
  expect(cyclicCheck.cycleTaskCodes).toEqual(expect.arrayContaining(['T-01', 'T-02']));
  expect(cyclicCheck.errors.some((e) => /Circular dependency/i.test(e))).toBe(true);
});

test('P04 & P05: Silang sample weighted progress (50% planned, 42% verified, −8 pp) and forecast finish delay (+5 calendar days)', () => {
  // Exact Silang Residence breakdown from Mockup 02
  const silangTasks: Array<
    Pick<PmTaskRow, 'approved_qty' | 'verified_qty' | 'weight_pct' | 'planned_pct_cutoff'>
  > = [
    { weight_pct: 5, planned_pct_cutoff: 100, approved_qty: 1, verified_qty: 1 }, // Mobilization 100%
    { weight_pct: 15, planned_pct_cutoff: 100, approved_qty: 1, verified_qty: 1 }, // Foundations 100%
    { weight_pct: 25, planned_pct_cutoff: 100, approved_qty: 100, verified_qty: 80 }, // Structural 80%
    { weight_pct: 10, planned_pct_cutoff: 50, approved_qty: 200, verified_qty: 40 }, // Masonry 20%
    { weight_pct: 15, planned_pct_cutoff: 0, approved_qty: 1, verified_qty: 0 }, // Roofing & services 0%
    { weight_pct: 20, planned_pct_cutoff: 0, approved_qty: 1, verified_qty: 0 }, // Finishes 0%
    { weight_pct: 10, planned_pct_cutoff: 0, approved_qty: 1, verified_qty: 0 }, // Turnover 0%
  ];

  const progress = computeProjectProgress(silangTasks);
  expect(progress.totalWeightPct).toBe(100);
  expect(progress.plannedPct).toBe(50);
  expect(progress.verifiedPct).toBe(42);
  expect(progress.variancePp).toBe(-8);

  // P05: Agreed completion 30 Jan 2027 vs Forecast finish 04 Feb 2027 = +5 calendar days
  expect(computeForecastDelayDays('2027-01-30', '2027-02-04')).toBe(5);
  expect(computeForecastDelayDays('2027-01-30', '2027-01-30')).toBe(0);
  expect(computeForecastDelayDays('2027-01-30', '2027-01-27')).toBe(-3);
});

test('P06, P07, P08 & P09: Daily quantity verification (full, partial, return) and concurrent over-scope guard', () => {
  // P06: Silang ground-floor masonry (200 sqm scope, 30 sqm verified -> 41.5% overall)
  // Foreman reports 10 sqm; engineer approves 10 sqm -> 40 sqm verified (20% task, 42% overall)
  const fullApprove = evaluateQuantityApproval({
    approvedScopeQtyH: 200_00,
    currentVerifiedQtyH: 30_00,
    reportedQtyH: 10_00,
    acceptQtyH: 10_00,
  });
  expect(fullApprove.ok).toBe(true);
  expect(fullApprove.newVerifiedQtyH).toBe(40_00);
  expect(fullApprove.unresolvedQtyH).toBe(0);
  expect(fullApprove.taskCompletionPct).toBe(20);
  expect(fullApprove.lineStatus).toBe('approved');

  const beforeTasks = [
    { weight_pct: 5, planned_pct_cutoff: 100, approved_qty: 1, verified_qty: 1 },
    { weight_pct: 15, planned_pct_cutoff: 100, approved_qty: 1, verified_qty: 1 },
    { weight_pct: 25, planned_pct_cutoff: 100, approved_qty: 100, verified_qty: 80 },
    { weight_pct: 10, planned_pct_cutoff: 50, approved_qty: 200, verified_qty: 30 },
    { weight_pct: 45, planned_pct_cutoff: 0, approved_qty: 1, verified_qty: 0 },
  ];
  expect(computeProjectProgress(beforeTasks).verifiedPct).toBe(41.5);
  const afterTasks = beforeTasks.map((t, i) =>
    i === 3 ? { ...t, verified_qty: fullApprove.newVerifiedQtyH / 100 } : t,
  );
  expect(computeProjectProgress(afterTasks).verifiedPct).toBe(42);

  // P07: Partial acceptance (6 of 10 sqm accepted -> 36 sqm verified, 4 sqm unresolved)
  const partialApprove = evaluateQuantityApproval({
    approvedScopeQtyH: 200_00,
    currentVerifiedQtyH: 30_00,
    reportedQtyH: 10_00,
    acceptQtyH: 6_00,
  });
  expect(partialApprove.ok).toBe(true);
  expect(partialApprove.newVerifiedQtyH).toBe(36_00);
  expect(partialApprove.unresolvedQtyH).toBe(4_00);
  expect(partialApprove.lineStatus).toBe('partially_approved');

  // Return with comments (0 accepted -> 0 additional progress)
  const returned = evaluateQuantityApproval({
    approvedScopeQtyH: 200_00,
    currentVerifiedQtyH: 30_00,
    reportedQtyH: 10_00,
    acceptQtyH: 0,
  });
  expect(returned.ok).toBe(true);
  expect(returned.newVerifiedQtyH).toBe(30_00);
  expect(returned.lineStatus).toBe('returned');

  // P09: Concurrent / over-scope approval blocked cleanly with conflict flag
  const conflict = evaluateQuantityApproval({
    approvedScopeQtyH: 200_00,
    currentVerifiedQtyH: 195_00,
    reportedQtyH: 10_00,
    acceptQtyH: 10_00,
  });
  expect(conflict.ok).toBe(false);
  expect(conflict.conflict).toBe(true);
  expect(conflict.newVerifiedQtyH).toBe(195_00);

  // Cannot accept more than reported
  const overReported = evaluateQuantityApproval({
    approvedScopeQtyH: 200_00,
    currentVerifiedQtyH: 30_00,
    reportedQtyH: 10_00,
    acceptQtyH: 12_00,
  });
  expect(overReported.ok).toBe(false);
});

test('P10, P11, P12, P13 & P14: materials balance, Silang EAC commercial forecast, duplicate CO guard, and milestone reconciliation', () => {
  // P10: 100 ordered, 70 delivered, 5 rejected -> 65 accepted, 35 remaining
  const mat = computeMaterialBalance({ orderedQty: 100, deliveredQty: 70, rejectedQty: 5 });
  expect(mat.acceptedQty).toBe(65);
  expect(mat.remainingQty).toBe(35);

  // P11: Silang Residence Commercial Cost Review (Mockup 04 exact math)
  const comm = computeCommercialSummary({
    signedContractCents: 4_620_000_00,
    approvedBudgetCents: 3_700_000_00,
    paidCents: 1_850_000_00,
    openCommitmentsCents: 420_000_00,
    remainingUncommittedCents: 1_530_000_00,
  });
  expect(comm.uncommittedBudgetCents).toBe(1_430_000_00); // ₱1.43M
  expect(comm.forecastFinalCostCents).toBe(3_800_000_00); // ₱3.8M
  expect(comm.forecastVarianceCents).toBe(100_000_00); // ₱100k overrun
  expect(comm.committedBudgetPct).toBe(61.4); // 61.4% of budget
  expect(comm.paidBudgetPct).toBe(50); // 50.0% paid

  // P12: Duplicate scope key flagged regardless of capitalization/spacing
  expect(checkDuplicateChangeOrder(['gazebo-01', 'tile-upgrade'], ' GAZEBO-01 ').duplicate).toBe(true);
  expect(checkDuplicateChangeOrder(['gazebo-01'], 'perimeter-lighting').duplicate).toBe(false);

  // P13 & P14: Milestone reconciliation (₱200k gross, ₱10k retention held, ₱50k cleared -> ₱140k still due, ₱200k total)
  const ms = computeMilestoneBillingStatus({
    grossCents: 200_000_00,
    retentionCents: 10_000_00,
    clearedPaidCents: 50_000_00,
  });
  expect(ms.collectibleBeforePaymentCents).toBe(190_000_00);
  expect(ms.stillDueCents).toBe(140_000_00);
  expect(ms.reconciledTotalCents).toBe(200_000_00);
});

test('P15, P16 & P17: superseded drawing & inspection guards, site boundary + client-safe update, and handover punch blocker', () => {
  // P15a: Outdated drawing reference flagged on open task only
  const drawings: Array<Pick<PmDrawingRow, 'sheet_no' | 'revision_no' | 'release_status'>> = [
    { sheet_no: 'A-04', revision_no: 'Rev 01', release_status: 'superseded' },
    { sheet_no: 'A-04', revision_no: 'Rev 02', release_status: 'current' },
  ];
  const tasks: Array<
    Pick<PmTaskRow, 'task_code' | 'title' | 'status' | 'drawing_ref' | 'drawing_rev'>
  > = [
    { task_code: 'T-04', title: 'Ground masonry', status: 'in_progress', drawing_ref: 'A-04', drawing_rev: 'Rev 01' },
    { task_code: 'T-03', title: 'Structural work', status: 'verified_complete', drawing_ref: 'A-04', drawing_rev: 'Rev 01' },
  ];
  const outdated = findOutdatedDrawingTasks(tasks, drawings);
  expect(outdated).toHaveLength(1);
  expect(outdated[0]).toMatchObject({ taskCode: 'T-04', sheetNo: 'A-04', taskRev: 'Rev 01', currentRev: 'Rev 02' });

  // P15b: Failed/pending inspection blocks verified_complete even at 100% quantity
  expect(
    canMarkTaskVerifiedComplete({
      approved_qty: 1,
      verified_qty: 1,
      requires_inspection: true,
      inspection_passed: false,
    }).allowed,
  ).toBe(false);
  expect(
    canMarkTaskVerifiedComplete({
      approved_qty: 1,
      verified_qty: 1,
      requires_inspection: true,
      inspection_passed: true,
    }).allowed,
  ).toBe(true);

  // P16a: Site membership isolation on restricted site
  const restrictedProj: Pick<
    PmProjectRow,
    'id' | 'created_by' | 'project_manager_id' | 'site_engineer_id' | 'is_restricted'
  > = {
    id: 'pm-silang',
    created_by: 'pm-owner',
    project_manager_id: 'pm-owner',
    site_engineer_id: 'eng-1',
    is_restricted: true,
  };
  const memberships: Array<Pick<PmMembershipRow, 'pm_project_id' | 'user_id' | 'site_role'>> = [
    { pm_project_id: 'pm-silang', user_id: 'foreman-1', site_role: 'foreman' },
  ];
  expect(canAccessPmProject('admin', 'admin-1', restrictedProj, memberships)).toBe(true);
  expect(canAccessPmProject('encoder', 'foreman-1', restrictedProj, memberships)).toBe(true);
  expect(canAccessPmProject('encoder', 'foreman-2', restrictedProj, memberships)).toBe(false);
  expect(canAccessPmProject('viewer', 'outsider-1', restrictedProj, memberships)).toBe(false);

  // P16b: Client-safe weekly update excludes all internal budgets, costs, margins, and overrun text
  const clientMsg = buildClientSafeWeeklyUpdate({
    cutoffDateIso: '2026-12-16',
    verifiedPct: 42,
    plannedPct: 50,
    highlights: ['80% of structural work', '40 of 200 m² of ground-floor masonry'],
    nextDecision: 'Roofing sheet delivery confirmation is scheduled for 19 Dec.',
    agreedFinishIso: '2027-01-30',
    forecastFinishIso: '2027-02-04',
    nextPlanDateIso: '2026-12-19',
  });
  expect(clientMsg).toContain('42%');
  expect(clientMsg).toContain('50%');
  expect(clientMsg).toContain('5 calendar days');
  expect(clientMsg).not.toMatch(/budget|overrun|margin|₱3\.7|₱3\.8|cost/i);

  // P17: Open blocking punch item prevents handover; closing blockers unlocks handover while keeping warranty open
  const openPunch: Array<Pick<PmPunchItemRow, 'blocks_handover' | 'status' | 'description'>> = [
    { blocks_handover: true, status: 'open', description: 'Fix master bath grout leak' },
    { blocks_handover: false, status: 'open', description: 'Optional landscaping touch-up' },
  ];
  const blockedCheck = checkTurnoverReadiness(openPunch);
  expect(blockedCheck.readyForHandover).toBe(false);
  expect(blockedCheck.openBlockers).toBe(1);

  const clearedPunch = openPunch.map((item) =>
    item.blocks_handover ? { ...item, status: 'verified_closed' as const } : item,
  );
  const readyCheck = checkTurnoverReadiness(clearedPunch);
  expect(readyCheck.readyForHandover).toBe(true);
  expect(readyCheck.openBlockers).toBe(0);
});
