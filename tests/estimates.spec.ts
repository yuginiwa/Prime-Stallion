import { test, expect } from '@playwright/test';
import {
  buildClientSafePayload,
  canAccessEstimate,
  compareResidentialFinishes,
  compareRevisions,
  computeBudgetMaxArea,
  computeLineTotalCents,
  evaluateScenario,
  generateMessengerReply,
  parseDecimalToHundredths,
  resolveApplicableRate,
  type EstimateRevisionRow,
  type EstimateRow,
  type EstimateScenarioLineRow,
  type EstimateScenarioRow,
  type RateVersionRow,
  type ScenarioLineInput,
} from '../src/domain/estimates';

// Isolated test-only approved sample rate fixtures (spec Section: Acceptance tests)
function makeTestRates(): RateVersionRow[] {
  const base = {
    project_type: 'residential_new' as const,
    space_type: 'enclosed' as const,
    unit: 'sqm' as const,
    province: 'Cavite',
    municipality: null as string | null,
    tax_inclusive: true,
    tax_policy_note: 'Test approved selling rate',
    spec_rows: [],
    effective_from: '2026-01-01',
    effective_to: null as string | null,
    version_no: 1,
    status: 'approved' as const,
    notes: '',
    approved_by: 'admin-1',
    approved_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
  };
  return [
    { ...base, id: 'r-bare', code: 'TEST-BARE', package_name: 'bare', display_name: 'Bare', rate_cents: 22_000_00 },
    { ...base, id: 'r-std', code: 'TEST-STD', package_name: 'standard', display_name: 'Standard', municipality: 'Silang', rate_cents: 28_000_00 },
    { ...base, id: 'r-eleg', code: 'TEST-ELEG', package_name: 'elegant', display_name: 'Elegant', rate_cents: 33_000_00 },
  ];
}

function makeLine(overrides: Partial<ScenarioLineInput> & { id: string }): ScenarioLineInput {
  return {
    lineKind: 'area',
    levelLabel: 'Ground Floor',
    spaceType: 'enclosed',
    description: 'Ground floor',
    quantityHundredths: 7000,
    unit: 'sqm',
    measurementSource: 'client_statement',
    coverageState: 'priced_extra',
    rateCents: 28_000_00,
    ...overrides,
  };
}

// ============================================================================
// PORTAL & ESTIMATES ROUTE PROTECTION (Unauthenticated + E15 Direct Access)
// ============================================================================

test('unauthenticated requests to /portal, /estimates/*, and /api/estimates/* are blocked with hardened headers', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';
  for (const route of [
    '/portal',
    '/estimates',
    '/estimates/new',
    `/estimates/${sampleUuid}`,
    `/estimates/${sampleUuid}/review`,
    '/estimates/settings/rates',
  ]) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  const pdfRes = await request.get(`/api/estimates/${sampleUuid}/revisions/R01/pdf`, {
    maxRedirects: 0,
  });
  expect(pdfRes.status()).toBe(401);

  const fileRes = await request.get(`/api/estimates/files/${sampleUuid}`, {
    maxRedirects: 0,
  });
  expect(fileRes.status()).toBe(401);

  await page.goto('/portal');
  await expect(page).toHaveURL(/\/login\?next=%2Fportal$/);
});

// ============================================================================
// ACCEPTANCE TESTS E01–E18 (Construction Cost Estimator Specification)
// ============================================================================

test('E01 & E02: lot-only asks for area/budget without auto-total; 100 m² lot + two 70 m² floors shows 140 m², 70 m² footprint, 30 m² outside', () => {
  // E01: Lot area only -> no automatic construction total
  const e01 = evaluateScenario({
    mode: 'lot_only',
    projectType: 'residential_new',
    lotAreaHundredths: 10000, // 100 m²
    lines: [],
  });
  expect(e01.needsAreaOrBudget).toBe(true);
  expect(e01.preliminaryTotalCents).toBe(0);
  expect(e01.canIssueFullScope).toBe(false);

  // E02: 100 m² lot + two 70 m² floors
  const e02 = evaluateScenario({
    mode: 'known_area',
    projectType: 'residential_new',
    lotAreaHundredths: 10000,
    lines: [
      makeLine({ id: 'gf', levelLabel: 'Ground Floor', quantityHundredths: 7000, rateCents: 28_000_00 }),
      makeLine({ id: '2f', levelLabel: 'Second Floor', quantityHundredths: 7000, rateCents: 28_000_00 }),
    ],
  });
  expect(e02.totalAreaHundredths).toBe(14000); // 140 m²
  expect(e02.footprintHundredths).toBe(7000); // 70 m²
  expect(e02.outsideFootprintHundredths).toBe(3000); // 30 m² outside footprint
  expect(e02.preliminaryTotalCents).toBe(3_920_000_00);
});

test('E03, E04, E05 & E11: finish comparison, budget shortfall, budget-first max area with extras, and 0.01 m² floor precision', () => {
  const rates = makeTestRates();

  // E03: Compare all finishes on 140 m² -> ₱3.08M Bare, ₱3.92M Standard, ₱4.62M Elegant
  const cmp = compareResidentialFinishes({
    rates,
    totalAreaHundredths: 14000,
    clientBudgetCents: 3_500_000_00,
    province: 'Cavite',
    municipality: 'Silang',
    pricingDate: '2026-12-16',
    allowSampleFallback: false,
  });
  const bare = cmp.find((c) => c.packageName === 'bare')!;
  const std = cmp.find((c) => c.packageName === 'standard')!;
  const eleg = cmp.find((c) => c.packageName === 'elegant')!;

  expect(bare.baseBuildingCents).toBe(3_080_000_00);
  expect(std.baseBuildingCents).toBe(3_920_000_00);
  expect(eleg.baseBuildingCents).toBe(4_620_000_00);

  // E04: ₱3.5M and Standard ₱28k/m² -> ₱420k shortfall on 140 m², max 125 m² before extras
  expect(std.budgetDiffCents).toBe(-420_000_00);
  expect(std.budgetFitAreaHundredths).toBe(12500);

  // E05: Add ₱140k fixed extras -> max 120 m², forward calculation returns exact ₱3.5M
  const e05 = computeBudgetMaxArea({
    budgetCents: 3_500_000_00,
    fixedExtrasCents: 140_000_00,
    rateCents: 28_000_00,
  });
  expect(e05.maxAreaHundredths).toBe(12000); // 120.00 m²
  expect(e05.forwardBuildingCents).toBe(3_360_000_00);
  expect(e05.forwardTotalCents).toBe(3_500_000_00);

  // E11: ₱3.5M at ₱33,000/m² without extras -> 106.06 m² costs ₱3,499,980; 106.07 m² exceeds budget!
  const e11 = computeBudgetMaxArea({
    budgetCents: 3_500_000_00,
    fixedExtrasCents: 0,
    rateCents: 33_000_00,
  });
  expect(e11.maxAreaHundredths).toBe(10606); // 106.06 m²
  expect(e11.forwardBuildingCents).toBe(3_499_980_00);
  expect(computeLineTotalCents(10607, 33_000_00)).toBe(3_500_310_00);
  expect(computeLineTotalCents(10607, 33_000_00)).toBeGreaterThan(3_500_000_00);
});

test('E06, E07, E08 & Fence worked example: terrace split, declared mismatch, apartment overlap, and fence gate deduction', () => {
  // E06: 80 m² including a 10 m² terrace stays 80 m²; separate pricing splits 70 + 10
  const e06Included = evaluateScenario({
    mode: 'known_area',
    projectType: 'residential_new',
    lines: [
      makeLine({ id: 'main', quantityHundredths: 8000, rateCents: 28_000_00 }),
      makeLine({
        id: 'terrace-inc',
        spaceType: 'terrace',
        description: 'Terrace (included in 80 m²)',
        quantityHundredths: 1000,
        coverageState: 'included',
        rateCents: null,
      }),
    ],
  });
  expect(e06Included.totalAreaHundredths).toBe(8000);
  expect(e06Included.buildingSubtotalCents).toBe(2_240_000_00);

  const e06Split = evaluateScenario({
    mode: 'mixed_scope',
    projectType: 'residential_new',
    lines: [
      makeLine({ id: 'enc', quantityHundredths: 7000, rateCents: 28_000_00 }),
      makeLine({ id: 'ter', spaceType: 'terrace', description: 'Terrace', quantityHundredths: 1000, rateCents: 14_000_00 }),
    ],
  });
  expect(e06Split.totalAreaHundredths).toBe(8000);
  expect(e06Split.buildingSubtotalCents).toBe(2_100_000_00);

  // E07: Two floor rows totaling 120 m² against declared 140 m² -> flags 20 m² difference without adding declared figure
  const e07 = evaluateScenario({
    mode: 'known_area',
    projectType: 'residential_new',
    declaredTotalHundredths: 14000,
    lines: [
      makeLine({ id: 'f1', levelLabel: 'Ground Floor', quantityHundredths: 6500, rateCents: 28_000_00 }),
      makeLine({ id: 'f2', levelLabel: 'Second Floor', quantityHundredths: 5500, rateCents: 28_000_00 }),
    ],
  });
  expect(e07.totalAreaHundredths).toBe(12000); // NOT 26000!
  expect(e07.declaredAreaMismatchHundredths).toBe(-2000);
  expect(e07.canIssueFullScope).toBe(false);

  // E08: 8 × 24 m² apartment units + 38 m² common space = 230 m²; duplicate full-floor row is blocked!
  const e08Valid = evaluateScenario({
    mode: 'mixed_scope',
    projectType: 'apartment',
    lines: [
      makeLine({ id: 'units', levelLabel: 'Typical Units', quantityHundredths: 2400, unitCount: 8, rateCents: 28_000_00 }),
      makeLine({ id: 'common', levelLabel: 'Common Hallway', spaceType: 'common_area', quantityHundredths: 3800, rateCents: 28_000_00 }),
    ],
  });
  expect(e08Valid.totalAreaHundredths).toBe(23000); // 230 m²
  expect(e08Valid.hasDuplicateOverlap).toBe(false);

  const e08Dup = evaluateScenario({
    mode: 'mixed_scope',
    projectType: 'apartment',
    lines: [
      makeLine({ id: 'units', levelLabel: 'Typical Units', quantityHundredths: 2400, unitCount: 8, rateCents: 28_000_00 }),
      makeLine({ id: 'common', levelLabel: 'Common Hallway', spaceType: 'common_area', quantityHundredths: 3800, rateCents: 28_000_00 }),
      makeLine({ id: 'full', levelLabel: 'Full Floor Duplicate', coversFullFloor: true, quantityHundredths: 23000, rateCents: 28_000_00 }),
    ],
  });
  expect(e08Dup.hasDuplicateOverlap).toBe(true);
  expect(e08Dup.canIssueFullScope).toBe(false);

  // Fence worked example: 30 m run − 4 m gate opening = 26 m
  const fence = evaluateScenario({
    mode: 'known_area',
    projectType: 'fence_gates',
    lines: [
      makeLine({
        id: 'fence-run',
        lineKind: 'extra',
        spaceType: 'fence_run',
        description: 'Perimeter fence',
        quantityHundredths: 3000,
        deductionHundredths: 400,
        unit: 'lm',
        rateCents: 5_000_00,
      }),
    ],
  });
  expect(fence.lines[0].effectiveQtyHundredths).toBe(2600); // 26.00 m
  expect(fence.extrasSubtotalCents).toBe(130_000_00);
});

test('E09, E10, E12 & E13: invalid/conflicting territory rates, extras > budget, revision diff, and pending items partial estimate', () => {
  const rates = makeTestRates();

  // E09: No fallback to a different territory (Silang rate must NOT match Tagaytay!)
  const wrongMuni = resolveApplicableRate({
    rates,
    projectType: 'residential_new',
    packageName: 'standard',
    province: 'Cavite',
    municipality: 'Tagaytay',
    pricingDate: '2026-12-16',
    allowSampleFallback: false,
  });
  expect(wrongMuni.status).toBe('missing');

  // E09: Conflicting rules at same specificity -> conflict
  const conflictRates: RateVersionRow[] = [
    ...rates,
    { ...rates[1], id: 'r-std-dup', code: 'TEST-STD-2', rate_cents: 29_000_00 },
  ];
  const conflictRes = resolveApplicableRate({
    rates: conflictRates,
    projectType: 'residential_new',
    packageName: 'standard',
    province: 'Cavite',
    municipality: 'Silang',
    pricingDate: '2026-12-16',
    allowSampleFallback: false,
  });
  expect(conflictRes.status).toBe('conflict');

  // E09: Blank / zero / negative rate blocks issue
  const badRateEval = evaluateScenario({
    mode: 'known_area',
    projectType: 'residential_new',
    lines: [makeLine({ id: 'bad', quantityHundredths: 7000, rateCents: 0 })],
  });
  expect(badRateEval.needsRateReview).toBe(true);
  expect(badRateEval.canIssueFullScope).toBe(false);

  // E10: Fixed extras exceed budget -> 0 m² and shortfall, NEVER negative area
  const e10 = computeBudgetMaxArea({
    budgetCents: 200_000_00,
    fixedExtrasCents: 350_000_00,
    rateCents: 28_000_00,
  });
  expect(e10.maxAreaHundredths).toBe(0);
  expect(e10.extrasExceedBudget).toBe(true);
  expect(e10.remainingBudgetCents).toBe(-150_000_00);

  // E12: Change Standard rate from ₱27k to ₱28k on 140 m² -> R01 stays ₱3.78M, R02 is ₱3.92M (+₱140k)
  const r01Total = computeLineTotalCents(14000, 27_000_00);
  const r02Total = computeLineTotalCents(14000, 28_000_00);
  const diff = compareRevisions(
    { revisionNo: 1, totalCents: r01Total, areaHundredths: 14000 },
    { revisionNo: 2, totalCents: r02Total, areaHundredths: 14000 },
  );
  expect(diff.previousTotalCents).toBe(3_780_000_00);
  expect(diff.currentTotalCents).toBe(3_920_000_00);
  expect(diff.deltaTotalCents).toBe(140_000_00);

  // E13: Fence pricing pending -> incomplete estimate, full-scope disabled, partial release needs approval
  const e13 = evaluateScenario({
    mode: 'known_area',
    projectType: 'residential_new',
    lines: [
      makeLine({ id: 'gf', quantityHundredths: 14000, rateCents: 28_000_00 }),
      makeLine({
        id: 'fence-pending',
        lineKind: 'extra',
        description: 'Perimeter fence',
        coverageState: 'needs_pricing',
        quantityHundredths: 100,
        unit: 'lot',
        rateCents: null,
      }),
    ],
  });
  expect(e13.isComplete).toBe(false);
  expect(e13.canIssueFullScope).toBe(false);
  expect(e13.canIssuePartialWithApproval).toBe(true);
});

test('E14, E15, E16 & E17: client copy strips internal notes, restricted leads enforce owner/admin access, decimal parser stays exact', () => {
  const est: EstimateRow = {
    id: 'est-1',
    estimate_no: 'PS-EST-2026-0001',
    owner_id: 'sales-1',
    lead_ref: 'LEAD-1',
    client_name: 'Juan Dela Cruz',
    client_contact: '09171234567',
    client_email: '',
    project_name: 'Silang 2-Storey Home',
    project_type: 'residential_new',
    municipality: 'Silang',
    province: 'Cavite',
    is_sample_calc: false,
    is_restricted: true,
    lot_area_sqm: 100,
    bedrooms: 3,
    bathrooms: 2,
    target_start: '',
    site_notes: 'INTERNAL SITE MARGIN NOTE',
    next_action: '',
    next_action_due: null,
    current_revision_no: 1,
    latest_status: 'approved',
    quotation_handoff_ref: null,
    quotation_handoff_at: null,
    is_archived: false,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };

  const rev: EstimateRevisionRow = {
    id: 'rev-1',
    estimate_id: 'est-1',
    revision_no: 1,
    parent_revision_id: null,
    version_lock: 1,
    status: 'approved',
    submission_key: 'sub-key-e17',
    client_budget_cents: 3_500_000_00,
    budget_includes_extras: false,
    area_source: 'client_statement',
    declared_total_sqm: null,
    assumptions: 'Subject to final drawings.',
    internal_notes: 'SECRET_MARGIN_22_PERCENT_DO_NOT_SHARE',
    tax_wording: 'Preliminary selling estimate only.',
    selected_scenario_id: 'scen-1',
    reviewer_id: 'admin-1',
    review_notes: 'INTERNAL_REVIEW_COMMENT_HIDDEN',
    reviewed_at: '2026-12-16T00:00:00Z',
    approved_by: 'admin-1',
    approved_at: '2026-12-16T00:00:00Z',
    valid_until: '2026-12-30',
    change_reason: '',
    is_partial_release: false,
    partial_release_approved_by: null,
    created_by: 'sales-1',
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };

  const scen: EstimateScenarioRow = {
    id: 'scen-1',
    revision_id: 'rev-1',
    label: 'Standard 140 m²',
    mode: 'known_area',
    package_name: 'standard',
    pricing_date: '2026-12-16',
    total_area_sqm: 140,
    footprint_sqm: 70,
    building_subtotal_cents: 3_920_000_00,
    extras_subtotal_cents: 0,
    allowances_subtotal_cents: 0,
    adjustments_cents: 0,
    discounts_cents: 0,
    tax_cents: 0,
    preliminary_total_cents: 3_920_000_00,
    budget_diff_cents: -420_000_00,
    is_complete: true,
    uses_sample_rates: false,
    needs_rate_review: false,
    warnings: [],
    sort_order: 0,
    created_at: '2026-12-16T00:00:00Z',
  };

  const lines: EstimateScenarioLineRow[] = [
    {
      id: 'l-1',
      scenario_id: 'scen-1',
      line_kind: 'area',
      level_label: 'Ground Floor',
      space_type: 'enclosed',
      description: 'Ground floor',
      quantity: 70,
      unit: 'sqm',
      length_m: null,
      width_m: null,
      unit_count: 1,
      deduction_qty: 0,
      measurement_source: 'client_statement',
      coverage_state: 'priced_extra',
      parent_line_ref: '',
      rate_version_id: null,
      rate_snapshot_cents: 28_000_00,
      rate_label_snapshot: 'Standard',
      line_total_cents: 1_960_000_00,
      supplied_by: '',
      note: '',
      sort_order: 0,
    },
  ];

  // E14: Client-safe copy strips internal notes & review comments completely
  const clientCopy = buildClientSafePayload({ estimate: est, revision: rev, scenario: scen, lines });
  const serialized = JSON.stringify(clientCopy);
  expect(serialized).not.toContain('SECRET_MARGIN');
  expect(serialized).not.toContain('INTERNAL_REVIEW_COMMENT');
  expect(serialized).not.toContain('INTERNAL SITE MARGIN');

  // E14: Messenger reply excludes budget when includeBudget = false
  const msgNoBudget = generateMessengerReply({
    floorDescriptions: ['70 sqm na ground floor', '70 sqm na second floor'],
    totalAreaHundredths: 14000,
    packageLabel: 'Standard',
    rateCents: 28_000_00,
    usesSampleRates: false,
    preliminaryTotalCents: 3_920_000_00,
    clientBudgetCents: 3_500_000_00,
    includeBudget: false,
  });
  expect(msgNoBudget).not.toContain('₱3.5M');
  expect(msgNoBudget).toContain('140 sqm');

  // E15: Restricted lead access check
  expect(canAccessEstimate('encoder', 'sales-1', est)).toBe(true); // owner allowed
  expect(canAccessEstimate('admin', 'admin-9', est)).toBe(true); // admin allowed
  expect(canAccessEstimate('encoder', 'sales-2', est)).toBe(false); // other salesperson denied!
  expect(canAccessEstimate('viewer', 'viewer-1', est)).toBe(false); // viewer denied!

  // Decimal exactness check
  expect(parseDecimalToHundredths('106.06')).toBe(10606);
  expect(parseDecimalToHundredths('0', false)).toBeNull();
  expect(parseDecimalToHundredths('-10', true)).toBeNull();
});
