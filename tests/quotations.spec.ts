import { test, expect } from '@playwright/test';
import {
  allocatePaymentMilestones,
  buildClientQuotationDoc,
  buildSilangResidenceDemoFixture,
  canAccessQuotation,
  canConfirmRevision,
  evaluateQuotation,
  generateQuotationMessage,
  type QuotationLineRow,
  type QuotationMilestoneRow,
  type QuotationRevisionRow,
  type QuotationRow,
} from '../src/domain/quotations';

// ============================================================================
// ROUTE PROTECTION & HARDENED HEADERS (Private /quotations & /api/quotations)
// ============================================================================

test('unauthenticated requests to /quotations/* and /api/quotations/* are blocked with hardened headers', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';
  for (const route of [
    '/quotations',
    '/quotations/new',
    `/quotations/${sampleUuid}`,
    `/quotations/${sampleUuid}/review`,
    '/quotations/settings',
  ]) {
    const res = await request.get(route, { maxRedirects: 0 });
    expect([302, 307, 308], route).toContain(res.status());
    expect(res.headers()['location'] ?? '', route).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  const pdfRes = await request.get(`/api/quotations/${sampleUuid}/revisions/R01/pdf`, {
    maxRedirects: 0,
  });
  expect(pdfRes.status()).toBe(401);

  await page.goto('/quotations');
  await expect(page).toHaveURL(/\/login\?next=%2Fquotations$/);
});

// ============================================================================
// ACCEPTANCE TESTS Q01–Q18 (Prime Stallion Quotation Generator Specification)
// ============================================================================

test('Q02 & Q03: Silang Residence base total (₱8,135,650), optional Gazebo toggle (₱8,297,650), and non-duplicated provisional subtotal', () => {
  const demo = buildSilangResidenceDemoFixture();

  // Base selection (Gazebo GZ-01 unselected)
  const baseEval = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
    measurementNotes: demo.measurementNotes,
  });

  expect(baseEval.baseSubtotalCents).toBe(8_135_650_00);
  expect(baseEval.selectedOptionsCents).toBe(0);
  expect(baseEval.selectedTotalCents).toBe(8_135_650_00);
  // Q03: Provisional portion is ₱446,650 (247,950 + 115,700 + 18,000 + 65,000) — NEVER added twice!
  expect(baseEval.provisionalIncludedCents).toBe(446_650_00);
  expect(baseEval.canApproveAndIssue).toBe(true);
  // Payment milestones for base selection: 20/30/30/20%
  expect(baseEval.milestoneResult.milestones.map((m) => m.allocatedGrossCents)).toEqual([
    1_627_130_00,
    2_440_695_00,
    2_440_695_00,
    1_627_130_00,
  ]);

  // Q02: Select optional Gazebo GZ-01 (+₱162,000) -> ₱8,297,650 & provisional ₱608,650
  const withGazeboLines = demo.lines.map((l) =>
    l.lineCode === 'GZ-01' ? { ...l, isSelected: true } : l,
  );
  const withGazeboEval = evaluateQuotation({
    lines: withGazeboLines,
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
    measurementNotes: demo.measurementNotes,
  });

  expect(withGazeboEval.selectedTotalCents).toBe(8_297_650_00);
  expect(withGazeboEval.selectedOptionsCents).toBe(162_000_00);
  expect(withGazeboEval.provisionalIncludedCents).toBe(608_650_00);
  expect(withGazeboEval.milestoneResult.milestones.map((m) => m.allocatedGrossCents)).toEqual([
    1_659_530_00,
    2_489_295_00,
    2_489_295_00,
    1_659_530_00,
  ]);

  // Q02: Deselect Gazebo -> returns cleanly to ₱8,135,650
  const deselectedEval = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
    measurementNotes: demo.measurementNotes,
  });
  expect(deselectedEval.selectedTotalCents).toBe(8_135_650_00);
  expect(deselectedEval.provisionalIncludedCents).toBe(446_650_00);
});

test('Q04 & Q05: overlap / double-deduction guard flags duplicates; upgrade replacing base charges only replacement', () => {
  const demo = buildSilangResidenceDemoFixture();

  // Q04a: Adding 37.50 m² exterior zones separately while parent HS-01 is already billed -> flagged & blocked!
  const overlapEval = evaluateQuotation({
    lines: [
      ...demo.lines,
      {
        id: 'dup-zone',
        lineCode: 'HS-02',
        parentLineCode: 'HS-01',
        scopeGroup: 'House',
        description: 'Patios & balcony re-added',
        participation: 'base',
        isSelected: true,
        priceBasis: 'measured',
        quantityHundredths: 3750,
        unit: 'sqm',
        rateCents: 33_000_00,
      },
    ],
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  expect(overlapEval.hasMeasurementOverlap).toBe(true);
  expect(overlapEval.canApproveAndIssue).toBe(false);

  // Q04b: Deducting gate openings again when measurementNotes already state openings were excluded -> flagged!
  const doubleDeductEval = evaluateQuotation({
    lines: demo.lines.map((l) =>
      l.lineCode === 'FN-01' ? { ...l, deductionHundredths: 460 } : l,
    ),
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
    measurementNotes: demo.measurementNotes,
  });
  expect(doubleDeductEval.hasMeasurementOverlap).toBe(true);
  expect(doubleDeductEval.canApproveAndIssue).toBe(false);

  // Q05: Upgrade replacing GT-02 (Vehicle gate ₱65k -> Automated gate ₱115k) charges ONLY replacement, not both!
  const upgradeEval = evaluateQuotation({
    lines: [
      ...demo.lines,
      {
        id: 'upg-gt',
        lineCode: 'UPG-01',
        replacesLineCode: 'GT-02',
        scopeGroup: 'Fence and gates · provisional',
        description: 'Automated vehicle gate upgrade',
        participation: 'optional',
        isSelected: true,
        priceBasis: 'fixed',
        quantityHundredths: 100,
        unit: 'set',
        rateCents: 115_000_00,
      },
    ],
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  // Expected: 8,135,650 - 65,000 + 115,000 = 8,185,650 (never 8,250,650!)
  expect(upgradeEval.selectedTotalCents).toBe(8_185_650_00);
});

test('Q06 & Q07: awaiting_price blocks formal issue; unapproved discount and unresolved tax block issue; included tax is never double-added', () => {
  const demo = buildSilangResidenceDemoFixture();

  // Q06: Unpriced required item marked awaiting_price
  const pendingEval = evaluateQuotation({
    lines: [
      ...demo.lines,
      {
        id: 'pend-1',
        lineCode: 'DR-01',
        scopeGroup: 'Drainage',
        description: 'Site drainage line',
        participation: 'base',
        isSelected: true,
        priceBasis: 'awaiting_price',
        quantityHundredths: 100,
        unit: 'lot',
        rateCents: null,
      },
    ],
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  expect(pendingEval.hasAwaitingPrice).toBe(true);
  expect(pendingEval.awaitingPriceCodes).toEqual(['DR-01']);
  expect(pendingEval.canApproveAndIssue).toBe(false);

  // Q07a: Unapproved discount blocks formal issue
  const unapprovedDisc = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'included',
    discountCents: 100_000_00,
    discountApproved: false,
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  expect(unapprovedDisc.requiresCommercialReview).toBe(true);
  expect(unapprovedDisc.canApproveAndIssue).toBe(false);

  // Q07b: Unresolved tax blocks issue; included tax adds ₱0 (never added twice!)
  const unresolvedTax = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'unresolved',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  expect(unresolvedTax.requiresCommercialReview).toBe(true);
  expect(unresolvedTax.canApproveAndIssue).toBe(false);

  const includedTax = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  });
  expect(includedTax.taxCents).toBe(0);
  expect(includedTax.selectedTotalCents).toBe(8_135_650_00);
});

test('Q08, Q09 & Q10: payment allocation blocks 99% / over-allocation, reconciles 33.33/33.33/33.34 centavo remainder, and separates retention', () => {
  // Q08a: 99% allocation blocked
  const under99 = allocatePaymentMilestones({
    selectedTotalCents: 100_000_00,
    mode: 'percentage',
    milestones: [
      { id: '1', name: 'M1', triggerEvent: '', evidence: '', shareBasisPoints: 5000 },
      { id: '2', name: 'M2', triggerEvent: '', evidence: '', shareBasisPoints: 4900 },
    ],
  });
  expect(under99.isReconciled).toBe(false);

  // Q08b: Fixed payments exceeding price blocked
  const overFixed = allocatePaymentMilestones({
    selectedTotalCents: 100_000_00,
    mode: 'fixed',
    milestones: [
      { id: '1', name: 'M1', triggerEvent: '', evidence: '', fixedAmountCents: 60_000_00 },
      { id: '2', name: 'M2', triggerEvent: '', evidence: '', fixedAmountCents: 50_000_00 },
    ],
  });
  expect(overFixed.isReconciled).toBe(false);
  expect(overFixed.unallocatedCents).toBe(-10_000_00);

  // Q09: Split ₱100.00 across 33.33%, 33.33%, 33.34% -> ₱33.33, ₱33.33, ₱33.34
  const split100 = allocatePaymentMilestones({
    selectedTotalCents: 10_000,
    mode: 'percentage',
    milestones: [
      { id: '1', name: 'M1', triggerEvent: '', evidence: '', shareBasisPoints: 3333 },
      { id: '2', name: 'M2', triggerEvent: '', evidence: '', shareBasisPoints: 3333 },
      { id: '3', name: 'M3', triggerEvent: '', evidence: '', shareBasisPoints: 3334 },
    ],
  });
  expect(split100.isReconciled).toBe(true);
  expect(split100.milestones.map((m) => m.allocatedGrossCents)).toEqual([3333, 3333, 3334]);
  expect(split100.totalAllocatedGrossCents).toBe(10_000);

  // Q10: Hold 5% (₱5,000) retention on a ₱100,000 milestone -> ₱95,000 due now, ₱5,000 held, eventual total ₱100,000
  const ret100k = allocatePaymentMilestones({
    selectedTotalCents: 100_000_00,
    mode: 'percentage',
    retentionPct: 5,
    milestones: [
      { id: '1', name: 'Full Milestone', triggerEvent: '', evidence: '', shareBasisPoints: 10000 },
    ],
  });
  expect(ret100k.milestones[0].allocatedGrossCents).toBe(100_000_00);
  expect(ret100k.milestones[0].retentionWithheldCents).toBe(5_000_00);
  expect(ret100k.milestones[0].netDueCents).toBe(95_000_00);
  expect(ret100k.totalNetDueCents + ret100k.totalRetentionWithheldCents).toBe(100_000_00);
});

test('Q11, Q13 & Q14: content hash changes on option edit; expired/superseded confirmation blocked; client doc strips internal notes & restricted access enforced', () => {
  const demo = buildSilangResidenceDemoFixture();
  const hashBase = evaluateQuotation({
    lines: demo.lines,
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  }).contentHash;
  const hashWithGazebo = evaluateQuotation({
    lines: demo.lines.map((l) => (l.lineCode === 'GZ-01' ? { ...l, isSelected: true } : l)),
    taxMode: 'included',
    paymentMode: 'percentage',
    milestones: demo.milestones,
  }).contentHash;
  // Q11: Content hash mutates when scope/option changes, invalidating stale approval!
  expect(hashBase).not.toBe(hashWithGazebo);

  // Q13: Confirmation blocked on expired or superseded revisions
  expect(canConfirmRevision({ status: 'superseded', valid_until: '2026-12-30' }, '2026-12-16').allowed).toBe(false);
  expect(canConfirmRevision({ status: 'issued', valid_until: '2026-12-10' }, '2026-12-16').allowed).toBe(false);
  expect(canConfirmRevision({ status: 'issued', valid_until: '2026-12-30' }, '2026-12-16').allowed).toBe(true);

  // Q14: Restricted access + client allowlist strips internal notes & client budget
  const qtn: QuotationRow = {
    id: 'q-1',
    quotation_no: 'PS-QTN-2026-0001',
    owner_id: 'sales-1',
    preparer_id: 'sales-1',
    lead_ref: '',
    source_estimate_id: null,
    source_revision_id: null,
    source_scenario_id: null,
    import_submission_key: null,
    client_name: 'Neri Family',
    client_contact: '',
    client_email: '',
    project_name: 'Silang Residence',
    project_type: 'residential_new',
    municipality: 'Silang',
    province: 'Cavite',
    is_restricted: true,
    current_draft_rev_no: 1,
    current_issued_rev_no: 1,
    latest_status: 'issued',
    next_action: '',
    next_action_due: null,
    contract_ref: null,
    linked_project_id: null,
    is_archived: false,
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };

  expect(canAccessQuotation('encoder', 'sales-1', qtn)).toBe(true);
  expect(canAccessQuotation('admin', 'admin-1', qtn)).toBe(true);
  expect(canAccessQuotation('encoder', 'sales-2', qtn)).toBe(false);
  expect(canAccessQuotation('viewer', 'viewer-1', qtn)).toBe(false);

  const rev: QuotationRevisionRow = {
    id: 'r-1',
    quotation_id: 'q-1',
    revision_no: 1,
    parent_revision_id: null,
    version_lock: 1,
    status: 'issued',
    submission_key: null,
    source_snapshot: {},
    finish_label: 'Two-storey new build / Elegant finish',
    scope_headline: 'House, fence and gates',
    drawing_refs: 'C-05 and L-03',
    measurement_notes: demo.measurementNotes,
    exclusions_text: demo.exclusionsText,
    items_to_confirm: demo.itemsToConfirm,
    decisions_list: demo.decisionsList,
    duration_text: '',
    valid_until: '2026-12-31',
    tax_mode: 'included',
    tax_wording: 'Tax inclusive',
    payment_mode: 'percentage',
    retention_pct: 0,
    discount_cents: 0,
    discount_approved: false,
    discount_reason: '',
    adjustment_cents: 0,
    adjustment_reason: '',
    base_subtotal_cents: 8_135_650_00,
    selected_options_cents: 0,
    provisional_included_cents: 446_650_00,
    tax_cents: 0,
    selected_total_cents: 8_135_650_00,
    internal_notes: 'CONFIDENTIAL_SUPPLIER_COST_5_8M_DO_NOT_LEAK',
    client_budget_cents: 8_500_000_00,
    content_hash: hashBase,
    reviewer_id: 'admin-1',
    review_notes: 'INTERNAL_MARGIN_NOTE_24PCT',
    reviewed_at: '2026-12-16T00:00:00Z',
    approved_by: 'admin-1',
    approved_at: '2026-12-16T00:00:00Z',
    pdf_checksum: hashBase,
    client_decision: '',
    client_decision_at: null,
    client_decision_evidence: '',
    change_reason: '',
    created_by: 'sales-1',
    created_at: '2026-12-16T00:00:00Z',
    updated_at: '2026-12-16T00:00:00Z',
  };

  const lineRows: QuotationLineRow[] = demo.lines.map((l, idx) => ({
    id: l.id,
    revision_id: 'r-1',
    line_code: l.lineCode,
    parent_line_code: '',
    replaces_line_code: '',
    scope_group: l.scopeGroup,
    description: l.description,
    participation: l.participation,
    is_selected: l.isSelected,
    option_group: null,
    price_basis: l.priceBasis,
    quantity: l.quantityHundredths / 100,
    unit: l.unit,
    deduction_qty: 0,
    rate_cents: l.rateCents,
    line_total_cents:
      l.lineCode === 'HS-01'
        ? 7_689_000_00
        : l.lineCode === 'FN-01'
          ? 247_950_00
          : l.lineCode === 'FN-02'
            ? 115_700_00
            : l.lineCode === 'GT-01'
              ? 18_000_00
              : l.lineCode === 'GT-02'
                ? 65_000_00
                : 162_000_00,
    visibility: 'unit_price',
    measurement_ref: l.measurementRef ?? '',
    supplied_by: '',
    override_note: '',
    internal_note: 'SECRET_LINE_MARGIN_NOTE',
    sort_order: idx,
  }));

  const msRows: QuotationMilestoneRow[] = [
    {
      id: 'm1',
      revision_id: 'r-1',
      name: 'Mobilization conditions met',
      trigger_event: '',
      evidence: '',
      share_pct: 20,
      fixed_amount_cents: null,
      allocated_gross_cents: 1_627_130_00,
      retention_withheld_cents: 0,
      net_due_cents: 1_627_130_00,
      payment_window: '',
      sort_order: 0,
    },
  ];

  const clientDoc = buildClientQuotationDoc({
    quotation: qtn,
    revision: rev,
    lines: lineRows,
    milestones: msRows,
    todayIso: '2026-12-16',
  });

  const serialized = JSON.stringify(clientDoc);
  expect(serialized).not.toContain('CONFIDENTIAL_SUPPLIER_COST');
  expect(serialized).not.toContain('INTERNAL_MARGIN_NOTE');
  expect(serialized).not.toContain('SECRET_LINE_MARGIN');
  expect(serialized).not.toContain('850000000');

  // Delivery message has zero unresolved placeholders
  const msg = generateQuotationMessage(clientDoc);
  expect(msg.ok).toBe(true);
  expect(msg.message).toContain('PS-QTN-2026-0001 R01');
  expect(msg.message).toContain('₱8,135,650');
});
