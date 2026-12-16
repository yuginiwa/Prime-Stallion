import type { UserRole } from './cashflow';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type QtyPurpose = 'quotation_review' | 'internal_budget' | 'material_planning';

export type QtyRevisionStatus =
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'released'
  | 'superseded';

export type QtyPricingMode =
  | 'preliminary_rate'
  | 'detailed_build_up'
  | 'supply_install_subcontract';

export type QtySellingMethod = 'manual_rate' | 'cost_markup' | 'target_margin';
export type QtySourceBasis = 'assumed' | 'drawn' | 'site_verified' | 'specialist';
export type QtyMeasurementMode = 'rect_area' | 'volume' | 'count' | 'direct';
export type QtyVerificationState = 'unverified' | 'verified' | 'flagged';
export type QtyRequestStatus = 'draft' | 'submitted' | 'approved' | 'converted_to_po' | 'cancelled';

export type QtyMaterialLibraryRow = {
  id: string;
  material_code: string;
  name: string;
  specification: string;
  brand_or_equiv: string;
  trade: string;
  demand_unit: string;
  pack_unit: string;
  pack_content: number;
  is_divisible: boolean;
  min_order_packs: number;
  unit_price_cents: number;
  currency: string;
  supplier_name: string;
  quote_ref: string;
  territory: string;
  delivery_basis: string;
  tax_basis: string;
  lead_time_days: number;
  effective_from: string;
  expires_on: string | null;
  is_sample: boolean;
  is_active: boolean;
};

export type QtyWorkTemplateResourceRule = {
  material_code: string;
  material_name: string;
  consumption_per_unit: number;
  demand_unit: string;
  waste_pct: number;
  waste_included_in_consumption: boolean;
  pack_content: number;
  pack_unit: string;
  price_per_pack_cents: number;
};

export type QtyWorkTemplateRow = {
  id: string;
  template_code: string;
  trade: string;
  title: string;
  work_unit: string;
  measurement_method: string;
  specification: string;
  default_labor_rate_cents: number;
  default_equipment_fixed_cents: number;
  default_selling_rate_cents: number;
  resource_rules: QtyWorkTemplateResourceRule[];
  version_no: number;
  is_active: boolean;
};

export type QtySetRow = {
  id: string;
  ref_no: string;
  title: string;
  project_name: string;
  project_code: string;
  location_zone: string;
  cf_project_id: string | null;
  pm_project_id: string | null;
  source_quotation_id: string | null;
  source_estimate_id: string | null;
  lead_ref: string;
  purpose: QtyPurpose;
  is_pre_contract: boolean;
  is_restricted: boolean;
  current_rev_no: number;
  latest_status: QtyRevisionStatus;
  owner_id: string;
  is_archived: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type QtyRevisionRow = {
  id: string;
  qty_set_id: string;
  revision_no: number;
  version_lock: number;
  status: QtyRevisionStatus;
  need_date: string | null;
  delivery_location: string;
  change_reason: string;
  review_notes: string;
  content_hash: string;
  approved_by: string | null;
  approved_at: string | null;
  released_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type QtyWorkItemRow = {
  id: string;
  revision_id: string;
  qty_set_id: string;
  work_code: string;
  trade: string;
  title: string;
  work_description: string;
  location_label: string;
  work_unit: string;
  pricing_mode: QtyPricingMode;
  is_included_in_parent_package: boolean;
  parent_scope_ref: string;
  preliminary_area_qty: number;
  labor_rate_cents: number;
  equipment_fixed_cents: number;
  subcontract_rate_cents: number;
  selling_method: QtySellingMethod;
  selling_rate_cents: number;
  markup_or_margin_pct: number;
  cost_code: string;
  pm_task_id: string | null;
  measurement_notes: string;
  exclusions_text: string;
  internal_notes: string;
  sort_order: number;
};

export type QtyMeasurementRow = {
  id: string;
  work_item_id: string;
  revision_id: string;
  qty_set_id: string;
  location_name: string;
  element_name: string;
  trade: string;
  drawing_ref: string;
  drawing_rev: string;
  source_basis: QtySourceBasis;
  measurement_mode: QtyMeasurementMode;
  length_m: number;
  width_m: number;
  depth_m: number;
  repeat_count: number;
  deduction_qty: number;
  deduction_basis: 'total' | 'per_unit';
  deduction_already_excluded: boolean;
  direct_qty: number;
  net_qty: number;
  material_spec_code: string;
  batch_group: string;
  verification_state: QtyVerificationState;
  notes: string;
  sort_order: number;
};

export type QtyItemResourceRow = {
  id: string;
  work_item_id: string;
  revision_id: string;
  qty_set_id: string;
  material_code: string;
  material_name: string;
  specification: string;
  consumption_per_unit: number;
  demand_unit: string;
  waste_pct: number;
  waste_included_in_consumption: boolean;
  pack_content: number;
  pack_unit: string;
  is_divisible: boolean;
  min_order_packs: number;
  price_per_pack_cents: number;
  price_missing: boolean;
  price_expires_on: string | null;
  supplier_name: string;
  quote_ref: string;
  batch_group: string;
  requires_batch_isolation: boolean;
  is_disabled_by_subcontract: boolean;
  sort_order: number;
};

export type QtySupplySnapshotRow = {
  id: string;
  qty_set_id: string;
  material_code: string;
  batch_group: string;
  available_stock_packs: number;
  confirmed_inbound_packs: number;
  inbound_expected_date: string | null;
  inbound_po_ref: string;
  prior_issued_packs: number;
  returned_accepted_packs: number;
  damaged_packs: number;
  prior_open_request_packs: number;
  snapshot_is_stale: boolean;
  snapshot_note: string;
  verified_by: string | null;
  snapshot_at: string;
};

export type QtyMaterialRequestRow = {
  id: string;
  qty_set_id: string;
  revision_id: string;
  request_ref: string;
  submission_key: string | null;
  need_date: string;
  delivery_location: string;
  status: QtyRequestStatus;
  total_estimated_cents: number;
  lines_snapshot: Array<{
    materialCode: string;
    materialName: string;
    batchGroup: string;
    packUnit: string;
    fullNeedPacks: number;
    availableStockPacks: number;
    onTimeInboundPacks: number;
    requestPacks: number;
    estimatedCostCents: number;
  }>;
  timing_gap_notes: string;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

export type QtyFileRow = {
  id: string;
  qty_set_id: string;
  file_kind: 'drawing' | 'supplier_quote' | 'site_photo' | 'export';
  title: string;
  storage_path: string;
  file_name: string;
  is_client_visible: boolean;
  uploaded_by: string;
  created_at: string;
};

export const QTY_STATUS_LABELS: Record<QtyRevisionStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  released: 'Released',
  superseded: 'Superseded',
};

export const QTY_PURPOSE_LABELS: Record<QtyPurpose, string> = {
  quotation_review: 'Quotation review',
  internal_budget: 'Internal budget',
  material_planning: 'Material planning',
};

export const QTY_PRICING_MODE_LABELS: Record<QtyPricingMode, string> = {
  preliminary_rate: 'Preliminary area / rate only',
  detailed_build_up: 'Detailed resource build-up',
  supply_install_subcontract: 'Supply-and-install subcontract',
};

// ============================================================================
// PRECISION HELPERS (Half-Up Integer Centavos & Exact Decimals)
// ============================================================================

export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value >= 0 ? Math.floor(value + 0.5 + 1e-9) : Math.ceil(value - 0.5 - 1e-9);
}

export function roundQty(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return roundHalfUp(value * factor) / factor;
}

export function formatRevCode(revNo: number): string {
  return `R${String(Math.max(1, Math.floor(revNo))).padStart(2, '0')}`;
}

export function formatUnitQty(qty: number, unit: string, decimals = 2): string {
  const cleanUnit = unit === 'sqm' ? 'm²' : unit === 'cu_m' ? 'm³' : unit;
  return `${qty.toFixed(decimals)} ${cleanUnit}`;
}

export function pluralizePack(qty: number, packUnit: string): string {
  const u = packUnit.trim().toLowerCase();
  const numStr = Number.isInteger(qty) ? String(qty) : qty.toFixed(2);
  if (Math.abs(qty - 1) < 1e-9) return `${numStr} ${packUnit}`;
  if (u === 'box') return `${numStr} boxes`;
  if (u === 'bag') return `${numStr} bags`;
  if (u === 'pack') return `${numStr} packs`;
  if (u === 'gal') return `${numStr} gals`;
  if (u === 'set') return `${numStr} sets`;
  return `${numStr} ${packUnit}`;
}

// ============================================================================
// STEP 1: MEASUREMENT COMPUTATION & GUARDS (B02, B10)
// ============================================================================

export type MeasurementCalculationResult = {
  valid: boolean;
  grossQty: number;
  totalDeductionQty: number;
  netQty: number;
  formulaLabel: string;
  doubleDeductionBlocked: boolean;
  error?: string;
};

export function evaluateMeasurementInput(params: {
  mode: QtyMeasurementMode;
  lengthM: number;
  widthM: number;
  depthM?: number;
  repeatCount?: number;
  deductionQty?: number;
  deductionBasis?: 'total' | 'per_unit';
  deductionAlreadyExcluded?: boolean;
  directQty?: number;
  parentMeasurementNotes?: string;
}): MeasurementCalculationResult {
  const repeat = params.repeatCount ?? 1;
  const dedInput = params.deductionQty ?? 0;
  const dedBasis = params.deductionBasis ?? 'total';
  const depth = params.depthM ?? 1;

  if (repeat <= 0) {
    return {
      valid: false,
      grossQty: 0,
      totalDeductionQty: 0,
      netQty: 0,
      formulaLabel: 'Invalid repetition count',
      doubleDeductionBlocked: false,
      error: 'Repetition count must be greater than zero.',
    };
  }

  // B10: Prevent deducting an opening a second time when already excluded in notes/flag!
  const notesAlreadyExclude =
    typeof params.parentMeasurementNotes === 'string' &&
    /(?:openings?\s+(?:already\s+)?(?:excluded|deducted)|already\s+net)/i.test(
      params.parentMeasurementNotes,
    );

  if ((params.deductionAlreadyExcluded || notesAlreadyExclude) && dedInput > 0) {
    return {
      valid: false,
      grossQty: 0,
      totalDeductionQty: dedInput,
      netQty: 0,
      formulaLabel: 'Blocked: opening already excluded',
      doubleDeductionBlocked: true,
      error:
        'Opening deduction blocked: measurement notes or row flag indicate openings were already excluded from this run.',
    };
  }

  let gross = 0;
  let formula = '';

  if (params.mode === 'rect_area') {
    gross = params.lengthM * params.widthM * repeat;
    formula =
      repeat === 1
        ? `${params.lengthM.toFixed(2)} × ${params.widthM.toFixed(2)}`
        : `${repeat} × (${params.lengthM.toFixed(2)} × ${params.widthM.toFixed(2)})`;
  } else if (params.mode === 'volume') {
    gross = params.lengthM * params.widthM * depth * repeat;
    formula =
      repeat === 1
        ? `${params.lengthM.toFixed(2)} × ${params.widthM.toFixed(2)} × ${depth.toFixed(2)}`
        : `${repeat} × (${params.lengthM.toFixed(2)} × ${params.widthM.toFixed(2)} × ${depth.toFixed(2)})`;
  } else if (params.mode === 'count') {
    gross = repeat;
    formula = `${repeat} count`;
  } else {
    gross = (params.directQty ?? 0) * repeat;
    formula =
      repeat === 1
        ? `${(params.directQty ?? 0).toFixed(2)}`
        : `${repeat} × ${(params.directQty ?? 0).toFixed(2)}`;
  }

  const totalDeduction = dedBasis === 'per_unit' ? dedInput * repeat : dedInput;
  const net = gross - totalDeduction;

  if (net < -1e-9) {
    return {
      valid: false,
      grossQty: roundQty(gross, 4),
      totalDeductionQty: roundQty(totalDeduction, 4),
      netQty: 0,
      formulaLabel: `${formula} − ${totalDeduction.toFixed(2)}`,
      doubleDeductionBlocked: false,
      error: 'Deductions exceed gross measurement (negative net quantity rejected).',
    };
  }

  const cleanNet = Math.max(0, roundQty(net, 4));
  const fullFormula =
    dedBasis === 'per_unit' && repeat > 1
      ? `${formula} − (${repeat} × ${dedInput.toFixed(2)})`
      : `${formula} − ${totalDeduction.toFixed(2)}`;

  return {
    valid: true,
    grossQty: roundQty(gross, 4),
    totalDeductionQty: roundQty(totalDeduction, 4),
    netQty: cleanNet,
    formulaLabel: fullFormula,
    doubleDeductionBlocked: false,
  };
}

/** Detect duplicate same-location + same-element + same-trade measurement (allows distinct trades on same surface). */
export function findDuplicateMeasurements(
  measurements: Array<Pick<QtyMeasurementRow, 'id' | 'location_name' | 'element_name' | 'trade'>>,
): Array<{ locationName: string; elementName: string; trade: string; ids: string[] }> {
  const buckets = new Map<
    string,
    { locationName: string; elementName: string; trade: string; ids: string[] }
  >();
  for (const m of measurements) {
    const key = [
      m.location_name.trim().toLowerCase(),
      m.element_name.trim().toLowerCase(),
      m.trade.trim().toLowerCase(),
    ].join('|');
    const existing = buckets.get(key);
    if (existing) {
      existing.ids.push(m.id);
    } else {
      buckets.set(key, {
        locationName: m.location_name,
        elementName: m.element_name,
        trade: m.trade,
        ids: [m.id],
      });
    }
  }
  return Array.from(buckets.values()).filter((b) => b.ids.length > 1);
}

// ============================================================================
// STEP 2 & 3: BOM AGGREGATION & INTERNAL/CLIENT BOQ BUILD-UP (B01–B04, B07–B12, B19)
// ============================================================================

export type BomMaterialGroupSummary = {
  groupKey: string;
  materialCode: string;
  materialName: string;
  specification: string;
  batchGroup: string;
  requiresBatchIsolation: boolean;
  demandUnit: string;
  packUnit: string;
  packContent: number;
  isDivisible: boolean;
  minOrderPacks: number;
  pricePerPackCents: number;
  priceMissing: boolean;
  priceExpired: boolean;
  priceExpiresOn: string | null;
  supplierName: string;
  quoteRef: string;
  netSurfaceOrBaseDemand: number; // before cutting/waste allowance
  wasteAllowanceQty: number;
  wastePctDisplay: number;
  adjustedDemand: number; // base + allowance (e.g. 39.60 m²)
  rawPacksExact: number; // e.g. 27.50 boxes
  fullNeedPacks: number; // rounded up indivisible packs (e.g. 28 boxes)
  coveredDemandByPacks: number; // e.g. 40.32 m²
  packagingSurplusDemand: number; // e.g. 0.72 m² (separate from wasteAllowanceQty!)
  totalMaterialCostCents: number; // integer centavos (e.g. ₱26,880)
  sourceWorkCodes: string[];
  allocationsByWorkItemId: Record<string, number>; // reconciled centavos summing to totalMaterialCostCents
  blockers: string[];
};

export type EvaluatedBoqWorkItem = {
  workItem: QtyWorkItemRow;
  measurements: QtyMeasurementRow[];
  installedQty: number; // exact unrounded billed/installed surface (e.g., 36.00 m²)
  materialCostCents: number;
  laborCostCents: number;
  equipmentCostCents: number;
  subcontractCostCents: number;
  directCostCents: number;
  directUnitCostCents: number; // display rate per installed unit
  sellingRateCents: number;
  sellingAmountCents: number;
  internalSpreadCents: number; // selling - direct (kept internal!)
  isComparisonOnly: boolean; // B19: true when included in parent package
  isPreliminaryOnly: boolean; // B01: true when area/rate only
  isSubcontractAllIn: boolean; // B11: supply-and-install subcontract
  blockers: string[];
};

export type QuantityRevisionEvaluation = {
  workItems: EvaluatedBoqWorkItem[];
  bomGroups: BomMaterialGroupSummary[];
  totalMaterialCostCents: number;
  totalLaborCostCents: number;
  totalEquipmentCostCents: number;
  totalSubcontractCostCents: number;
  totalDirectCostCents: number;
  totalSellingAmountCents: number; // sum of all evaluated work items
  addableQuoteSellingCents: number; // excludes B19 already-included parent items!
  internalSpreadCents: number;
  duplicateMeasurements: ReturnType<typeof findDuplicateMeasurements>;
  releaseBlockers: string[];
  canRelease: boolean;
  contentHash: string;
};

/** Deterministic largest-remainder centavo allocation summing exactly to totalCents. */
function allocateCentavosProportionally(
  totalCents: number,
  contributions: Array<{ id: string; weight: number }>,
): Record<string, number> {
  const result: Record<string, number> = {};
  if (contributions.length === 0) return result;
  const totalWeight = contributions.reduce((s, c) => s + Math.max(0, c.weight), 0);
  if (totalWeight <= 0) {
    for (const c of contributions) result[c.id] = 0;
    result[contributions[0].id] = totalCents;
    return result;
  }

  const shares = contributions.map((c, index) => {
    const exact = (totalCents * Math.max(0, c.weight)) / totalWeight;
    const floored = Math.floor(exact);
    return { id: c.id, index, floored, remainder: exact - floored };
  });

  let distributed = shares.reduce((s, x) => s + x.floored, 0);
  let leftover = totalCents - distributed;
  const ranked = [...shares].sort((a, b) =>
    b.remainder !== a.remainder ? b.remainder - a.remainder : a.index - b.index,
  );
  for (let i = 0; i < ranked.length && leftover > 0; i++) {
    ranked[i].floored += 1;
    leftover -= 1;
    distributed += 1;
  }
  for (const s of shares) {
    result[s.id] = (result[s.id] ?? 0) + s.floored;
  }
  return result;
}

function stableShortHash(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(13, '0');
}

export function evaluateQuantityRevision(params: {
  workItems: QtyWorkItemRow[];
  measurements: QtyMeasurementRow[];
  resources: QtyItemResourceRow[];
  todayIso: string;
}): QuantityRevisionEvaluation {
  const { workItems, measurements, resources, todayIso } = params;
  const releaseBlockers: string[] = [];

  const measByItem = new Map<string, QtyMeasurementRow[]>();
  for (const m of measurements) {
    const arr = measByItem.get(m.work_item_id) ?? [];
    arr.push(m);
    measByItem.set(m.work_item_id, arr);
  }

  const duplicateMeasurements = findDuplicateMeasurements(measurements);
  if (duplicateMeasurements.length > 0) {
    releaseBlockers.push(
      `Duplicate measurement detected on ${duplicateMeasurements
        .map((d) => `${d.locationName} (${d.elementName} · ${d.trade})`)
        .join(', ')}.`,
    );
  }

  // First compute installed quantity per work item
  const installedQtyByItemId = new Map<string, number>();
  const itemBlockersMap = new Map<string, string[]>();

  for (const wi of workItems) {
    const itemBlockers: string[] = [];
    const rows = measByItem.get(wi.id) ?? [];

    for (const row of rows) {
      const check = evaluateMeasurementInput({
        mode: row.measurement_mode,
        lengthM: row.length_m,
        widthM: row.width_m,
        depthM: row.depth_m,
        repeatCount: row.repeat_count,
        deductionQty: row.deduction_qty,
        deductionBasis: row.deduction_basis,
        deductionAlreadyExcluded: row.deduction_already_excluded,
        directQty: row.direct_qty,
        parentMeasurementNotes: wi.measurement_notes,
      });
      if (!check.valid && check.error) {
        itemBlockers.push(`${row.location_name}: ${check.error}`);
      }
    }

    const qty =
      wi.pricing_mode === 'preliminary_rate'
        ? Math.max(0, wi.preliminary_area_qty)
        : rows.reduce((sum, r) => sum + Math.max(0, r.net_qty), 0);

    installedQtyByItemId.set(wi.id, roundQty(qty, 4));
    itemBlockersMap.set(wi.id, itemBlockers);
  }

  // Aggregate physical BOM resources across compatible groups (B03, B07, B08, B09, B11, B12)
  type RawGroupAcc = {
    groupKey: string;
    sample: QtyItemResourceRow;
    baseDemand: number;
    allowanceDemand: number;
    adjustedDemand: number;
    workCodes: Set<string>;
    contributions: Array<{ id: string; weight: number }>;
    blockers: string[];
  };

  const workItemMap = new Map(workItems.map((wi) => [wi.id, wi]));
  const bomAcc = new Map<string, RawGroupAcc>();

  for (const res of resources) {
    const wi = workItemMap.get(res.work_item_id);
    if (!wi) continue;

    // B01: Preliminary area/rate only produces ZERO invented detailed material requirements!
    if (wi.pricing_mode === 'preliminary_rate') continue;

    // B11: Supply-and-install subcontract excludes included materials from BOM & purchase totals!
    if (wi.pricing_mode === 'supply_install_subcontract' || res.is_disabled_by_subcontract) continue;

    const itemQty = installedQtyByItemId.get(wi.id) ?? 0;
    const itemBlockers = itemBlockersMap.get(wi.id) ?? [];

    // B08: Reject duplicate waste allowance when already embedded in consumption factor!
    const lineBlockers: string[] = [];
    if (res.waste_included_in_consumption && res.waste_pct > 0) {
      const msg = `${wi.work_code} / ${res.material_code}: Waste (${res.waste_pct}%) rejected because consumption factor already includes the allowance (B08).`;
      lineBlockers.push(msg);
      itemBlockers.push(msg);
    }

    // B09: Unknown / zero pack conversion or missing units blocks release!
    if (!res.pack_content || res.pack_content <= 0 || !res.pack_unit.trim() || !res.demand_unit.trim()) {
      const msg = `${wi.work_code} / ${res.material_code}: Missing or zero pack conversion / unit blocks release (B09).`;
      lineBlockers.push(msg);
      itemBlockers.push(msg);
    }

    // B12: Missing or expired material price flags review & blocks release of new revision!
    const isExpired = Boolean(res.price_expires_on && res.price_expires_on < todayIso);
    if (res.price_missing || isExpired) {
      const msg = res.price_missing
        ? `${res.material_code} (${res.material_name}): Missing supplier price — price review required (B12).`
        : `${res.material_code} (${res.material_name}): Supplier price expired on ${res.price_expires_on} — price review required (B12).`;
      lineBlockers.push(msg);
      itemBlockers.push(msg);
    }

    const baseDemand = itemQty * res.consumption_per_unit;
    const effectiveWastePct = res.waste_included_in_consumption ? 0 : Math.max(0, res.waste_pct);
    const allowance = baseDemand * (effectiveWastePct / 100);
    const adjusted = baseDemand + allowance;

    // B07: Compatible requirements share leftovers unless batch isolation is required!
    const batchKey = res.requires_batch_isolation
      ? res.batch_group.trim().toLowerCase() || res.id
      : 'shared';
    const groupKey = [
      res.material_code.trim().toUpperCase(),
      res.demand_unit.trim().toLowerCase(),
      res.pack_unit.trim().toLowerCase(),
      String(res.pack_content),
      batchKey,
    ].join('|');

    const existing = bomAcc.get(groupKey);
    if (existing) {
      existing.baseDemand += baseDemand;
      existing.allowanceDemand += allowance;
      existing.adjustedDemand += adjusted;
      existing.workCodes.add(wi.work_code);
      existing.contributions.push({ id: wi.id, weight: adjusted });
      existing.blockers.push(...lineBlockers);
    } else {
      bomAcc.set(groupKey, {
        groupKey,
        sample: res,
        baseDemand,
        allowanceDemand: allowance,
        adjustedDemand: adjusted,
        workCodes: new Set([wi.work_code]),
        contributions: [{ id: wi.id, weight: adjusted }],
        blockers: [...lineBlockers],
      });
    }
  }

  const bomGroups: BomMaterialGroupSummary[] = [];
  const materialCostByWorkItem = new Map<string, number>();

  for (const acc of bomAcc.values()) {
    const r = acc.sample;
    const validPack = r.pack_content > 0;
    const rawPacksExact = validPack ? acc.adjustedDemand / r.pack_content : 0;
    const fullNeedPacks = !validPack
      ? 0
      : r.is_divisible
        ? roundQty(rawPacksExact, 2)
        : Math.ceil(rawPacksExact - 1e-9);
    const coveredDemandByPacks = validPack ? roundQty(fullNeedPacks * r.pack_content, 4) : 0;
    const packagingSurplusDemand = validPack
      ? Math.max(0, roundQty(coveredDemandByPacks - acc.adjustedDemand, 4))
      : 0;
    const totalMaterialCostCents = r.price_missing
      ? 0
      : roundHalfUp(fullNeedPacks * r.price_per_pack_cents);

    const allocations = allocateCentavosProportionally(totalMaterialCostCents, acc.contributions);
    for (const [wiId, cents] of Object.entries(allocations)) {
      materialCostByWorkItem.set(wiId, (materialCostByWorkItem.get(wiId) ?? 0) + cents);
    }

    const isExpired = Boolean(r.price_expires_on && r.price_expires_on < todayIso);
    const uniqueBlockers = Array.from(new Set(acc.blockers));
    releaseBlockers.push(...uniqueBlockers);

    bomGroups.push({
      groupKey: acc.groupKey,
      materialCode: r.material_code,
      materialName: r.material_name,
      specification: r.specification,
      batchGroup: r.requires_batch_isolation ? r.batch_group : 'default',
      requiresBatchIsolation: r.requires_batch_isolation,
      demandUnit: r.demand_unit,
      packUnit: r.pack_unit,
      packContent: r.pack_content,
      isDivisible: r.is_divisible,
      minOrderPacks: r.min_order_packs,
      pricePerPackCents: r.price_per_pack_cents,
      priceMissing: r.price_missing,
      priceExpired: isExpired,
      priceExpiresOn: r.price_expires_on,
      supplierName: r.supplier_name,
      quoteRef: r.quote_ref,
      netSurfaceOrBaseDemand: roundQty(acc.baseDemand, 4),
      wasteAllowanceQty: roundQty(acc.allowanceDemand, 4),
      wastePctDisplay: r.waste_included_in_consumption ? 0 : r.waste_pct,
      adjustedDemand: roundQty(acc.adjustedDemand, 4),
      rawPacksExact: roundQty(rawPacksExact, 4),
      fullNeedPacks,
      coveredDemandByPacks,
      packagingSurplusDemand,
      totalMaterialCostCents,
      sourceWorkCodes: Array.from(acc.workCodes),
      allocationsByWorkItemId: allocations,
      blockers: uniqueBlockers,
    });
  }

  // Evaluate each BOQ Work Item (B01, B04, B11, B19)
  const evaluatedItems: EvaluatedBoqWorkItem[] = [];
  let totalMaterialCostCents = 0;
  let totalLaborCostCents = 0;
  let totalEquipmentCostCents = 0;
  let totalSubcontractCostCents = 0;
  let totalDirectCostCents = 0;
  let totalSellingAmountCents = 0;
  let addableQuoteSellingCents = 0;

  for (const wi of workItems) {
    const installedQty = installedQtyByItemId.get(wi.id) ?? 0;
    const rows = measByItem.get(wi.id) ?? [];
    const blockers = Array.from(new Set(itemBlockersMap.get(wi.id) ?? []));
    releaseBlockers.push(...blockers);

    let materialCostCents = 0;
    let laborCostCents = 0;
    let equipmentCostCents = 0;
    let subcontractCostCents = 0;

    if (wi.pricing_mode === 'detailed_build_up') {
      materialCostCents = materialCostByWorkItem.get(wi.id) ?? 0;
      laborCostCents = roundHalfUp(installedQty * wi.labor_rate_cents);
      equipmentCostCents = wi.equipment_fixed_cents;
    } else if (wi.pricing_mode === 'supply_install_subcontract') {
      // B11: Subcontract all-in disables separate materials/labor/equipment rollup
      subcontractCostCents = roundHalfUp(installedQty * wi.subcontract_rate_cents);
    }

    const directCostCents =
      materialCostCents + laborCostCents + equipmentCostCents + subcontractCostCents;
    const directUnitCostCents =
      installedQty > 0 ? roundHalfUp(directCostCents / installedQty) : 0;

    let sellingAmountCents = 0;
    let sellingRateCents = wi.selling_rate_cents;

    if (wi.selling_method === 'cost_markup' && wi.pricing_mode !== 'preliminary_rate') {
      sellingAmountCents = roundHalfUp(directCostCents * (1 + wi.markup_or_margin_pct / 100));
      sellingRateCents = installedQty > 0 ? roundHalfUp(sellingAmountCents / installedQty) : 0;
    } else if (
      wi.selling_method === 'target_margin' &&
      wi.pricing_mode !== 'preliminary_rate' &&
      wi.markup_or_margin_pct < 100
    ) {
      sellingAmountCents = roundHalfUp(directCostCents / (1 - wi.markup_or_margin_pct / 100));
      sellingRateCents = installedQty > 0 ? roundHalfUp(sellingAmountCents / installedQty) : 0;
    } else {
      sellingAmountCents = roundHalfUp(installedQty * wi.selling_rate_cents);
    }

    const internalSpreadCents = sellingAmountCents - directCostCents;

    totalMaterialCostCents += materialCostCents;
    totalLaborCostCents += laborCostCents;
    totalEquipmentCostCents += equipmentCostCents;
    totalSubcontractCostCents += subcontractCostCents;
    totalDirectCostCents += directCostCents;
    totalSellingAmountCents += sellingAmountCents;
    if (!wi.is_included_in_parent_package) {
      addableQuoteSellingCents += sellingAmountCents;
    }

    evaluatedItems.push({
      workItem: wi,
      measurements: rows,
      installedQty,
      materialCostCents,
      laborCostCents,
      equipmentCostCents,
      subcontractCostCents,
      directCostCents,
      directUnitCostCents,
      sellingRateCents,
      sellingAmountCents,
      internalSpreadCents,
      isComparisonOnly: wi.is_included_in_parent_package,
      isPreliminaryOnly: wi.pricing_mode === 'preliminary_rate',
      isSubcontractAllIn: wi.pricing_mode === 'supply_install_subcontract',
      blockers,
    });
  }

  const dedupedBlockers = Array.from(new Set(releaseBlockers));
  const hashPayload = JSON.stringify({
    items: evaluatedItems.map((i) => ({
      code: i.workItem.work_code,
      qty: i.installedQty,
      direct: i.directCostCents,
      sell: i.sellingAmountCents,
    })),
    bom: bomGroups.map((b) => ({
      code: b.materialCode,
      packs: b.fullNeedPacks,
      cost: b.totalMaterialCostCents,
    })),
  });

  return {
    workItems: evaluatedItems,
    bomGroups,
    totalMaterialCostCents,
    totalLaborCostCents,
    totalEquipmentCostCents,
    totalSubcontractCostCents,
    totalDirectCostCents,
    totalSellingAmountCents,
    addableQuoteSellingCents,
    internalSpreadCents: totalSellingAmountCents - totalDirectCostCents,
    duplicateMeasurements,
    releaseBlockers: dedupedBlockers,
    canRelease: dedupedBlockers.length === 0,
    contentHash: stableShortHash(hashPayload),
  };
}

// ============================================================================
// STEP 4: SUPPLY NETTING & MATERIAL REQUEST CALCULATION (B05, B06, B14, B15)
// ============================================================================

export type NettedMaterialRequestLine = {
  materialCode: string;
  materialName: string;
  batchGroup: string;
  packUnit: string;
  pricePerPackCents: number;
  fullNeedPacks: number;
  netIssuedPacks: number;
  remainingNeedAfterIssuesPacks: number;
  availableStockPacks: number;
  onTimeInboundPacks: number;
  lateInboundPacks: number;
  inboundExpectedDate: string | null;
  inboundPoRef: string;
  priorOpenRequestPacks: number;
  coveredPacks: number;
  uncoveredPacks: number;
  requestPacks: number;
  minOrderExcessPacks: number;
  fullMaterialCostCents: number;
  coveredSupplyCents: number;
  estimatedRequestCostCents: number;
  timingGapPacks: number;
  timingGapWarning: string | null;
  stockCheckRequired: boolean;
};

export type SupplyNettingSummary = {
  lines: NettedMaterialRequestLine[];
  fullMaterialCostCents: number;
  supplyCoveredCents: number;
  newPurchaseNeedCents: number;
  timingGaps: Array<{
    materialCode: string;
    materialName: string;
    latePacks: number;
    expectedDate: string;
    potentialNeedPacks: number;
    warning: string;
  }>;
  stockCheckRequired: boolean;
};

export function computeSupplyNetting(params: {
  bomGroups: BomMaterialGroupSummary[];
  snapshots: QtySupplySnapshotRow[];
  needDateIso: string;
}): SupplyNettingSummary {
  const { bomGroups, snapshots, needDateIso } = params;
  const snapMap = new Map<string, QtySupplySnapshotRow>();
  for (const s of snapshots) {
    snapMap.set(`${s.material_code.trim().toUpperCase()}|${s.batch_group.trim().toLowerCase() || 'default'}`, s);
  }

  const lines: NettedMaterialRequestLine[] = [];
  const timingGaps: SupplyNettingSummary['timingGaps'] = [];
  let fullMaterialCostCents = 0;
  let supplyCoveredCents = 0;
  let newPurchaseNeedCents = 0;
  let anyStockCheckRequired = false;

  for (const bom of bomGroups) {
    const key = `${bom.materialCode.trim().toUpperCase()}|${bom.batchGroup.trim().toLowerCase() || 'default'}`;
    const snap =
      snapMap.get(key) ??
      snapMap.get(`${bom.materialCode.trim().toUpperCase()}|default`) ??
      null;

    const netIssuedPacks = snap
      ? Math.max(0, roundQty(snap.prior_issued_packs - snap.returned_accepted_packs, 2))
      : 0;
    const remainingNeedAfterIssuesPacks = Math.max(
      0,
      roundQty(bom.fullNeedPacks - netIssuedPacks, 2),
    );

    const availableStockPacks = snap ? Math.max(0, snap.available_stock_packs) : 0;
    const totalInbound = snap ? Math.max(0, snap.confirmed_inbound_packs) : 0;
    const expectedDate = snap?.inbound_expected_date ?? null;
    const isInboundLate = Boolean(
      totalInbound > 0 && expectedDate && needDateIso && expectedDate > needDateIso,
    );

    const onTimeInboundPacks = isInboundLate ? 0 : totalInbound;
    const lateInboundPacks = isInboundLate ? totalInbound : 0;
    const priorOpenRequestPacks = snap ? Math.max(0, snap.prior_open_request_packs) : 0;
    const stockCheckRequired = Boolean(snap?.snapshot_is_stale);
    if (stockCheckRequired) anyStockCheckRequired = true;

    const eligibleSupplyPacks =
      availableStockPacks + onTimeInboundPacks + priorOpenRequestPacks;
    const coveredPacks = Math.min(remainingNeedAfterIssuesPacks, eligibleSupplyPacks);
    const uncoveredRaw = Math.max(0, remainingNeedAfterIssuesPacks - eligibleSupplyPacks);
    const uncoveredPacks = bom.isDivisible
      ? roundQty(uncoveredRaw, 2)
      : Math.ceil(uncoveredRaw - 1e-9);

    const requestPacks =
      uncoveredPacks > 0 && bom.minOrderPacks > 0
        ? Math.max(uncoveredPacks, bom.minOrderPacks)
        : uncoveredPacks;
    const minOrderExcessPacks = Math.max(0, roundQty(requestPacks - uncoveredPacks, 2));

    const lineFullCost = bom.totalMaterialCostCents;
    const lineCoveredCost = roundHalfUp((coveredPacks + netIssuedPacks) * bom.pricePerPackCents);
    const lineRequestCost = roundHalfUp(requestPacks * bom.pricePerPackCents);

    fullMaterialCostCents += lineFullCost;
    supplyCoveredCents += Math.min(lineFullCost, lineCoveredCost);
    newPurchaseNeedCents += lineRequestCost;

    let timingGapWarning: string | null = null;
    if (lateInboundPacks > 0 && expectedDate) {
      timingGapWarning = `Confirmed delivery of ${pluralizePack(lateInboundPacks, bom.packUnit)} arrives ${expectedDate} (past required ${needDateIso}). Site needs ${pluralizePack(requestPacks, bom.packUnit)} if shipment misses cutoff — expedite or confirm original order before releasing a replacement.`;
      timingGaps.push({
        materialCode: bom.materialCode,
        materialName: bom.materialName,
        latePacks: lateInboundPacks,
        expectedDate,
        potentialNeedPacks: requestPacks,
        warning: timingGapWarning,
      });
    }

    lines.push({
      materialCode: bom.materialCode,
      materialName: bom.materialName,
      batchGroup: bom.batchGroup,
      packUnit: bom.packUnit,
      pricePerPackCents: bom.pricePerPackCents,
      fullNeedPacks: bom.fullNeedPacks,
      netIssuedPacks,
      remainingNeedAfterIssuesPacks,
      availableStockPacks,
      onTimeInboundPacks,
      lateInboundPacks,
      inboundExpectedDate: expectedDate,
      inboundPoRef: snap?.inbound_po_ref ?? '',
      priorOpenRequestPacks,
      coveredPacks,
      uncoveredPacks,
      requestPacks,
      minOrderExcessPacks,
      fullMaterialCostCents: lineFullCost,
      coveredSupplyCents: Math.min(lineFullCost, lineCoveredCost),
      estimatedRequestCostCents: lineRequestCost,
      timingGapPacks: lateInboundPacks,
      timingGapWarning,
      stockCheckRequired,
    });
  }

  return {
    lines,
    fullMaterialCostCents,
    supplyCoveredCents,
    newPurchaseNeedCents,
    timingGaps,
    stockCheckRequired: anyStockCheckRequired,
  };
}

// ============================================================================
// REVISION COMPARISON R01 vs R02 & INCREMENTAL DEMAND (B13, B14, B20)
// ============================================================================

export type RevisionComparisonDiff = {
  materialDiffs: Array<{
    materialCode: string;
    materialName: string;
    packUnit: string;
    r1Packs: number;
    r2Packs: number;
    deltaPacks: number;
    deltaCostCents: number;
  }>;
  workDiffs: Array<{
    workCode: string;
    title: string;
    unit: string;
    r1Qty: number;
    r2Qty: number;
    deltaQty: number;
    r1DirectCents: number;
    r2DirectCents: number;
    deltaDirectCents: number;
    r1SellingCents: number;
    r2SellingCents: number;
    deltaSellingCents: number;
  }>;
  deltaMaterialCostCents: number;
  deltaLaborCostCents: number;
  deltaDirectCostCents: number;
  deltaSellingAmountCents: number;
  incrementalUncoveredMaterialCents: number; // positive additions only (B14)
};

export function compareQuantityRevisions(
  prevEval: QuantityRevisionEvaluation,
  nextEval: QuantityRevisionEvaluation,
): RevisionComparisonDiff {
  const prevBom = new Map(prevEval.bomGroups.map((b) => [b.groupKey, b]));
  const nextBom = new Map(nextEval.bomGroups.map((b) => [b.groupKey, b]));
  const allBomKeys = Array.from(new Set([...prevBom.keys(), ...nextBom.keys()]));

  const materialDiffs: RevisionComparisonDiff['materialDiffs'] = [];
  let incrementalUncoveredMaterialCents = 0;

  for (const key of allBomKeys) {
    const b1 = prevBom.get(key);
    const b2 = nextBom.get(key);
    const r1Packs = b1?.fullNeedPacks ?? 0;
    const r2Packs = b2?.fullNeedPacks ?? 0;
    const deltaPacks = roundQty(r2Packs - r1Packs, 2);
    const unitPrice = b2?.pricePerPackCents ?? b1?.pricePerPackCents ?? 0;
    const deltaCostCents = (b2?.totalMaterialCostCents ?? 0) - (b1?.totalMaterialCostCents ?? 0);
    if (deltaPacks > 0) {
      incrementalUncoveredMaterialCents += roundHalfUp(deltaPacks * unitPrice);
    }
    materialDiffs.push({
      materialCode: b2?.materialCode ?? b1?.materialCode ?? '',
      materialName: b2?.materialName ?? b1?.materialName ?? '',
      packUnit: b2?.packUnit ?? b1?.packUnit ?? 'pack',
      r1Packs,
      r2Packs,
      deltaPacks,
      deltaCostCents,
    });
  }

  const prevWork = new Map(prevEval.workItems.map((w) => [w.workItem.work_code, w]));
  const nextWork = new Map(nextEval.workItems.map((w) => [w.workItem.work_code, w]));
  const allWorkCodes = Array.from(new Set([...prevWork.keys(), ...nextWork.keys()]));

  const workDiffs = allWorkCodes.map((code) => {
    const w1 = prevWork.get(code);
    const w2 = nextWork.get(code);
    return {
      workCode: code,
      title: w2?.workItem.title ?? w1?.workItem.title ?? code,
      unit: w2?.workItem.work_unit ?? w1?.workItem.work_unit ?? 'sqm',
      r1Qty: w1?.installedQty ?? 0,
      r2Qty: w2?.installedQty ?? 0,
      deltaQty: roundQty((w2?.installedQty ?? 0) - (w1?.installedQty ?? 0), 2),
      r1DirectCents: w1?.directCostCents ?? 0,
      r2DirectCents: w2?.directCostCents ?? 0,
      deltaDirectCents: (w2?.directCostCents ?? 0) - (w1?.directCostCents ?? 0),
      r1SellingCents: w1?.sellingAmountCents ?? 0,
      r2SellingCents: w2?.sellingAmountCents ?? 0,
      deltaSellingCents: (w2?.sellingAmountCents ?? 0) - (w1?.sellingAmountCents ?? 0),
    };
  });

  return {
    materialDiffs,
    workDiffs,
    deltaMaterialCostCents: nextEval.totalMaterialCostCents - prevEval.totalMaterialCostCents,
    deltaLaborCostCents: nextEval.totalLaborCostCents - prevEval.totalLaborCostCents,
    deltaDirectCostCents: nextEval.totalDirectCostCents - prevEval.totalDirectCostCents,
    deltaSellingAmountCents: nextEval.totalSellingAmountCents - prevEval.totalSellingAmountCents,
    incrementalUncoveredMaterialCents,
  };
}

// ============================================================================
// ACCESS CONTROL, CLIENT-SAFE BOQ ALLOWLIST & POST-CONTRACT CHANGE GUARD (B17, B20)
// ============================================================================

export function canAccessQuantitySet(
  role: UserRole,
  userId: string,
  qtySet: Pick<QtySetRow, 'owner_id' | 'created_by' | 'is_restricted'>,
  hasPmProjectAccess = false,
): boolean {
  if (role === 'admin') return true;
  if (qtySet.owner_id === userId || qtySet.created_by === userId) return true;
  if (hasPmProjectAccess) return true;
  return !qtySet.is_restricted;
}

export type ClientSafeBoqExport = {
  refNo: string;
  revisionCode: string;
  projectName: string;
  projectCode: string;
  locationZone: string;
  issuedDateIso: string;
  lines: Array<{
    workCode: string;
    trade: string;
    title: string;
    description: string;
    locationLabel: string;
    installedQty: number;
    unit: string;
    sellingRateCents: number;
    sellingAmountCents: number;
    isIncludedInParentPackage: boolean;
    parentScopeRef: string;
    exclusionsText: string;
  }>;
  totalClientSellingCents: number;
};

/** B17: Strict client BOQ allowlist — strips direct cost, material/labor/equipment costs, supplier rates, margins & internal notes! */
export function buildClientSafeBoqExport(params: {
  qtySet: Pick<QtySetRow, 'ref_no' | 'project_name' | 'project_code' | 'location_zone'>;
  revisionNo: number;
  evaluation: QuantityRevisionEvaluation;
  issuedDateIso: string;
}): ClientSafeBoqExport {
  return {
    refNo: params.qtySet.ref_no,
    revisionCode: formatRevCode(params.revisionNo),
    projectName: params.qtySet.project_name || params.qtySet.ref_no,
    projectCode: params.qtySet.project_code,
    locationZone: params.qtySet.location_zone,
    issuedDateIso: params.issuedDateIso,
    lines: params.evaluation.workItems.map((item) => ({
      workCode: item.workItem.work_code,
      trade: item.workItem.trade,
      title: item.workItem.title,
      description: item.workItem.work_description,
      locationLabel: item.workItem.location_label,
      installedQty: item.installedQty,
      unit: item.workItem.work_unit,
      sellingRateCents: item.sellingRateCents,
      sellingAmountCents: item.sellingAmountCents,
      isIncludedInParentPackage: item.workItem.is_included_in_parent_package,
      parentScopeRef: item.workItem.parent_scope_ref,
      exclusionsText: item.workItem.exclusions_text,
    })),
    totalClientSellingCents: params.evaluation.addableQuoteSellingCents,
  };
}

/** B20: Post-contract revision routes scope/commercial changes to change-order approval instead of altering signed value directly. */
export function determineScopeChangeRouting(params: {
  isPreContract: boolean;
  previousStatus: QtyRevisionStatus;
  deltaSellingCents: number;
}): {
  requiresNewRevision: boolean;
  targetChannel: 'quotation_revision' | 'change_order_approval' | 'draft_edit';
  message: string;
} {
  const wasApprovedOrReleased =
    params.previousStatus === 'approved' || params.previousStatus === 'released';
  if (!wasApprovedOrReleased) {
    return {
      requiresNewRevision: false,
      targetChannel: 'draft_edit',
      message: 'Editable draft — update measurements and submit for review.',
    };
  }
  if (params.isPreContract) {
    return {
      requiresNewRevision: true,
      targetChannel: 'quotation_revision',
      message:
        'Pre-contract approved takeoff: create a new revision and send commercial differences to a new Quotation Revision.',
    };
  }
  return {
    requiresNewRevision: true,
    targetChannel: 'change_order_approval',
    message:
      'Signed contract active: preserve original approved revision and route scope/price changes through Project Change Order approval.',
  };
}

// ============================================================================
// SILANG FLOOR FINISH SAMPLE PILOT FIXTURE (Exact Mockups 01–04 Data!)
// ============================================================================

export function buildSilangFloorFinishPilotFixture(): {
  workItem: QtyWorkItemRow;
  measurements: QtyMeasurementRow[];
  resources: QtyItemResourceRow[];
  snapshots: QtySupplySnapshotRow[];
  needDateIso: string;
} {
  const workItem: QtyWorkItemRow = {
    id: 'wi-fin-01',
    revision_id: 'rev-r01',
    qty_set_id: 'set-silang',
    work_code: 'FIN-01',
    trade: 'Floor Finishes',
    title: 'Supply and install floor tiles',
    work_description: 'Supply and install floor tiles in the living and dining areas.',
    location_label: 'Ground floor · Living and dining areas',
    work_unit: 'sqm',
    pricing_mode: 'detailed_build_up',
    is_included_in_parent_package: false,
    parent_scope_ref: 'House package',
    preliminary_area_qty: 0,
    labor_rate_cents: 35_000, // ₱350/m²
    equipment_fixed_cents: 120_000, // ₱1,200 fixed
    subcontract_rate_cents: 0,
    selling_method: 'manual_rate',
    selling_rate_cents: 150_000, // ₱1,500/m²
    markup_or_margin_pct: 0,
    cost_code: '09-FINISHES',
    pm_task_id: null,
    measurement_notes:
      'Two rooms use the same tile specification and compatible batch. Apply 10% cutting allowance to tile demand only; keep installed area at 36 m² for labor and client pricing.',
    exclusions_text: 'Skirting and floor leveling screeds excluded unless specified separately.',
    internal_notes: 'INTERNAL_COST_NOTES_DO_NOT_LEAK_SAMPLE_MARGIN_9720',
    sort_order: 0,
  };

  const measurements: QtyMeasurementRow[] = [
    {
      id: 'm-living',
      work_item_id: 'wi-fin-01',
      revision_id: 'rev-r01',
      qty_set_id: 'set-silang',
      location_name: 'Living area',
      element_name: 'Floor surface',
      trade: 'Floor Finishes',
      drawing_ref: 'A-03 · Floor finish plan · Rev 01',
      drawing_rev: 'Rev 01',
      source_basis: 'drawn',
      measurement_mode: 'rect_area',
      length_m: 6,
      width_m: 4,
      depth_m: 1,
      repeat_count: 1,
      deduction_qty: 0,
      deduction_basis: 'total',
      deduction_already_excluded: false,
      direct_qty: 0,
      net_qty: 24,
      material_spec_code: 'T-01',
      batch_group: 'default',
      verification_state: 'verified',
      notes: '',
      sort_order: 0,
    },
    {
      id: 'm-dining',
      work_item_id: 'wi-fin-01',
      revision_id: 'rev-r01',
      qty_set_id: 'set-silang',
      location_name: 'Dining area',
      element_name: 'Floor surface',
      trade: 'Floor Finishes',
      drawing_ref: 'A-03 · Floor finish plan · Rev 01',
      drawing_rev: 'Rev 01',
      source_basis: 'drawn',
      measurement_mode: 'rect_area',
      length_m: 4,
      width_m: 3,
      depth_m: 1,
      repeat_count: 1,
      deduction_qty: 0,
      deduction_basis: 'total',
      deduction_already_excluded: false,
      direct_qty: 0,
      net_qty: 12,
      material_spec_code: 'T-01',
      batch_group: 'default',
      verification_state: 'verified',
      notes: '',
      sort_order: 1,
    },
  ];

  const resources: QtyItemResourceRow[] = [
    {
      id: 'res-t01',
      work_item_id: 'wi-fin-01',
      revision_id: 'rev-r01',
      qty_set_id: 'set-silang',
      material_code: 'T-01',
      material_name: 'Floor tile',
      specification: '60×60 cm porcelain floor tile (1.44 m²/box)',
      consumption_per_unit: 1,
      demand_unit: 'sqm',
      waste_pct: 10,
      waste_included_in_consumption: false,
      pack_content: 1.44,
      pack_unit: 'box',
      is_divisible: false,
      min_order_packs: 1,
      price_per_pack_cents: 96_000, // ₱960/box
      price_missing: false,
      price_expires_on: '2027-06-30',
      supplier_name: 'Sample Tile Depot Cavite',
      quote_ref: 'SQ-2026-T01',
      batch_group: 'default',
      requires_batch_isolation: false,
      is_disabled_by_subcontract: false,
      sort_order: 0,
    },
    {
      id: 'res-a01',
      work_item_id: 'wi-fin-01',
      revision_id: 'rev-r01',
      qty_set_id: 'set-silang',
      material_code: 'A-01',
      material_name: 'Adhesive',
      specification: '25 kg polymer-modified tile adhesive',
      consumption_per_unit: 0.25,
      demand_unit: 'bag',
      waste_pct: 0,
      waste_included_in_consumption: false,
      pack_content: 1,
      pack_unit: 'bag',
      is_divisible: false,
      min_order_packs: 1,
      price_per_pack_cents: 32_000, // ₱320/bag
      price_missing: false,
      price_expires_on: '2027-06-30',
      supplier_name: 'Sample Builders Supply',
      quote_ref: 'SQ-2026-A01',
      batch_group: 'default',
      requires_batch_isolation: false,
      is_disabled_by_subcontract: false,
      sort_order: 1,
    },
    {
      id: 'res-g01',
      work_item_id: 'wi-fin-01',
      revision_id: 'rev-r01',
      qty_set_id: 'set-silang',
      material_code: 'G-01',
      material_name: 'Grout',
      specification: '2 kg sanded grout pack',
      consumption_per_unit: 0.2,
      demand_unit: 'kg',
      waste_pct: 0,
      waste_included_in_consumption: false,
      pack_content: 2,
      pack_unit: 'pack',
      is_divisible: false,
      min_order_packs: 1,
      price_per_pack_cents: 18_000, // ₱180/pack
      price_missing: false,
      price_expires_on: '2027-06-30',
      supplier_name: 'Sample Builders Supply',
      quote_ref: 'SQ-2026-G01',
      batch_group: 'default',
      requires_batch_isolation: false,
      is_disabled_by_subcontract: false,
      sort_order: 2,
    },
  ];

  const snapshots: QtySupplySnapshotRow[] = [
    {
      id: 'snap-t01',
      qty_set_id: 'set-silang',
      material_code: 'T-01',
      batch_group: 'default',
      available_stock_packs: 3,
      confirmed_inbound_packs: 5,
      inbound_expected_date: '2026-12-19',
      inbound_po_ref: 'PO-2026-088',
      prior_issued_packs: 0,
      returned_accepted_packs: 0,
      damaged_packs: 0,
      prior_open_request_packs: 0,
      snapshot_is_stale: false,
      snapshot_note: 'Verified unopened packs at Silang bodega',
      verified_by: null,
      snapshot_at: '2026-12-16T00:00:00Z',
    },
    {
      id: 'snap-a01',
      qty_set_id: 'set-silang',
      material_code: 'A-01',
      batch_group: 'default',
      available_stock_packs: 2,
      confirmed_inbound_packs: 0,
      inbound_expected_date: null,
      inbound_po_ref: '',
      prior_issued_packs: 0,
      returned_accepted_packs: 0,
      damaged_packs: 0,
      prior_open_request_packs: 0,
      snapshot_is_stale: false,
      snapshot_note: '',
      verified_by: null,
      snapshot_at: '2026-12-16T00:00:00Z',
    },
    {
      id: 'snap-g01',
      qty_set_id: 'set-silang',
      material_code: 'G-01',
      batch_group: 'default',
      available_stock_packs: 0,
      confirmed_inbound_packs: 0,
      inbound_expected_date: null,
      inbound_po_ref: '',
      prior_issued_packs: 0,
      returned_accepted_packs: 0,
      damaged_packs: 0,
      prior_open_request_packs: 0,
      snapshot_is_stale: false,
      snapshot_note: '',
      verified_by: null,
      snapshot_at: '2026-12-16T00:00:00Z',
    },
  ];

  return {
    workItem,
    measurements,
    resources,
    snapshots,
    needDateIso: '2026-12-21',
  };
}
