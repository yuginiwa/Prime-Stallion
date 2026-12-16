import { z } from 'zod';
import { formatPhp, type UserRole } from './cashflow';
import { computeLineTotalCents, numberToHundredths } from './estimates';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type QuotationProjectType =
  | 'residential_new'
  | 'external_works'
  | 'apartment'
  | 'renovation'
  | 'commercial_fitout';

export type QuotationStatus =
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'issued'
  | 'revision_requested'
  | 'superseded'
  | 'withdrawn'
  | 'expired'
  | 'client_confirmed'
  | 'contract_signed'
  | 'declined'
  | 'on_hold';

export type QuotationRevisionStatus = Exclude<
  QuotationStatus,
  'revision_requested' | 'declined' | 'on_hold'
>;

export type LineParticipation =
  | 'base'
  | 'optional'
  | 'included_in_parent'
  | 'excluded'
  | 'owner_supplied';

export type LinePriceBasis = 'measured' | 'fixed' | 'provisional' | 'awaiting_price';
export type QuotationUnit = 'sqm' | 'lm' | 'set' | 'pcs' | 'lot';
export type LineVisibility = 'unit_price' | 'group_subtotal' | 'lump_sum';
export type QuotationTaxMode = 'included' | 'vat_12_added' | 'unresolved';
export type PaymentScheduleMode = 'percentage' | 'fixed';

export type QuotationTemplateMilestone = {
  name: string;
  trigger_event: string;
  evidence: string;
  share_pct: number;
};

export type QuotationTemplateRow = {
  id: string;
  code: string;
  name: string;
  project_type: QuotationProjectType;
  is_active: boolean;
  default_tax_mode: QuotationTaxMode;
  default_tax_wording: string;
  default_validity_days: number;
  default_duration_text: string;
  default_exclusions: string;
  default_items_to_confirm: string;
  default_decisions: string[];
  default_milestones: QuotationTemplateMilestone[];
  scope_sections: string[];
};

export type QuotationRow = {
  id: string;
  quotation_no: string;
  owner_id: string;
  preparer_id: string;
  lead_ref: string;
  source_estimate_id: string | null;
  source_revision_id: string | null;
  source_scenario_id: string | null;
  import_submission_key: string | null;
  client_name: string;
  client_contact: string;
  client_email: string;
  project_name: string;
  project_type: QuotationProjectType;
  municipality: string;
  province: string;
  is_restricted: boolean;
  current_draft_rev_no: number;
  current_issued_rev_no: number | null;
  latest_status: QuotationStatus;
  next_action: string;
  next_action_due: string | null;
  contract_ref: string | null;
  linked_project_id: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type QuotationRevisionRow = {
  id: string;
  quotation_id: string;
  revision_no: number;
  parent_revision_id: string | null;
  version_lock: number;
  status: QuotationRevisionStatus;
  submission_key: string | null;
  source_snapshot: Record<string, unknown>;
  finish_label: string;
  scope_headline: string;
  drawing_refs: string;
  measurement_notes: string;
  exclusions_text: string;
  items_to_confirm: string;
  decisions_list: string[];
  duration_text: string;
  valid_until: string | null;
  tax_mode: QuotationTaxMode;
  tax_wording: string;
  payment_mode: PaymentScheduleMode;
  retention_pct: number;
  discount_cents: number;
  discount_approved: boolean;
  discount_reason: string;
  adjustment_cents: number;
  adjustment_reason: string;
  base_subtotal_cents: number;
  selected_options_cents: number;
  provisional_included_cents: number;
  tax_cents: number;
  selected_total_cents: number;
  internal_notes: string;
  client_budget_cents: number | null;
  content_hash: string;
  reviewer_id: string | null;
  review_notes: string;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  pdf_checksum: string;
  client_decision: string;
  client_decision_at: string | null;
  client_decision_evidence: string;
  change_reason: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type QuotationLineRow = {
  id: string;
  revision_id: string;
  line_code: string;
  parent_line_code: string;
  replaces_line_code: string;
  scope_group: string;
  description: string;
  participation: LineParticipation;
  is_selected: boolean;
  option_group: string | null;
  price_basis: LinePriceBasis;
  quantity: number;
  unit: QuotationUnit;
  deduction_qty: number;
  rate_cents: number | null;
  line_total_cents: number;
  visibility: LineVisibility;
  measurement_ref: string;
  supplied_by: string;
  override_note: string;
  internal_note: string;
  sort_order: number;
};

export type QuotationMilestoneRow = {
  id: string;
  revision_id: string;
  name: string;
  trigger_event: string;
  evidence: string;
  share_pct: number | null;
  fixed_amount_cents: number | null;
  allocated_gross_cents: number;
  retention_withheld_cents: number;
  net_due_cents: number;
  payment_window: string;
  sort_order: number;
};

export type QuotationEventRow = {
  id: number;
  quotation_id: string;
  revision_id: string | null;
  action: string;
  actor_id: string | null;
  channel: string;
  recipient: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type QuotationFileRow = {
  id: string;
  quotation_id: string;
  revision_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  client_visible: boolean;
  uploaded_by: string;
  created_at: string;
};

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  issued: 'Issued',
  revision_requested: 'Revision requested',
  superseded: 'Superseded',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
  client_confirmed: 'Client confirmed',
  contract_signed: 'Contract signed',
  declined: 'Declined',
  on_hold: 'On hold',
};

export const QUOTATION_PROJECT_TYPES: Record<QuotationProjectType, string> = {
  residential_new: 'Residential New Build',
  external_works: 'External Works (Fence, Gates & Gazebo)',
  apartment: 'Apartment / Multi-Unit',
  renovation: 'Renovation / Extension',
  commercial_fitout: 'Commercial Fit-Out',
};

export const PARTICIPATION_LABELS: Record<LineParticipation, string> = {
  base: 'Base scope',
  optional: 'Optional addition',
  included_in_parent: 'Included in parent line',
  excluded: 'Excluded',
  owner_supplied: 'Owner supplied',
};

export const PRICE_BASIS_LABELS: Record<LinePriceBasis, string> = {
  measured: 'Measured quantity',
  fixed: 'Fixed lump sum',
  provisional: 'Provisional allowance',
  awaiting_price: 'Awaiting price (pending)',
};

export const TAX_MODE_LABELS: Record<QuotationTaxMode, string> = {
  included: 'Tax inclusive (included in rates)',
  vat_12_added: 'Add 12% VAT separately',
  unresolved: 'Unresolved (internal preview only)',
};

export const DEFAULT_TEMPLATES: QuotationTemplateRow[] = [
  {
    id: 'tpl-res-new',
    code: 'TPL-RES-NEW',
    name: 'Residential New Build (House + Provisional External Works)',
    project_type: 'residential_new',
    is_active: true,
    default_tax_mode: 'included',
    default_tax_wording:
      'Quoted price is on an inclusive commercial basis per approved finance policy; confirm final tax treatment prior to contract signing.',
    default_validity_days: 15,
    default_duration_text:
      'Project duration starts after permits, site clearance, and mobilization conditions are met.',
    default_exclusions:
      'Parking and site paving, landscaping, site drainage, solar equipment, appliances, furniture, professional fees, permits and utility connections are outside the selected price.',
    default_items_to_confirm:
      'Confirm boundary measurements, access, finish specifications, supplier pricing and tax treatment. Confirm fence, gate allowances, and any optional additions before formal issue.',
    default_decisions: [
      'Confirm whether optional additions should be included. An updated proposal will show the revised amount and payment schedule.',
      'Review the project drawings, finish schedule and allowances. Identify any additional work the owner wants priced.',
      'Agree on the project duration, start conditions, milestone checks, payment windows, validity and authorized representatives before formal issue.',
    ],
    default_milestones: [
      {
        name: 'Mobilization conditions met',
        trigger_event: 'Contract signed, permits cleared & site handover',
        evidence: 'Signed mobilization notice',
        share_pct: 20,
      },
      {
        name: 'Structural milestone verified',
        trigger_event: 'RC structural frame & roof framing complete',
        evidence: 'Engineering structural sign-off',
        share_pct: 30,
      },
      {
        name: 'Enclosure milestone verified',
        trigger_event: 'Roofing, exterior walls, plastering & openings installed',
        evidence: 'Site inspection report',
        share_pct: 30,
      },
      {
        name: 'Completion milestone verified',
        trigger_event: 'Final finishes, testing, punch-list clearance & turnover',
        evidence: 'Certificate of completion',
        share_pct: 20,
      },
    ],
    scope_sections: [
      'Site preparation',
      'Structural works',
      'Walls & masonry',
      'Roofing',
      'Waterproofing',
      'Openings (doors & windows)',
      'Ceilings',
      'Floors',
      'Paint',
      'Kitchen',
      'Bathrooms',
      'Plumbing',
      'Electrical',
      'Testing & turnover',
    ],
  },
  {
    id: 'tpl-ext-works',
    code: 'TPL-EXT-WORKS',
    name: 'External Works (Fence, Gates & Gazebo)',
    project_type: 'external_works',
    is_active: true,
    default_tax_mode: 'included',
    default_tax_wording: 'Quoted price is on an inclusive commercial basis.',
    default_validity_days: 15,
    default_duration_text: 'Starts upon lot boundary verification and HOA clearance.',
    default_exclusions: 'Relocation survey, neighbor consent fees, and motor automation kits unless listed.',
    default_items_to_confirm: 'Verify exact fence length, gate widths, and soil condition.',
    default_decisions: [
      'Confirm lot boundary monuments and exact fence alignment.',
      'Confirm gate design, steel gauge, and finish coating.',
      'Agree on mobilization schedule and site access clearances.',
    ],
    default_milestones: [
      { name: 'Mobilization & delivery', trigger_event: 'Boundary layout & materials on site', evidence: 'Delivery receipt', share_pct: 40 },
      { name: 'Masonry & fabrication', trigger_event: 'Walls plastered & gates fabricated', evidence: 'Inspection photos', share_pct: 40 },
      { name: 'Installation & turnover', trigger_event: 'Gates hung, painted & cleared', evidence: 'Signed turnover', share_pct: 20 },
    ],
    scope_sections: ['Boundary layout', 'Excavation', 'CHB masonry', 'Plastering', 'Gate fabrication', 'Painting'],
  },
];

// ============================================================================
// CALCULATION & VALIDATION ENGINE (Q02–Q10)
// ============================================================================

export type QuotationLineInput = {
  id: string;
  lineCode: string;
  parentLineCode?: string;
  replacesLineCode?: string;
  scopeGroup: string;
  description: string;
  participation: LineParticipation;
  isSelected: boolean;
  optionGroup?: string | null;
  priceBasis: LinePriceBasis;
  quantityHundredths: number;
  unit: QuotationUnit;
  deductionHundredths?: number;
  rateCents: number | null;
  visibility?: LineVisibility;
  measurementRef?: string;
  suppliedBy?: string;
  overrideNote?: string;
  internalNote?: string;
};

export type EvaluatedQuotationLine = QuotationLineInput & {
  effectiveQtyHundredths: number;
  lineTotalCents: number;
  isReplacedBy: string | null;
  contributesToTotal: boolean;
  contributesToProvisional: boolean;
  rowIssues: string[];
};

export type MilestoneInput = {
  id: string;
  name: string;
  triggerEvent: string;
  evidence: string;
  /** Exact hundredths of a percent (e.g., 3333 = 33.33%, 2000 = 20.00%) */
  shareBasisPoints?: number | null;
  fixedAmountCents?: number | null;
  paymentWindow?: string;
};

export type EvaluatedMilestone = MilestoneInput & {
  allocatedGrossCents: number;
  retentionWithheldCents: number;
  netDueCents: number;
};

export type MilestoneAllocationResult = {
  milestones: EvaluatedMilestone[];
  totalAllocatedGrossCents: number;
  totalRetentionWithheldCents: number;
  totalNetDueCents: number;
  totalShareBasisPoints: number;
  unallocatedCents: number; // 0 when reconciled; >0 unallocated, <0 overallocated
  isReconciled: boolean;
  error?: string;
};

export type EvaluatedQuotation = {
  lines: EvaluatedQuotationLine[];
  baseSubtotalCents: number;
  selectedOptionsCents: number;
  unselectedOptions: Array<{ lineCode: string; description: string; amountCents: number; isProvisional: boolean; quantityHundredths: number; unit: QuotationUnit }>;
  provisionalIncludedCents: number; // Strictly "of which provisional" — NEVER added twice (Q03)!
  adjustmentCents: number;
  discountCents: number;
  taxCents: number;
  selectedTotalCents: number;
  milestoneResult: MilestoneAllocationResult;
  hasAwaitingPrice: boolean;
  awaitingPriceCodes: string[];
  hasMeasurementOverlap: boolean;
  requiresCommercialReview: boolean;
  canApproveAndIssue: boolean;
  blockingErrors: string[];
  warnings: string[];
  contentHash: string;
};

/** Exact milestone allocator with centavo remainder rule (Q08, Q09) and retention reconciliation (Q10). */
export function allocatePaymentMilestones(params: {
  selectedTotalCents: number;
  mode: PaymentScheduleMode;
  retentionPct?: number;
  milestones: MilestoneInput[];
}): MilestoneAllocationResult {
  const { selectedTotalCents, mode, retentionPct = 0, milestones } = params;
  const retentionBps = Math.max(0, Math.min(5000, Math.round(retentionPct * 100)));

  if (milestones.length === 0) {
    return {
      milestones: [],
      totalAllocatedGrossCents: 0,
      totalRetentionWithheldCents: 0,
      totalNetDueCents: 0,
      totalShareBasisPoints: 0,
      unallocatedCents: selectedTotalCents,
      isReconciled: selectedTotalCents === 0,
      error: selectedTotalCents > 0 ? 'Add at least one payment milestone totaling 100%.' : undefined,
    };
  }

  let runningGross = 0;
  let totalShareBps = 0;
  const evaluated: EvaluatedMilestone[] = [];

  if (mode === 'percentage') {
    for (const m of milestones) {
      totalShareBps += Math.max(0, Math.trunc(m.shareBasisPoints ?? 0));
    }

    const isExact100 = totalShareBps === 10_000;

    for (let i = 0; i < milestones.length; i++) {
      const m = milestones[i];
      const bps = Math.max(0, Math.trunc(m.shareBasisPoints ?? 0));
      let grossCents: number;

      if (isExact100 && i === milestones.length - 1) {
        // Assign exact centavo remainder to final installment (Q09)
        grossCents = Math.max(0, selectedTotalCents - runningGross);
      } else {
        grossCents = Number((BigInt(selectedTotalCents) * BigInt(bps) + 5000n) / 10000n);
      }
      runningGross += grossCents;

      const withheld =
        retentionBps > 0
          ? Number((BigInt(grossCents) * BigInt(retentionBps) + 5000n) / 10000n)
          : 0;
      const netDue = grossCents - withheld;

      evaluated.push({
        ...m,
        allocatedGrossCents: grossCents,
        retentionWithheldCents: withheld,
        netDueCents: netDue,
      });
    }

    const totalWithheld = evaluated.reduce((s, m) => s + m.retentionWithheldCents, 0);
    const totalNet = evaluated.reduce((s, m) => s + m.netDueCents, 0);
    const unallocated = selectedTotalCents - runningGross;

    return {
      milestones: evaluated,
      totalAllocatedGrossCents: runningGross,
      totalRetentionWithheldCents: totalWithheld,
      totalNetDueCents: totalNet,
      totalShareBasisPoints: totalShareBps,
      unallocatedCents: unallocated,
      isReconciled: isExact100 && unallocated === 0,
      error: !isExact100
        ? `Milestone shares total ${(totalShareBps / 100).toFixed(2)}% — percentage schedules must equal exactly 100.00%.`
        : undefined,
    };
  }

  // Fixed amount mode (Q08)
  for (const m of milestones) {
    const grossCents = Math.max(0, Math.trunc(m.fixedAmountCents ?? 0));
    runningGross += grossCents;
    const withheld =
      retentionBps > 0
        ? Number((BigInt(grossCents) * BigInt(retentionBps) + 5000n) / 10000n)
        : 0;
    evaluated.push({
      ...m,
      allocatedGrossCents: grossCents,
      retentionWithheldCents: withheld,
      netDueCents: grossCents - withheld,
    });
  }

  const totalWithheld = evaluated.reduce((s, m) => s + m.retentionWithheldCents, 0);
  const totalNet = evaluated.reduce((s, m) => s + m.netDueCents, 0);
  const unallocated = selectedTotalCents - runningGross;

  return {
    milestones: evaluated,
    totalAllocatedGrossCents: runningGross,
    totalRetentionWithheldCents: totalWithheld,
    totalNetDueCents: totalNet,
    totalShareBasisPoints: 0,
    unallocatedCents: unallocated,
    isReconciled: unallocated === 0,
    error:
      unallocated > 0
        ? `Fixed payment schedule is under-allocated by ${formatPhp(unallocated)}.`
        : unallocated < 0
          ? `Fixed payment schedule exceeds the quoted price by ${formatPhp(Math.abs(unallocated))}.`
          : undefined,
  };
}

/** Deterministic FNV-1a 64-bit hex digest for revision content approval binding (Q11). */
export function computeQuotationContentHash(payload: unknown): string {
  const json = JSON.stringify(payload);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < json.length; i++) {
    hash ^= BigInt(json.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function evaluateQuotation(params: {
  lines: QuotationLineInput[];
  taxMode: QuotationTaxMode;
  discountCents?: number;
  discountApproved?: boolean;
  adjustmentCents?: number;
  paymentMode: PaymentScheduleMode;
  retentionPct?: number;
  milestones: MilestoneInput[];
  measurementNotes?: string;
}): EvaluatedQuotation {
  const {
    lines,
    taxMode,
    discountCents = 0,
    discountApproved = false,
    adjustmentCents = 0,
    paymentMode,
    retentionPct = 0,
    milestones,
    measurementNotes = '',
  } = params;

  const warnings: string[] = [];
  const blockingErrors: string[] = [];
  const awaitingPriceCodes: string[] = [];

  // Map active upgrades that replace an existing base/included line (Q05)
  const replacedByMap = new Map<string, string>();
  for (const l of lines) {
    const active =
      l.participation === 'base' || (l.participation === 'optional' && l.isSelected);
    if (active && l.replacesLineCode?.trim()) {
      replacedByMap.set(l.replacesLineCode.trim().toUpperCase(), l.lineCode);
    }
  }

  // Track charged base codes to detect double-charged children/zones (Q04)
  const chargedBaseCodes = new Set(
    lines
      .filter((l) => l.participation === 'base')
      .map((l) => l.lineCode.trim().toUpperCase()),
  );

  // Check if measurement notes indicate gate openings are already excluded (Q04 double-deduction guard)
  const notesAlreadyExcludeOpenings =
    /already excludes?.*(gate|opening|wall)/i.test(measurementNotes);

  let baseSubtotalCents = 0;
  let selectedOptionsCents = 0;
  let provisionalIncludedCents = 0;
  let hasAwaitingPrice = false;
  let hasMeasurementOverlap = false;
  let requiresCommercialReview = false;

  const unselectedOptions: EvaluatedQuotation['unselectedOptions'] = [];

  const evaluatedLines: EvaluatedQuotationLine[] = lines.map((line) => {
    const rowIssues: string[] = [];
    const codeUpper = line.lineCode.trim().toUpperCase();
    const replacedBy = replacedByMap.get(codeUpper) ?? null;

    const deduction = Math.max(0, line.deductionHundredths ?? 0);
    const effectiveQtyHundredths = Math.max(0, line.quantityHundredths - deduction);

    // Q04: Flag charging a child line whose parent package is already billed as base!
    const parentUpper = (line.parentLineCode ?? '').trim().toUpperCase();
    if (
      parentUpper &&
      chargedBaseCodes.has(parentUpper) &&
      (line.participation === 'base' || (line.participation === 'optional' && line.isSelected))
    ) {
      hasMeasurementOverlap = true;
      rowIssues.push(
        `Possible overlap: ${line.lineCode} references parent ${parentUpper} which is already priced. Mark as "Included in parent line" or remove duplicate area.`,
      );
      blockingErrors.push(
        `Measurement overlap on ${line.lineCode} (${line.description}): parent ${parentUpper} is already billed.`,
      );
    }

    // Q04: Flag double deduction when measurement notes/ref state openings were ALREADY excluded!
    const refAlreadyNet = /already excludes?.*(gate|opening|wall)|net length/i.test(
      line.measurementRef ?? '',
    );
    if (deduction > 0 && (notesAlreadyExcludeOpenings || refAlreadyNet) && line.unit === 'lm') {
      hasMeasurementOverlap = true;
      rowIssues.push(
        `Double deduction warning: ${line.lineCode} applies a ${(deduction / 100).toFixed(2)} m deduction, but measurement notes already exclude openings.`,
      );
      blockingErrors.push(
        `Measurement review required on ${line.lineCode}: gate/wall openings appear deducted twice.`,
      );
    }

    let lineTotalCents = 0;
    let contributesToTotal = false;
    let contributesToProvisional = false;

    const isChargeableParticipation =
      line.participation === 'base' || line.participation === 'optional';
    const isActiveSelection =
      line.participation === 'base' || (line.participation === 'optional' && line.isSelected);

    if (replacedBy) {
      // Q05: Original line replaced by selected upgrade -> do not charge original full version!
      lineTotalCents = 0;
      contributesToTotal = false;
      warnings.push(
        `${line.lineCode} (${line.description}) is replaced by selected upgrade ${replacedBy} and excluded from total.`,
      );
    } else if (isChargeableParticipation) {
      if (line.priceBasis === 'awaiting_price') {
        lineTotalCents = 0;
        if (isActiveSelection) {
          hasAwaitingPrice = true;
          awaitingPriceCodes.push(line.lineCode);
          rowIssues.push('Awaiting price — resolve before formal issue.');
          blockingErrors.push(
            `Line ${line.lineCode} (${line.description}) is awaiting price and blocks formal issue.`,
          );
        }
      } else if (line.rateCents === null || line.rateCents < 0) {
        if (isActiveSelection) {
          hasAwaitingPrice = true;
          awaitingPriceCodes.push(line.lineCode);
          rowIssues.push('Missing or invalid unit rate.');
          blockingErrors.push(`Line ${line.lineCode} requires a valid non-negative rate.`);
        }
      } else {
        lineTotalCents =
          line.priceBasis === 'fixed'
            ? line.rateCents
            : computeLineTotalCents(effectiveQtyHundredths, line.rateCents);

        if (isActiveSelection) {
          contributesToTotal = true;
          if (line.participation === 'base') {
            baseSubtotalCents += lineTotalCents;
          } else {
            selectedOptionsCents += lineTotalCents;
          }
          // Q03: Provisional subtotal is derived from included rows — NEVER added twice!
          if (line.priceBasis === 'provisional') {
            contributesToProvisional = true;
            provisionalIncludedCents += lineTotalCents;
          }
        } else if (line.participation === 'optional') {
          unselectedOptions.push({
            lineCode: line.lineCode,
            description: line.description,
            amountCents: lineTotalCents,
            isProvisional: line.priceBasis === 'provisional',
            quantityHundredths: effectiveQtyHundredths,
            unit: line.unit,
          });
        }
      }
    }

    return {
      ...line,
      effectiveQtyHundredths,
      lineTotalCents,
      isReplacedBy: replacedBy,
      contributesToTotal,
      contributesToProvisional,
      rowIssues,
    };
  });

  // Commercial adjustments & discounts validation (Q07)
  const preDiscountBase = baseSubtotalCents + selectedOptionsCents + Math.max(0, adjustmentCents);
  if (discountCents < 0) {
    requiresCommercialReview = true;
    blockingErrors.push('Discount cannot be negative.');
  } else if (discountCents > preDiscountBase) {
    requiresCommercialReview = true;
    blockingErrors.push('Discount exceeds allowed chargeable base and cannot create a negative total.');
  } else if (discountCents > 0 && !discountApproved) {
    requiresCommercialReview = true;
    blockingErrors.push(
      `Commercial review required: discount of ${formatPhp(discountCents)} has not been approved.`,
    );
  }

  const netBeforeTax = baseSubtotalCents + selectedOptionsCents + adjustmentCents - discountCents;
  if (netBeforeTax < 0) {
    requiresCommercialReview = true;
    blockingErrors.push('Net quoted total cannot be negative.');
  }

  // Tax calculation (Q07): included tax is NEVER added again; unresolved blocks formal issue
  let taxCents = 0;
  if (taxMode === 'vat_12_added') {
    taxCents = Number((BigInt(Math.max(0, netBeforeTax)) * 12n + 50n) / 100n);
  } else if (taxMode === 'unresolved') {
    requiresCommercialReview = true;
    blockingErrors.push(
      'Tax treatment is unresolved. Finance must approve an inclusive or separately added tax rule before formal issue.',
    );
  }

  const selectedTotalCents = Math.max(0, netBeforeTax + taxCents);

  // Payment milestone allocation (Q08, Q09, Q10)
  const milestoneResult = allocatePaymentMilestones({
    selectedTotalCents,
    mode: paymentMode,
    retentionPct,
    milestones,
  });

  if (!milestoneResult.isReconciled && milestoneResult.error) {
    blockingErrors.push(milestoneResult.error);
  }

  if (provisionalIncludedCents > 0) {
    warnings.push(
      `Selected total includes ${formatPhp(provisionalIncludedCents, { wholeOnly: true })} in provisional allowances requiring final confirmation.`,
    );
  }

  const contentHash = computeQuotationContentHash({
    lines: evaluatedLines.map((l) => ({
      c: l.lineCode,
      p: l.participation,
      s: l.isSelected,
      b: l.priceBasis,
      q: l.effectiveQtyHundredths,
      r: l.rateCents,
      t: l.lineTotalCents,
      d: l.description,
    })),
    taxMode,
    discountCents,
    adjustmentCents,
    selectedTotalCents,
    paymentMode,
    retentionPct,
    milestones: milestoneResult.milestones.map((m) => ({
      n: m.name,
      g: m.allocatedGrossCents,
      w: m.retentionWithheldCents,
    })),
  });

  return {
    lines: evaluatedLines,
    baseSubtotalCents,
    selectedOptionsCents,
    unselectedOptions,
    provisionalIncludedCents,
    adjustmentCents,
    discountCents,
    taxCents,
    selectedTotalCents,
    milestoneResult,
    hasAwaitingPrice,
    awaitingPriceCodes,
    hasMeasurementOverlap,
    requiresCommercialReview,
    canApproveAndIssue: blockingErrors.length === 0 && selectedTotalCents > 0,
    blockingErrors,
    warnings,
    contentHash,
  };
}

// ============================================================================
// SILANG RESIDENCE / NERI NR-03 ILLUSTRATIVE FIXTURE (Matches 3-Page PDF!)
// ============================================================================

export function buildSilangResidenceDemoFixture(): {
  clientName: string;
  projectName: string;
  municipality: string;
  province: string;
  finishLabel: string;
  scopeHeadline: string;
  drawingRefs: string;
  measurementNotes: string;
  exclusionsText: string;
  itemsToConfirm: string;
  decisionsList: string[];
  lines: QuotationLineInput[];
  milestones: MilestoneInput[];
} {
  return {
    clientName: 'Silang Residence Client (Sample)',
    projectName: 'Silang Residence',
    municipality: 'Silang',
    province: 'Cavite',
    finishLabel: 'Two-storey new build / Elegant finish',
    scopeHeadline: 'House, fence and gates',
    drawingRefs: 'C-05 and L-03',
    measurementNotes:
      'The 233.00 m² house allowance covers 195.50 m² of enclosed floor space and 37.50 m² for patios, balcony and external stairs. These exterior zones are included once.\n\nThe 44.63 m fence length already excludes the 10 m house wall and both gate openings. The gate prices cover one pedestrian gate and one vehicle gate. Drawing references for this example are C-05 and L-03.',
    exclusionsText:
      'Parking and site paving, landscaping, site drainage, solar equipment, appliances, furniture, professional fees, permits and utility connections are outside the selected price.',
    itemsToConfirm:
      'Confirm boundary measurements, access, finish specifications, supplier pricing and tax treatment. Confirm the fence and gate allowances and any optional gazebo before formal issue.',
    decisionsList: [
      'Confirm whether the gazebo should be included. An updated proposal would show the revised amount and payment schedule.',
      'Review the project drawings, finish schedule and allowances. Identify any additional work the owner wants priced.',
      'Agree on the project duration, start conditions, milestone checks, payment windows, validity and authorized representatives before formal issue.',
    ],
    lines: [
      {
        id: 'demo-hs-01',
        lineCode: 'HS-01',
        scopeGroup: 'House, including the listed exterior zones',
        description: 'House · Elegant finish',
        participation: 'base',
        isSelected: true,
        priceBasis: 'measured',
        quantityHundredths: 23300,
        unit: 'sqm',
        rateCents: 33_000_00,
        measurementRef: '195.50 m² enclosed + 37.50 m² exterior zones (C-05)',
      },
      {
        id: 'demo-fn-01',
        lineCode: 'FN-01',
        scopeGroup: 'Fence and gates · provisional',
        description: 'Side and rear fence',
        participation: 'base',
        isSelected: true,
        priceBasis: 'provisional',
        quantityHundredths: 3306,
        unit: 'lm',
        rateCents: 7_500_00,
        measurementRef: 'Net length excluding house wall & gate openings (L-03)',
      },
      {
        id: 'demo-fn-02',
        lineCode: 'FN-02',
        scopeGroup: 'Fence and gates · provisional',
        description: 'Front and angled fence',
        participation: 'base',
        isSelected: true,
        priceBasis: 'provisional',
        quantityHundredths: 1157,
        unit: 'lm',
        rateCents: 10_000_00,
        measurementRef: 'Net front & angled fence run (L-03)',
      },
      {
        id: 'demo-gt-01',
        lineCode: 'GT-01',
        scopeGroup: 'Fence and gates · provisional',
        description: 'Pedestrian gate · 1.00 m',
        participation: 'base',
        isSelected: true,
        priceBasis: 'provisional',
        quantityHundredths: 100,
        unit: 'set',
        rateCents: 18_000_00,
        measurementRef: '1.00 m steel pedestrian gate',
      },
      {
        id: 'demo-gt-02',
        lineCode: 'GT-02',
        scopeGroup: 'Fence and gates · provisional',
        description: 'Vehicle gate · 3.60 m',
        participation: 'base',
        isSelected: true,
        priceBasis: 'provisional',
        quantityHundredths: 100,
        unit: 'set',
        rateCents: 65_000_00,
        measurementRef: '3.60 m vehicular gate',
      },
      {
        id: 'demo-gz-01',
        lineCode: 'GZ-01',
        scopeGroup: 'Optional gazebo',
        description: 'Gazebo allowance · 9 m²',
        participation: 'optional',
        isSelected: false,
        priceBasis: 'provisional',
        quantityHundredths: 900,
        unit: 'sqm',
        rateCents: 18_000_00,
        measurementRef: '3 × 3 m gazebo with paved base, four posts, roof framing, metal roofing, flashing and coating',
      },
    ],
    milestones: [
      {
        id: 'ms-1',
        name: 'Mobilization conditions met',
        triggerEvent: 'Contract signed, permits cleared & site handover',
        evidence: 'Signed mobilization notice',
        shareBasisPoints: 2000,
      },
      {
        id: 'ms-2',
        name: 'Structural milestone verified',
        triggerEvent: 'Structural frame & roof framing verified',
        evidence: 'Engineering sign-off',
        shareBasisPoints: 3000,
      },
      {
        id: 'ms-3',
        name: 'Enclosure milestone verified',
        triggerEvent: 'Roofing, exterior walls & openings complete',
        evidence: 'Site inspection report',
        shareBasisPoints: 3000,
      },
      {
        id: 'ms-4',
        name: 'Completion milestone verified',
        triggerEvent: 'Final finishes, testing & turnover complete',
        evidence: 'Certificate of completion',
        shareBasisPoints: 2000,
      },
    ],
  };
}

// ============================================================================
// LIFECYCLE GUARDS, CLIENT-SAFE ALLOWLIST & DELIVERY MESSAGE (Q12–Q14)
// ============================================================================

export function canAccessQuotation(
  role: UserRole,
  currentUserId: string,
  quotation: Pick<QuotationRow, 'owner_id' | 'preparer_id' | 'is_restricted'>,
): boolean {
  if (role === 'admin') return true;
  if (quotation.owner_id === currentUserId || quotation.preparer_id === currentUserId) return true;
  return !quotation.is_restricted;
}

/** Q13: Blocks client confirmation on expired, superseded, withdrawn, or unissued revisions. */
export function canConfirmRevision(
  revision: Pick<QuotationRevisionRow, 'status' | 'valid_until'>,
  todayIso: string,
): { allowed: boolean; reason?: string } {
  if (revision.status === 'superseded') {
    return {
      allowed: false,
      reason: 'This revision has been superseded by a newer proposal. Confirm the active replacement instead.',
    };
  }
  if (revision.status === 'withdrawn') {
    return { allowed: false, reason: 'This quotation has been withdrawn and cannot be confirmed.' };
  }
  if (revision.status === 'expired' || (revision.valid_until && revision.valid_until < todayIso)) {
    return {
      allowed: false,
      reason: `This quotation expired on ${revision.valid_until ?? 'a past date'}. Issue an approved replacement revision first.`,
    };
  }
  if (revision.status !== 'issued') {
    return {
      allowed: false,
      reason: 'Only an officially Issued quotation revision can be confirmed by the client.',
    };
  }
  return { allowed: true };
}

export type ClientSafeQuotationDoc = {
  quotationNo: string;
  revisionLabel: string;
  dateFormatted: string;
  isDraftForReview: boolean;
  statusBannerTitle: string;
  statusBannerSub: string;
  clientName: string;
  projectName: string;
  location: string;
  finishLabel: string;
  scopeHeadline: string;
  selectedTotalCents: number;
  provisionalIncludedCents: number;
  taxMode: QuotationTaxMode;
  taxCents: number;
  taxWording: string;
  validUntil: string | null;
  durationText: string;
  summaryGroups: Array<{ label: string; amountCents: number; isProvisionalGroup: boolean }>;
  optionalComparisons: Array<{
    code: string;
    title: string;
    description: string;
    detailText: string;
    amountCents: number;
    alternativeTotalCents: number;
  }>;
  workItems: Array<{
    code: string;
    description: string;
    qtyLabel: string;
    rateLabel: string;
    amountCents: number;
    isProvisional: boolean;
  }>;
  measurementNotes: string;
  exclusionsText: string;
  itemsToConfirm: string;
  milestones: Array<{
    name: string;
    shareLabel: string;
    grossCents: number;
    retentionWithheldCents: number;
    netDueCents: number;
  }>;
  totalRetentionWithheldCents: number;
  hasRetention: boolean;
  decisionsList: string[];
};

export function formatQuotationUnit(qty: number, unit: QuotationUnit): string {
  const hundredths = numberToHundredths(qty);
  const whole = Math.floor(hundredths / 100);
  const rem = hundredths % 100;
  const formatted =
    unit === 'set' || unit === 'pcs' || unit === 'lot'
      ? rem === 0
        ? String(whole)
        : (hundredths / 100).toFixed(2)
      : (hundredths / 100).toFixed(2);
  if (unit === 'sqm') return `${formatted} m²`;
  if (unit === 'lm') return `${formatted} m`;
  return `${formatted} ${unit}`;
}

/** Q14: Dedicated client-safe allowlist — strips internal_notes, internal_note, budget, review comments! */
export function buildClientQuotationDoc(params: {
  quotation: QuotationRow;
  revision: QuotationRevisionRow;
  lines: QuotationLineRow[];
  milestones: QuotationMilestoneRow[];
  todayIso: string;
}): ClientSafeQuotationDoc {
  const { quotation, revision, lines, milestones, todayIso } = params;
  const isApprovedOrLive = ['approved', 'issued', 'client_confirmed', 'contract_signed'].includes(
    revision.status,
  );

  const location =
    [quotation.municipality, quotation.province].filter(Boolean).join(', ') || 'Location TBD';

  // Active chargeable lines
  const activeChargeable = lines.filter(
    (l) =>
      l.participation === 'base' || (l.participation === 'optional' && l.is_selected),
  );

  // Build Page 1 "How the price is built up" grouped summary
  const groupTotals = new Map<string, { amount: number; provisional: boolean }>();
  for (const l of activeChargeable) {
    const key = l.scope_group || 'Scope';
    const existing = groupTotals.get(key) ?? { amount: 0, provisional: false };
    existing.amount += l.line_total_cents;
    if (l.price_basis === 'provisional') existing.provisional = true;
    groupTotals.set(key, existing);
  }
  const summaryGroups = Array.from(groupTotals.entries()).map(([label, v]) => ({
    label,
    amountCents: v.amount,
    isProvisionalGroup: v.provisional,
  }));

  // Unselected optional additions for Page 1 alternative comparison
  const optionalComparisons = lines
    .filter((l) => l.participation === 'optional' && !l.is_selected && l.line_total_cents > 0)
    .map((l) => ({
      code: l.line_code,
      title: l.scope_group || `Optional ${l.description}`,
      description: l.description,
      detailText: l.measurement_ref || 'Optional provisional addition excluded from the selected total.',
      amountCents: l.line_total_cents,
      alternativeTotalCents: revision.selected_total_cents + l.line_total_cents,
    }));

  const workItems = activeChargeable.map((l) => ({
    code: l.line_code,
    description: l.description,
    qtyLabel: formatQuotationUnit(l.quantity - l.deduction_qty, l.unit),
    rateLabel:
      l.rate_cents !== null ? formatPhp(l.rate_cents, { wholeOnly: true }) : 'Pending',
    amountCents: l.line_total_cents,
    isProvisional: l.price_basis === 'provisional',
  }));

  const mappedMilestones = milestones.map((m) => ({
    name: m.name,
    shareLabel:
      revision.payment_mode === 'percentage' && m.share_pct !== null
        ? `${Number(m.share_pct)}%`
        : 'Fixed',
    grossCents: m.allocated_gross_cents,
    retentionWithheldCents: m.retention_withheld_cents,
    netDueCents: m.net_due_cents,
  }));

  const totalRetention = mappedMilestones.reduce((s, m) => s + m.retentionWithheldCents, 0);

  const dateObj = new Date(`${(revision.approved_at?.slice(0, 10) || todayIso)}T00:00:00Z`);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const dateFormatted = `${String(dateObj.getUTCDate()).padStart(2, '0')} ${months[dateObj.getUTCMonth()]} ${dateObj.getUTCFullYear()}`;

  return {
    quotationNo: quotation.quotation_no,
    revisionLabel: `R${String(revision.revision_no).padStart(2, '0')}`,
    dateFormatted,
    isDraftForReview: !isApprovedOrLive,
    statusBannerTitle: isApprovedOrLive ? 'CONSTRUCTION PROPOSAL' : 'DRAFT FOR REVIEW',
    statusBannerSub: isApprovedOrLive
      ? revision.valid_until
        ? `VALID UNTIL ${revision.valid_until}`
        : 'APPROVED CLIENT COPY'
      : 'SAMPLE ONLY / NOT FOR ISSUE',
    clientName: quotation.client_name || 'Valued Client',
    projectName: quotation.project_name,
    location,
    finishLabel: revision.finish_label,
    scopeHeadline: revision.scope_headline,
    selectedTotalCents: revision.selected_total_cents,
    provisionalIncludedCents: revision.provisional_included_cents,
    taxMode: revision.tax_mode,
    taxCents: revision.tax_cents,
    taxWording: revision.tax_wording,
    validUntil: revision.valid_until,
    durationText: revision.duration_text,
    summaryGroups,
    optionalComparisons,
    workItems,
    measurementNotes: revision.measurement_notes,
    exclusionsText: revision.exclusions_text,
    itemsToConfirm: revision.items_to_confirm,
    milestones: mappedMilestones,
    totalRetentionWithheldCents: totalRetention,
    hasRetention: totalRetention > 0,
    decisionsList: revision.decisions_list,
  };
}

/** Generates approved delivery message; never allows unresolved [placeholders] (Q12, Q14). */
export function generateQuotationMessage(doc: ClientSafeQuotationDoc): {
  ok: boolean;
  message: string;
  error?: string;
} {
  const includedText = doc.scopeHeadline || 'proposed construction works';
  const optSentence =
    doc.optionalComparisons.length > 0
      ? ` May nakahiwalay din pong optional ${doc.optionalComparisons
          .map((o) => `${o.description} (${formatPhp(o.amountCents, { wholeOnly: true })})`)
          .join(', ')} kung gusto ninyong idagdag.`
      : '';

  const text = `Hi po, ${doc.clientName}! Attached po ang quotation ${doc.quotationNo} ${doc.revisionLabel} para sa ${doc.projectName} sa ${doc.location}. Ang total para sa napiling scope ay ${formatPhp(doc.selectedTotalCents, { wholeOnly: true })}. Kasama na rito ang ${includedText}.${optSentence}\n\nNasa proposal din po ang inclusions, exclusions at mga allowance na kailangan pang i-confirm. Puwede po nating i-review ang scope at payment schedule sa oras na convenient sa inyo.`;

  if (/\[[^\]]+\]/.test(text)) {
    return {
      ok: false,
      message: text,
      error: 'Unresolved placeholder detected in client message.',
    };
  }
  return { ok: true, message: text };
}

export const convertContractSchema = z.object({
  quotation_id: z.string().uuid('Invalid quotation ID.'),
  contract_ref: z
    .string()
    .trim()
    .min(3, 'Enter a unique signed contract reference (e.g. CTR-2026-001).')
    .max(64),
  project_code: z
    .string()
    .trim()
    .min(2, 'Enter a unique Cash Flow project code (e.g. PS-2026-015).')
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Project code may only contain letters, numbers, dashes or underscores.'),
  approved_internal_budget_php: z
    .string()
    .trim()
    .min(1, 'Enter a separately approved internal cost budget (0 allowed if pending).'),
});
