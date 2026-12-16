import { addDaysIso, diffDaysIso } from './cashflow';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type ProcRequestStatus =
  | 'draft'
  | 'submitted'
  | 'returned'
  | 'approved'
  | 'partially_ordered'
  | 'fully_ordered'
  | 'cancelled';

export type ProcOfferStatus =
  | 'requested'
  | 'received'
  | 'incomplete'
  | 'eligible'
  | 'expired'
  | 'late'
  | 'declined'
  | 'selected';

export type ProcOrderStatus =
  | 'draft'
  | 'awaiting_approval'
  | 'approved'
  | 'issued'
  | 'acknowledged'
  | 'amended'
  | 'cancelled'
  | 'closed';

export type ProcFulfillmentStatus =
  | 'awaiting_delivery'
  | 'partial'
  | 'inspection_pending'
  | 'complete'
  | 'short_closed';

export type ProcFinanceStatus =
  | 'unpaid'
  | 'scheduled'
  | 'partially_paid'
  | 'cleared'
  | 'reversed';

export type ProcInvoiceStatus =
  | 'received'
  | 'matching'
  | 'on_hold'
  | 'corrected'
  | 'approved'
  | 'credited';

export type ProcSupplierRow = {
  id: string;
  supplier_code: string;
  name: string;
  categories: string;
  serviced_areas: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  typical_lead_time_days: number | null;
  payment_terms: string;
  bank_payee_name: string;
  bank_details_restricted: string;
  is_active: boolean;
  is_sample: boolean;
};

export type ProcRequestRow = {
  id: string;
  request_ref: string;
  cf_project_id: string | null;
  pm_project_id: string | null;
  source_qty_set_id: string | null;
  source_qty_revision_no: number | null;
  source_bom_request_id: string | null;
  project_code: string;
  project_name: string;
  location_zone: string;
  work_code: string;
  cost_code: string;
  need_date: string;
  delivery_point: string;
  already_covered_cents: number;
  estimated_total_cents: number;
  prior_order_note: string;
  is_urgent: boolean;
  reason: string;
  return_reason: string;
  status: ProcRequestStatus;
  submission_key: string | null;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

export type ProcRequestLineRow = {
  id: string;
  request_id: string;
  material_code: string;
  material_name: string;
  specification: string;
  pack_unit: string;
  full_need_packs: number;
  stock_packs: number;
  inbound_packs: number;
  inbound_expected_date: string | null;
  requested_packs: number;
  awarded_packs: number;
  est_unit_price_cents: number;
  est_total_cents: number;
  sort_order: number;
};

export type ProcRfqRow = {
  id: string;
  rfq_ref: string;
  request_id: string;
  need_date: string;
  response_deadline: string | null;
  delivery_point: string;
  available_budget_cents: number;
  status: 'open' | 'comparing' | 'awarded' | 'cancelled';
  recommended_offer_id: string | null;
  recommendation_reason: string;
  created_by: string;
  created_at: string;
};

export type ProcOfferLinePrice = {
  material_code: string;
  material_name: string;
  specification: string;
  pack_unit: string;
  qty_packs: number;
  unit_price_cents: number;
  line_total_cents: number;
};

export type ProcOfferRow = {
  id: string;
  rfq_id: string;
  supplier_id: string | null;
  supplier_name: string;
  quote_ref: string;
  version_no: number;
  status: ProcOfferStatus;
  valid_until: string | null;
  promised_arrival: string | null;
  is_technically_compliant: boolean;
  has_missing_prices: boolean;
  goods_subtotal_cents: number;
  freight_cents: number;
  freight_included: boolean;
  discount_cents: number;
  tax_cents: number;
  delivered_total_cents: number;
  payment_terms: string;
  line_prices: ProcOfferLinePrice[];
  notes: string;
};

export type ProcOrderRow = {
  id: string;
  po_ref: string;
  revision_no: number;
  parent_po_id: string | null;
  request_id: string | null;
  rfq_id: string | null;
  offer_id: string | null;
  supplier_id: string | null;
  supplier_name: string;
  supplier_quote_ref: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  location_zone: string;
  delivery_point: string;
  work_code: string;
  cost_code: string;
  requested_arrival: string | null;
  need_date: string | null;
  freight_cents: number;
  freight_included: boolean;
  total_delivered_cents: number;
  estimate_basis_cents: number;
  advance_paid_cents: number;
  payment_terms: string;
  instructions: string;
  status: ProcOrderStatus;
  fulfillment_status: ProcFulfillmentStatus;
  finance_status: ProcFinanceStatus;
  finance_commitment_item_id: string | null;
  content_hash: string;
  dispatch_channel: string;
  dispatched_at: string | null;
  acknowledged_at: string | null;
  prepared_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

export type ProcOrderLineRow = {
  id: string;
  order_id: string;
  request_line_id: string | null;
  material_code: string;
  material_name: string;
  specification: string;
  pack_unit: string;
  ordered_packs: number;
  cancelled_packs: number;
  accepted_packs: number;
  rejected_packs: number;
  inspection_packs: number;
  returned_packs: number;
  invoiced_packs: number;
  unit_price_cents: number;
  line_total_cents: number;
  sort_order: number;
};

export type ProcGoodsReceiptRow = {
  id: string;
  gr_ref: string;
  order_id: string;
  supplier_dr_ref: string;
  delivery_point: string;
  received_date: string;
  accepted_value_cents: number;
  damage_photo_count: number;
  notes: string;
  submission_key: string | null;
  received_by: string;
  created_at: string;
};

export type ProcGoodsReceiptLineRow = {
  id: string;
  receipt_id: string;
  order_line_id: string;
  material_code: string;
  arrived_packs: number;
  accepted_packs: number;
  rejected_packs: number;
  inspection_packs: number;
  rejection_reason: string;
  return_packs: number;
  return_resolution: 'none' | 'replacement' | 'credit' | 'cancelled';
};

export type ProcInvoiceLineMatch = {
  order_line_id: string;
  material_code: string;
  material_name: string;
  pack_unit: string;
  po_qty: number;
  accepted_qty: number;
  billed_qty: number;
  unit_price_cents: number;
  match_value_cents: number;
  difference_cents: number;
};

export type ProcInvoiceRow = {
  id: string;
  invoice_ref: string;
  supplier_invoice_no: string;
  order_id: string;
  receipt_id: string | null;
  supplier_id: string | null;
  supplier_name: string;
  invoice_date: string;
  due_date: string | null;
  billed_total_cents: number;
  accepted_ceiling_cents: number;
  unmatched_cents: number;
  advance_applied_cents: number;
  net_payable_cents: number;
  paid_cents: number;
  status: ProcInvoiceStatus;
  hold_reason: string;
  duplicate_flagged: boolean;
  replaces_invoice_id: string | null;
  finance_payable_item_id: string | null;
  line_matches: ProcInvoiceLineMatch[];
  created_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

function roundHalfUp(val: number): number {
  return val >= 0 ? Math.floor(val + 0.5 + 1e-9) : Math.ceil(val - 0.5 - 1e-9);
}

// ============================================================================
// SUGGESTED ORDER DATE & PRIOR-ORDER TIMING RISK (PR02)
// ============================================================================

export function computeSuggestedOrderDate(params: {
  needDateIso: string;
  leadTimeDays: number | null | undefined;
  handlingBufferDays?: number;
}): { suggestedOrderDateIso: string | null; leadTimeMissing: boolean } {
  if (params.leadTimeDays === null || params.leadTimeDays === undefined || params.leadTimeDays < 0) {
    return { suggestedOrderDateIso: null, leadTimeMissing: true };
  }
  const totalDays = Math.ceil(params.leadTimeDays + (params.handlingBufferDays ?? 1));
  return {
    suggestedOrderDateIso: addDaysIso(params.needDateIso, -totalDays),
    leadTimeMissing: false,
  };
}

/** PR02: Flags prior inbound orders arriving after site need date without silently adding extra packs. */
export function detectPriorOrderTimingRisks(
  lines: Array<
    Pick<
      ProcRequestLineRow,
      'material_code' | 'material_name' | 'pack_unit' | 'inbound_packs' | 'inbound_expected_date'
    >
  >,
  needDateIso: string,
): Array<{
  materialCode: string;
  materialName: string;
  delayedPacks: number;
  expectedDate: string;
  warning: string;
}> {
  const risks: Array<{
    materialCode: string;
    materialName: string;
    delayedPacks: number;
    expectedDate: string;
    warning: string;
  }> = [];

  for (const l of lines) {
    if (l.inbound_packs > 0 && l.inbound_expected_date && l.inbound_expected_date > needDateIso) {
      risks.push({
        materialCode: l.material_code,
        materialName: l.material_name,
        delayedPacks: l.inbound_packs,
        expectedDate: l.inbound_expected_date,
        warning: `${l.inbound_packs} ${l.pack_unit}(s) of ${l.material_name} on prior order arrive ${l.inbound_expected_date} (after ${needDateIso}). Review or reassign the original order before buying replacements.`,
      });
    }
  }
  return risks;
}

// ============================================================================
// SUPPLIER OFFER COMPARISON & RECOMMENDATION (PR03, PR04, PR05, PR06)
// ============================================================================

export type EvaluatedSupplierOffer = {
  offer: ProcOfferRow;
  deliveredTotalCents: number;
  qualification: 'eligible' | 'late' | 'expired' | 'incomplete' | 'non_compliant';
  qualificationLabel: string;
  rank: number | null; // 1 = lowest on-time eligible offer
  daysBeforeNeed: number | null;
};

export type SupplierComparisonSummary = {
  evaluatedOffers: EvaluatedSupplierOffer[];
  eligibleOffers: EvaluatedSupplierOffer[];
  recommended: EvaluatedSupplierOffer | null;
  runnerUp: EvaluatedSupplierOffer | null;
  savingsVsRunnerUpCents: number;
  estimateBasisCents: number;
  estimateVarianceCents: number; // positive = above estimate (+₱450)
  estimateVariancePct: number; // e.g. 2.03
  fitsAvailableBudget: boolean;
  hasQualifyingOffer: boolean;
};

export function compareSupplierOffers(params: {
  offers: ProcOfferRow[];
  needDateIso: string;
  estimateBasisCents: number;
  availableBudgetCents?: number;
  todayIso: string;
}): SupplierComparisonSummary {
  const evaluated: EvaluatedSupplierOffer[] = params.offers.map((o) => {
    const freight = o.freight_included ? 0 : o.freight_cents;
    const deliveredTotalCents = Math.max(
      0,
      o.goods_subtotal_cents - o.discount_cents + freight + o.tax_cents,
    );
    const daysBeforeNeed = o.promised_arrival
      ? diffDaysIso(o.promised_arrival, params.needDateIso)
      : null;

    let qualification: EvaluatedSupplierOffer['qualification'] = 'eligible';
    let qualificationLabel = 'On time';

    // PR05: Missing prices, non-compliant specs, or expired offers NEVER rank in eligible list
    if (o.has_missing_prices || o.status === 'incomplete' || o.goods_subtotal_cents <= 0) {
      qualification = 'incomplete';
      qualificationLabel = 'Incomplete';
    } else if (!o.is_technically_compliant) {
      qualification = 'non_compliant';
      qualificationLabel = 'Spec mismatch';
    } else if (o.status === 'expired' || (o.valid_until && o.valid_until < params.todayIso)) {
      qualification = 'expired';
      qualificationLabel = 'Expired';
    } else if (!o.promised_arrival || o.promised_arrival > params.needDateIso) {
      qualification = 'late';
      qualificationLabel = 'Late';
    }

    return {
      offer: o,
      deliveredTotalCents,
      qualification,
      qualificationLabel,
      rank: null,
      daysBeforeNeed,
    };
  });

  const eligibleOffers = evaluated
    .filter((e) => e.qualification === 'eligible')
    .sort((a, b) => {
      if (a.deliveredTotalCents !== b.deliveredTotalCents) {
        return a.deliveredTotalCents - b.deliveredTotalCents;
      }
      return (a.offer.promised_arrival ?? '').localeCompare(b.offer.promised_arrival ?? '');
    });

  eligibleOffers.forEach((e, idx) => {
    e.rank = idx + 1;
    if (idx === 0) e.qualificationLabel = 'Lowest on time';
  });

  const recommended = eligibleOffers[0] ?? null;
  const runnerUp = eligibleOffers[1] ?? null;
  const savingsVsRunnerUpCents =
    recommended && runnerUp ? runnerUp.deliveredTotalCents - recommended.deliveredTotalCents : 0;

  const estimateVarianceCents = recommended
    ? recommended.deliveredTotalCents - params.estimateBasisCents
    : 0;
  const estimateVariancePct =
    recommended && params.estimateBasisCents > 0
      ? Math.round((estimateVarianceCents / params.estimateBasisCents) * 10000) / 100
      : 0;

  const fitsAvailableBudget =
    recommended === null ||
    !params.availableBudgetCents ||
    params.availableBudgetCents <= 0 ||
    recommended.deliveredTotalCents <= params.availableBudgetCents;

  return {
    evaluatedOffers: evaluated,
    eligibleOffers,
    recommended,
    runnerUp,
    savingsVsRunnerUpCents,
    estimateBasisCents: params.estimateBasisCents,
    estimateVarianceCents,
    estimateVariancePct,
    fitsAvailableBudget,
    hasQualifyingOffer: eligibleOffers.length > 0,
  };
}

// ============================================================================
// SPLIT REQUEST RECONCILIATION & PO REVISIONS (PR07, PR08)
// ============================================================================

export function validateSplitRequestAwards(params: {
  requestedPacks: number;
  splitAwardPacks: number[];
}): { valid: boolean; totalAwarded: number; unconverted: number; error?: string } {
  const totalAwarded = Math.round(
    params.splitAwardPacks.reduce((s, n) => s + Math.max(0, n), 0) * 100,
  ) / 100;
  const unconverted = Math.round((params.requestedPacks - totalAwarded) * 100) / 100;
  if (totalAwarded > params.requestedPacks + 1e-9) {
    return {
      valid: false,
      totalAwarded,
      unconverted: 0,
      error: `Awarded quantity (${totalAwarded}) exceeds approved request demand (${params.requestedPacks}).`,
    };
  }
  return { valid: true, totalAwarded, unconverted };
}

export function requiresPoAmendmentRevision(status: ProcOrderStatus): boolean {
  return status === 'approved' || status === 'issued' || status === 'acknowledged';
}

// ============================================================================
// SITE RECEIVING DISPOSITION & OVER-DELIVERY GUARD (PR09, PR11)
// ============================================================================

export type GoodsReceiptLineCheck = {
  ok: boolean;
  overDeliveryBlocked: boolean;
  stillDuePacks: number;
  missingFromDeliveryPacks: number;
  replacementNeededPacks: number;
  acceptedValueCents: number;
  error?: string;
};

export function evaluateGoodsReceiptLine(params: {
  orderedPacks: number;
  cancelledPacks?: number;
  priorNetAcceptedPacks?: number;
  arrivedPacks: number;
  acceptedPacks: number;
  rejectedPacks: number;
  inspectionPacks: number;
  unitPriceCents: number;
}): GoodsReceiptLineCheck {
  const sum = params.acceptedPacks + params.rejectedPacks + params.inspectionPacks;
  const openRemaining = Math.max(
    0,
    params.orderedPacks - (params.cancelledPacks ?? 0) - (params.priorNetAcceptedPacks ?? 0),
  );

  if (Math.abs(sum - params.arrivedPacks) > 1e-6) {
    return {
      ok: false,
      overDeliveryBlocked: false,
      stillDuePacks: openRemaining,
      missingFromDeliveryPacks: Math.max(0, openRemaining - params.arrivedPacks),
      replacementNeededPacks: params.rejectedPacks,
      acceptedValueCents: 0,
      error: `Accepted (${params.acceptedPacks}) + Rejected (${params.rejectedPacks}) + Inspection (${params.inspectionPacks}) must equal Arrived (${params.arrivedPacks}).`,
    };
  }

  // PR11: Block unauthorized over-delivery from automatic acceptance into usable stock!
  if (params.acceptedPacks > openRemaining + 1e-6) {
    return {
      ok: false,
      overDeliveryBlocked: true,
      stillDuePacks: openRemaining,
      missingFromDeliveryPacks: 0,
      replacementNeededPacks: 0,
      acceptedValueCents: 0,
      error: `Unauthorized over-delivery: ${params.acceptedPacks} exceeds remaining ordered balance (${openRemaining}). Hold excess in inspection or reject.`,
    };
  }

  const stillDuePacks = Math.max(0, Math.round((openRemaining - params.acceptedPacks) * 100) / 100);
  const missingFromDeliveryPacks = Math.max(
    0,
    Math.round((openRemaining - params.arrivedPacks) * 100) / 100,
  );
  const acceptedValueCents = roundHalfUp(params.acceptedPacks * params.unitPriceCents);

  return {
    ok: true,
    overDeliveryBlocked: false,
    stillDuePacks,
    missingFromDeliveryPacks,
    replacementNeededPacks: params.rejectedPacks,
    acceptedValueCents,
  };
}

// ============================================================================
// THREE-WAY INVOICE MATCHING & RECONCILIATION (PR12–PR17, PR19, PR20)
// ============================================================================

export type ThreeWayMatchEvaluation = {
  lines: ProcInvoiceLineMatch[];
  billedTotalCents: number;
  acceptedCeilingCents: number;
  unmatchedCents: number;
  advanceAppliedCents: number;
  netPayableAfterAdvanceCents: number;
  isCleanMatch: boolean;
  duplicateInvoiceBlocked: boolean;
  recommendedStatus: ProcInvoiceStatus;
  holdReason: string;
};

export function evaluateThreeWayInvoiceMatch(params: {
  orderLines: Array<
    Pick<
      ProcOrderLineRow,
      | 'id'
      | 'material_code'
      | 'material_name'
      | 'pack_unit'
      | 'ordered_packs'
      | 'cancelled_packs'
      | 'accepted_packs'
      | 'returned_packs'
      | 'invoiced_packs'
      | 'unit_price_cents'
    >
  >;
  billedLines: Array<{
    orderLineId: string;
    billedQty: number;
    billedUnitPriceCents?: number;
  }>;
  supplierInvoiceNo: string;
  existingSupplierInvoiceNos?: string[];
  advanceAvailableCents?: number;
}): ThreeWayMatchEvaluation {
  const lineMap = new Map(params.orderLines.map((l) => [l.id, l]));
  const normInv = params.supplierInvoiceNo.trim().toUpperCase();
  const duplicateInvoiceBlocked = Boolean(
    normInv &&
      (params.existingSupplierInvoiceNos ?? []).some(
        (ex) => ex.trim().toUpperCase() === normInv,
      ),
  );

  const lines: ProcInvoiceLineMatch[] = [];
  let billedTotalCents = 0;
  let acceptedCeilingCents = 0;
  let unmatchedCents = 0;
  const reasons: string[] = [];

  for (const bl of params.billedLines) {
    const ol = lineMap.get(bl.orderLineId);
    if (!ol) continue;

    const authorizedCap = Math.max(0, ol.ordered_packs - ol.cancelled_packs);
    const netAccepted = Math.max(0, ol.accepted_packs - ol.returned_packs);
    const availableToMatch = Math.min(
      authorizedCap,
      Math.max(0, netAccepted - ol.invoiced_packs),
    );
    const billedUnit = bl.billedUnitPriceCents ?? ol.unit_price_cents;
    const billedLineCents = roundHalfUp(bl.billedQty * billedUnit);
    const matchedQty = Math.min(bl.billedQty, availableToMatch);
    const matchValueCents = roundHalfUp(matchedQty * ol.unit_price_cents);
    const diffCents = Math.max(0, billedLineCents - matchValueCents);

    billedTotalCents += billedLineCents;
    acceptedCeilingCents += matchValueCents;
    unmatchedCents += diffCents;

    if (billedUnit > ol.unit_price_cents) {
      reasons.push(`${ol.material_code}: billed unit price exceeds PO unit price.`);
    } else if (bl.billedQty > availableToMatch) {
      const gapQty = Math.round((bl.billedQty - availableToMatch) * 100) / 100;
      reasons.push(`${ol.material_name}: ${gapQty} ${ol.pack_unit}(s) billed ahead of accepted delivery.`);
    }

    lines.push({
      order_line_id: ol.id,
      material_code: ol.material_code,
      material_name: ol.material_name,
      pack_unit: ol.pack_unit,
      po_qty: ol.ordered_packs,
      accepted_qty: netAccepted,
      billed_qty: bl.billedQty,
      unit_price_cents: ol.unit_price_cents,
      match_value_cents: matchValueCents,
      difference_cents: diffCents,
    });
  }

  if (duplicateInvoiceBlocked) {
    reasons.unshift(
      `Duplicate supplier invoice "${params.supplierInvoiceNo}" already registered — held for duplicate review (PR14).`,
    );
  }

  const isCleanMatch = !duplicateInvoiceBlocked && unmatchedCents === 0 && reasons.length === 0;
  const advanceAppliedCents = Math.min(
    acceptedCeilingCents,
    Math.max(0, params.advanceAvailableCents ?? 0),
  );
  const netPayableAfterAdvanceCents = Math.max(0, acceptedCeilingCents - advanceAppliedCents);

  return {
    lines,
    billedTotalCents,
    acceptedCeilingCents,
    unmatchedCents,
    advanceAppliedCents,
    netPayableAfterAdvanceCents,
    isCleanMatch,
    duplicateInvoiceBlocked,
    recommendedStatus: isCleanMatch ? 'approved' : 'on_hold',
    holdReason: reasons.join(' '),
  };
}

/** PR13, PR17, PR19 & PR20: Exact PO financial reconciliation (Unbilled + Unpaid Bill + Cleared === Authorized Total). */
export function computeOrderReconciliation(params: {
  orderLines: Array<
    Pick<
      ProcOrderLineRow,
      'ordered_packs' | 'cancelled_packs' | 'accepted_packs' | 'returned_packs' | 'unit_price_cents'
    >
  >;
  freightCents: number;
  freightIncluded: boolean;
  approvedBillsTotalCents: number;
  clearedPaymentsTotalCents: number;
}): {
  authorizedOrderTotalCents: number;
  cancelledValueCents: number;
  acceptedValueCents: number;
  unbilledCommitmentCents: number;
  approvedUnpaidBillCents: number;
  clearedPaymentsCents: number;
  reconciledTotalCents: number;
  fulfillmentCanClose: boolean;
  financeCanClose: boolean;
} {
  let authorizedGoods = 0;
  let cancelledVal = 0;
  let acceptedVal = 0;
  let fulfillmentCanClose = params.orderLines.length > 0;

  for (const l of params.orderLines) {
    const authQty = Math.max(0, l.ordered_packs - l.cancelled_packs);
    const netAcc = Math.max(0, l.accepted_packs - l.returned_packs);
    authorizedGoods += roundHalfUp(authQty * l.unit_price_cents);
    cancelledVal += roundHalfUp(l.cancelled_packs * l.unit_price_cents);
    acceptedVal += roundHalfUp(netAcc * l.unit_price_cents);
    if (netAcc + l.cancelled_packs < l.ordered_packs - 1e-6) {
      fulfillmentCanClose = false;
    }
  }

  const freight = params.freightIncluded ? 0 : params.freightCents;
  const authorizedOrderTotalCents = authorizedGoods + freight;
  const approvedBills = Math.min(authorizedOrderTotalCents, Math.max(0, params.approvedBillsTotalCents));
  const clearedPaymentsCents = Math.min(approvedBills, Math.max(0, params.clearedPaymentsTotalCents));
  const unbilledCommitmentCents = Math.max(0, authorizedOrderTotalCents - approvedBills);
  const approvedUnpaidBillCents = Math.max(0, approvedBills - clearedPaymentsCents);
  const reconciledTotalCents =
    unbilledCommitmentCents + approvedUnpaidBillCents + clearedPaymentsCents;

  // PR20: Fulfillment can close once goods delivered, while finance stays open until paid in full!
  const financeCanClose =
    fulfillmentCanClose && unbilledCommitmentCents === 0 && approvedUnpaidBillCents === 0;

  return {
    authorizedOrderTotalCents,
    cancelledValueCents: cancelledVal,
    acceptedValueCents: acceptedVal,
    unbilledCommitmentCents,
    approvedUnpaidBillCents,
    clearedPaymentsCents,
    reconciledTotalCents,
    fulfillmentCanClose,
    financeCanClose,
  };
}

/** PR16: Return of previously accepted/billed item computes exact credit or replacement value. */
export function computeReturnCreditImpact(params: {
  returnedPacks: number;
  unitPriceCents: number;
  resolution: 'replacement' | 'credit' | 'cancelled';
}): { impactValueCents: number; stockDeltaPacks: number; financeCreditCents: number } {
  const impactValueCents = roundHalfUp(Math.max(0, params.returnedPacks) * params.unitPriceCents);
  return {
    impactValueCents,
    stockDeltaPacks: -Math.max(0, params.returnedPacks),
    financeCreditCents: params.resolution === 'credit' ? impactValueCents : 0,
  };
}

// ============================================================================
// SUPPLIER-SAFE PO ALLOWLIST (PR18 — Zero Competitor Bids, Budget or Margins)
// ============================================================================

export type SupplierSafePoDocument = {
  poRef: string;
  revisionCode: string;
  issueDateIso: string;
  isDraft: boolean;
  supplierName: string;
  supplierQuoteRef: string;
  deliveryIncluded: boolean;
  projectName: string;
  projectCode: string;
  locationZone: string;
  deliveryPoint: string;
  requestedArrival: string | null;
  needDate: string | null;
  lines: Array<{
    materialCode: string;
    materialName: string;
    specification: string;
    orderedPacks: number;
    packUnit: string;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
  freightCents: number;
  totalDeliveredCents: number;
  instructions: string;
  paymentTerms: string;
};

export function buildSupplierSafePoDocument(params: {
  order: ProcOrderRow;
  lines: ProcOrderLineRow[];
  issueDateIso: string;
}): SupplierSafePoDocument {
  const { order, lines } = params;
  return {
    poRef: order.po_ref,
    revisionCode: `R${String(order.revision_no).padStart(2, '0')}`,
    issueDateIso: params.issueDateIso,
    isDraft: order.status === 'draft' || order.status === 'awaiting_approval',
    supplierName: order.supplier_name,
    supplierQuoteRef: order.supplier_quote_ref,
    deliveryIncluded: order.freight_included,
    projectName: order.project_name,
    projectCode: order.project_code,
    locationZone: order.location_zone,
    deliveryPoint: order.delivery_point,
    requestedArrival: order.requested_arrival,
    needDate: order.need_date,
    lines: lines.map((l) => ({
      materialCode: l.material_code,
      materialName: l.material_name,
      specification: l.specification,
      orderedPacks: l.ordered_packs - l.cancelled_packs,
      packUnit: l.pack_unit,
      unitPriceCents: l.unit_price_cents,
      lineTotalCents: roundHalfUp((l.ordered_packs - l.cancelled_packs) * l.unit_price_cents),
    })),
    freightCents: order.freight_included ? 0 : order.freight_cents,
    totalDeliveredCents: order.total_delivered_cents,
    instructions: order.instructions,
    paymentTerms: order.payment_terms,
  };
}

// ============================================================================
// SILANG FLOOR FINISH SAMPLE PILOT FIXTURE (Exact Mockups 01–04 + PO PDF!)
// ============================================================================

export function buildSilangProcurementPilotFixture() {
  const requestLines: Array<
    Omit<ProcRequestLineRow, 'id' | 'request_id'>
  > = [
    {
      material_code: 'T-01',
      material_name: 'Floor tile',
      specification: '1.44 m² per box · Matching batch',
      pack_unit: 'box',
      full_need_packs: 28,
      stock_packs: 3,
      inbound_packs: 5,
      inbound_expected_date: '2026-12-19',
      requested_packs: 20,
      awarded_packs: 0,
      est_unit_price_cents: 96_000,
      est_total_cents: 1_920_000,
      sort_order: 0,
    },
    {
      material_code: 'A-01',
      material_name: 'Tile adhesive',
      specification: 'Approved A-01 bag specification',
      pack_unit: 'bag',
      full_need_packs: 9,
      stock_packs: 2,
      inbound_packs: 0,
      inbound_expected_date: null,
      requested_packs: 7,
      awarded_packs: 0,
      est_unit_price_cents: 32_000,
      est_total_cents: 224_000,
      sort_order: 1,
    },
    {
      material_code: 'G-01',
      material_name: 'Grout',
      specification: '2 kg per pack · Approved color',
      pack_unit: 'pack',
      full_need_packs: 4,
      stock_packs: 0,
      inbound_packs: 0,
      inbound_expected_date: null,
      requested_packs: 4,
      awarded_packs: 0,
      est_unit_price_cents: 18_000,
      est_total_cents: 72_000,
      sort_order: 2,
    },
  ];

  const offers: Array<Omit<ProcOfferRow, 'id' | 'rfq_id'>> = [
    {
      supplier_id: null,
      supplier_name: 'Supplier A',
      quote_ref: 'Sample quotation A-1102',
      version_no: 1,
      status: 'late',
      valid_until: '2026-12-31',
      promised_arrival: '2026-12-23',
      is_technically_compliant: true,
      has_missing_prices: false,
      goods_subtotal_cents: 2_216_000,
      freight_cents: 90_000,
      freight_included: false,
      discount_cents: 0,
      tax_cents: 0,
      delivered_total_cents: 2_306_000,
      payment_terms: 'COD',
      line_prices: [
        { material_code: 'T-01', material_name: 'Floor tile', specification: '1.44 m² per box · Matching batch', pack_unit: 'box', qty_packs: 20, unit_price_cents: 96_000, line_total_cents: 1_920_000 },
        { material_code: 'A-01', material_name: 'Tile adhesive', specification: 'Approved A-01 bag specification', pack_unit: 'bag', qty_packs: 7, unit_price_cents: 32_000, line_total_cents: 224_000 },
        { material_code: 'G-01', material_name: 'Grout', specification: '2 kg per pack · Approved color', pack_unit: 'pack', qty_packs: 4, unit_price_cents: 18_000, line_total_cents: 72_000 },
      ],
      notes: 'Arrives 2 days after need date.',
    },
    {
      supplier_id: null,
      supplier_name: 'Supplier B',
      quote_ref: 'Sample quotation B-1216',
      version_no: 1,
      status: 'eligible',
      valid_until: '2026-12-31',
      promised_arrival: '2026-12-20',
      is_technically_compliant: true,
      has_missing_prices: false,
      goods_subtotal_cents: 2_261_000,
      freight_cents: 0,
      freight_included: true,
      discount_cents: 0,
      tax_cents: 0,
      delivered_total_cents: 2_261_000,
      payment_terms: '15 days from accepted invoice',
      line_prices: [
        { material_code: 'T-01', material_name: 'Floor tile', specification: '1.44 m² per box · Matching batch', pack_unit: 'box', qty_packs: 20, unit_price_cents: 98_000, line_total_cents: 1_960_000 },
        { material_code: 'A-01', material_name: 'Tile adhesive', specification: 'Approved A-01 bag specification', pack_unit: 'bag', qty_packs: 7, unit_price_cents: 33_000, line_total_cents: 231_000 },
        { material_code: 'G-01', material_name: 'Grout', specification: '2 kg per pack · Approved color', pack_unit: 'pack', qty_packs: 4, unit_price_cents: 17_500, line_total_cents: 70_000 },
      ],
      notes: 'Delivery included. Lowest delivered price arriving on time.',
    },
    {
      supplier_id: null,
      supplier_name: 'Supplier C',
      quote_ref: 'Sample quotation C-0891',
      version_no: 1,
      status: 'eligible',
      valid_until: '2026-12-31',
      promised_arrival: '2026-12-21',
      is_technically_compliant: true,
      has_missing_prices: false,
      goods_subtotal_cents: 2_192_500,
      freight_cents: 95_000,
      freight_included: false,
      discount_cents: 0,
      tax_cents: 0,
      delivered_total_cents: 2_287_500,
      payment_terms: '7 days from delivery',
      line_prices: [
        { material_code: 'T-01', material_name: 'Floor tile', specification: '1.44 m² per box · Matching batch', pack_unit: 'box', qty_packs: 20, unit_price_cents: 95_000, line_total_cents: 1_900_000 },
        { material_code: 'A-01', material_name: 'Tile adhesive', specification: 'Approved A-01 bag specification', pack_unit: 'bag', qty_packs: 7, unit_price_cents: 31_500, line_total_cents: 220_500 },
        { material_code: 'G-01', material_name: 'Grout', specification: '2 kg per pack · Approved color', pack_unit: 'pack', qty_packs: 4, unit_price_cents: 18_000, line_total_cents: 72_000 },
      ],
      notes: 'Lowest goods subtotal, higher delivered total after ₱950 freight.',
    },
  ];

  return {
    needDateIso: '2026-12-21',
    alreadyCoveredCents: 832_000, // ₱8,320
    estimatedTotalCents: 2_216_000, // ₱22,160
    requestLines,
    offers,
  };
}
