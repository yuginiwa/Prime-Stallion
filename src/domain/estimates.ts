import { z } from 'zod';
import { formatPhp, formatPhpCompact, type UserRole } from './cashflow';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type EstimateProjectType =
  | 'residential_new'
  | 'apartment'
  | 'renovation'
  | 'commercial_fitout'
  | 'fence_gates'
  | 'roof_deck'
  | 'external_works';

export type EstimatePackage = 'bare' | 'standard' | 'elegant' | 'custom';

export type EstimateSpaceType =
  | 'enclosed'
  | 'terrace'
  | 'balcony'
  | 'carport'
  | 'roof_deck'
  | 'common_area'
  | 'fence_run'
  | 'gate'
  | 'other';

export type EstimateUnit = 'sqm' | 'lm' | 'lot' | 'unit';
export type RateVersionStatus = 'inactive_example' | 'approved' | 'retired';
export type CoverageState =
  | 'included'
  | 'priced_extra'
  | 'provisional_allowance'
  | 'excluded'
  | 'needs_pricing';
export type AreaSource =
  | 'client_statement'
  | 'sketch'
  | 'dated_plan'
  | 'assumed_discussion';
export type EstimationMode =
  | 'known_area'
  | 'budget_first'
  | 'lot_only'
  | 'finish_comparison'
  | 'mixed_scope'
  | 'alternative';
export type EstimateStatus =
  | 'draft'
  | 'in_review'
  | 'changes_requested'
  | 'approved'
  | 'issued'
  | 'superseded'
  | 'expired'
  | 'closed_won'
  | 'closed_lost'
  | 'on_hold';
export type LineKind = 'area' | 'extra' | 'allowance' | 'scope_item';

export type FinishSpecRow = {
  trade: string;
  spec: string;
};

export type RateVersionRow = {
  id: string;
  code: string;
  package_name: EstimatePackage;
  display_name: string;
  project_type: EstimateProjectType;
  space_type: EstimateSpaceType;
  unit: EstimateUnit;
  province: string;
  municipality: string | null;
  rate_cents: number;
  tax_inclusive: boolean;
  tax_policy_note: string;
  spec_rows: FinishSpecRow[];
  effective_from: string;
  effective_to: string | null;
  version_no: number;
  status: RateVersionStatus;
  notes: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

export type EstimateRow = {
  id: string;
  estimate_no: string;
  owner_id: string;
  lead_ref: string;
  client_name: string;
  client_contact: string;
  client_email: string;
  project_name: string;
  project_type: EstimateProjectType;
  municipality: string;
  province: string;
  is_sample_calc: boolean;
  is_restricted: boolean;
  lot_area_sqm: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  target_start: string;
  site_notes: string;
  next_action: string;
  next_action_due: string | null;
  current_revision_no: number;
  latest_status: EstimateStatus;
  quotation_handoff_ref: string | null;
  quotation_handoff_at: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type EstimateRevisionRow = {
  id: string;
  estimate_id: string;
  revision_no: number;
  parent_revision_id: string | null;
  version_lock: number;
  status: Exclude<EstimateStatus, 'closed_won' | 'closed_lost' | 'on_hold'>;
  submission_key: string | null;
  client_budget_cents: number | null;
  budget_includes_extras: boolean;
  area_source: AreaSource;
  declared_total_sqm: number | null;
  assumptions: string;
  internal_notes: string;
  tax_wording: string;
  selected_scenario_id: string | null;
  reviewer_id: string | null;
  review_notes: string;
  reviewed_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  valid_until: string | null;
  change_reason: string;
  is_partial_release: boolean;
  partial_release_approved_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type EstimateScenarioRow = {
  id: string;
  revision_id: string;
  label: string;
  mode: EstimationMode;
  package_name: EstimatePackage;
  pricing_date: string;
  total_area_sqm: number;
  footprint_sqm: number | null;
  building_subtotal_cents: number;
  extras_subtotal_cents: number;
  allowances_subtotal_cents: number;
  adjustments_cents: number;
  discounts_cents: number;
  tax_cents: number;
  preliminary_total_cents: number;
  budget_diff_cents: number | null;
  is_complete: boolean;
  uses_sample_rates: boolean;
  needs_rate_review: boolean;
  warnings: string[];
  sort_order: number;
  created_at: string;
};

export type EstimateScenarioLineRow = {
  id: string;
  scenario_id: string;
  line_kind: LineKind;
  level_label: string;
  space_type: EstimateSpaceType;
  description: string;
  quantity: number;
  unit: EstimateUnit;
  length_m: number | null;
  width_m: number | null;
  unit_count: number | null;
  deduction_qty: number;
  measurement_source: AreaSource;
  coverage_state: CoverageState;
  parent_line_ref: string;
  rate_version_id: string | null;
  rate_snapshot_cents: number | null;
  rate_label_snapshot: string;
  line_total_cents: number;
  supplied_by: string;
  note: string;
  sort_order: number;
};

export type EstimateEventRow = {
  id: number;
  estimate_id: string;
  revision_id: string | null;
  action: string;
  actor_id: string | null;
  channel: string;
  recipient: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type EstimateFileRow = {
  id: string;
  estimate_id: string;
  revision_id: string | null;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
};

export const PROJECT_TYPE_META: Record<
  EstimateProjectType,
  { label: string; residentialFirst: boolean; routingNote: string }
> = {
  residential_new: {
    label: 'New Residential Build (Bungalow / Multi-Storey)',
    residentialFirst: true,
    routingNote: 'Approved residential package path.',
  },
  apartment: {
    label: 'Apartment / Multi-Unit',
    residentialFirst: false,
    routingNote: 'Price typical units × count plus common areas once; estimator review advised.',
  },
  renovation: {
    label: 'Renovation / Extension',
    residentialFirst: false,
    routingNote: 'Requires existing-condition verification by an estimator before pricing.',
  },
  commercial_fitout: {
    label: 'Commercial Fit-Out',
    residentialFirst: false,
    routingNote: 'Requires dedicated fit-out package or itemized scope review.',
  },
  fence_gates: {
    label: 'Fence & Gates',
    residentialFirst: false,
    routingNote: 'Measured fence run (less gate openings) plus unit gate pricing.',
  },
  roof_deck: {
    label: 'Roof Deck / Rooftop',
    residentialFirst: false,
    routingNote: 'Confirm slab-only vs finished deck vs enclosed rooms.',
  },
  external_works: {
    label: 'Pool, Gazebo & External Works',
    residentialFirst: false,
    routingNote: 'Use approved measured prices, supplier figures, or provisional allowances.',
  },
};

export const PACKAGE_LABELS: Record<EstimatePackage, string> = {
  bare: 'Bare Finish',
  standard: 'Standard Finish',
  elegant: 'Elegant Finish',
  custom: 'Custom / Measured',
};

export const SPACE_TYPE_LABELS: Record<EstimateSpaceType, string> = {
  enclosed: 'Enclosed Floor Area',
  terrace: 'Terrace / Lanai',
  balcony: 'Balcony',
  carport: 'Carport / Garage',
  roof_deck: 'Roof Deck',
  common_area: 'Common Area / Hallway',
  fence_run: 'Perimeter Fence Run',
  gate: 'Gate',
  other: 'Other Space',
};

export const COVERAGE_STATE_LABELS: Record<CoverageState, string> = {
  included: 'Included in base rate',
  priced_extra: 'Priced extra',
  provisional_allowance: 'Provisional allowance',
  excluded: 'Excluded (owner supplied)',
  needs_pricing: 'Needs pricing (pending)',
};

export const AREA_SOURCE_LABELS: Record<AreaSource, string> = {
  client_statement: 'Client statement',
  sketch: 'Preliminary sketch',
  dated_plan: 'Dated architectural plan',
  assumed_discussion: 'Assumed for discussion only',
};

export const ESTIMATE_STATUS_LABELS: Record<EstimateStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  issued: 'Issued',
  superseded: 'Superseded',
  expired: 'Expired',
  closed_won: 'Proceed to contract',
  closed_lost: 'Closed / Lost',
  on_hold: 'On hold',
};

export const SCOPE_PROMPT_CHECKLIST = [
  { key: 'design_plans', label: 'Architectural, structural & MEP plans', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'permits', label: 'Building permit & occupancy processing', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'hoa_subdivision', label: 'Subdivision / HOA construction bond & clearances', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'site_access', label: 'Site access, staging & temporary facilities', defaultState: 'included' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'demolition', label: 'Demolition of existing structures', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'hauling', label: 'Clearing & debris hauling', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'earthworks', label: 'Earthworks, cut & fill, soil grading', defaultState: 'needs_pricing' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'retaining_walls', label: 'Slope protection / retaining walls', defaultState: 'excluded' as CoverageState, defaultUnit: 'lm' as EstimateUnit },
  { key: 'utilities', label: 'Permanent water & Meralco power connection', defaultState: 'excluded' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'septic_works', label: 'Septic vault & drainage connection', defaultState: 'included' as CoverageState, defaultUnit: 'lot' as EstimateUnit },
  { key: 'fence', label: 'Perimeter fence (net linear metres)', defaultState: 'needs_pricing' as CoverageState, defaultUnit: 'lm' as EstimateUnit },
  { key: 'gates', label: 'Vehicular & pedestrian gates', defaultState: 'needs_pricing' as CoverageState, defaultUnit: 'unit' as EstimateUnit },
] as const;

export const CLIENT_QUALIFICATION_NOTICE =
  'This preliminary estimate uses the areas and scope listed above. Final pricing depends on confirmed plans, site conditions, material specifications and agreed inclusions. Please review the exclusions and provisional allowances before comparing options.';

// Built-in inactive sample rates (mirrors migration 004 seeds when DB is empty/unmigrated)
export const SAMPLE_EXAMPLE_RATES: RateVersionRow[] = [
  {
    id: 'sample-bare-22k',
    code: 'EX-BARE-22K',
    package_name: 'bare',
    display_name: 'Bare Finish (Sample Reference)',
    project_type: 'residential_new',
    space_type: 'enclosed',
    unit: 'sqm',
    province: 'Cavite',
    municipality: null,
    rate_cents: 22_000_00,
    tax_inclusive: true,
    tax_policy_note: 'Sample reference rate only — not an approved selling price.',
    spec_rows: [
      { trade: 'Structural Works', spec: 'Reinforced concrete frame, slab & footing per plan' },
      { trade: 'Roofing', spec: 'Basic pre-painted long-span GI sheet on steel trusses' },
      { trade: 'Walls', spec: 'CHB partitions, rough plaster finish only' },
      { trade: 'Floors', spec: 'Plain cement finish (tiles excluded)' },
      { trade: 'Ceilings', spec: 'Exposed soffit / basic framing provision only' },
      { trade: 'Paint', spec: 'Excluded — bare masonry' },
      { trade: 'Doors & Windows', spec: 'Basic flush doors & standard sliding aluminum windows' },
      { trade: 'Plumbing & Electrical', spec: 'Rough-in lines only (fixtures & lighting excluded)' },
      { trade: 'Kitchen & Bathrooms', spec: 'Concrete counter shell & waterproofing rough-in only' },
    ],
    effective_from: '2026-01-01',
    effective_to: null,
    version_no: 1,
    status: 'inactive_example',
    notes: 'Sample reference rate (₱22,000/m²). Requires admin publication before client issue.',
    approved_by: null,
    approved_at: null,
    created_at: '2026-12-16T00:00:00Z',
  },
  {
    id: 'sample-std-28k',
    code: 'EX-STD-28K',
    package_name: 'standard',
    display_name: 'Standard Finish — Silang Sample',
    project_type: 'residential_new',
    space_type: 'enclosed',
    unit: 'sqm',
    province: 'Cavite',
    municipality: 'Silang',
    rate_cents: 28_000_00,
    tax_inclusive: true,
    tax_policy_note: 'Sample reference rate only — not an approved selling price.',
    spec_rows: [
      { trade: 'Structural Works', spec: 'Complete reinforced concrete frame & slab on grade' },
      { trade: 'Roofing', spec: '0.5mm pre-painted long-span rib roofing with thermal insulation' },
      { trade: 'Walls', spec: 'Smooth plastered CHB walls with skim coat' },
      { trade: 'Floors', spec: '60×60 cm porcelain floor tiles in living, dining & bedrooms' },
      { trade: 'Ceilings', spec: 'Gypsum board / fiber cement ceiling on metal furring' },
      { trade: 'Paint', spec: 'Full interior & exterior branded paint system' },
      { trade: 'Doors & Windows', spec: 'Solid panel main door, flush interior doors, powder-coated windows' },
      { trade: 'Plumbing & Electrical', spec: 'Complete PPR/PVC lines, standard branded fixtures & LED downlights' },
      { trade: 'Kitchen & Bathrooms', spec: 'Granite counter, modular cabinets, full-height T&B tiles & fixtures' },
    ],
    effective_from: '2026-01-01',
    effective_to: null,
    version_no: 1,
    status: 'inactive_example',
    notes: 'Sample reference rate (₱28,000/m²). Requires admin publication before client issue.',
    approved_by: null,
    approved_at: null,
    created_at: '2026-12-16T00:00:00Z',
  },
  {
    id: 'sample-eleg-33k',
    code: 'EX-ELEG-33K',
    package_name: 'elegant',
    display_name: 'Elegant Finish (Sample Reference)',
    project_type: 'residential_new',
    space_type: 'enclosed',
    unit: 'sqm',
    province: 'Cavite',
    municipality: null,
    rate_cents: 33_000_00,
    tax_inclusive: true,
    tax_policy_note: 'Sample reference rate only — not an approved selling price.',
    spec_rows: [
      { trade: 'Structural Works', spec: 'Engineered RC frame for wide spans & architectural cantilevers' },
      { trade: 'Roofing', spec: '0.6mm stone-coated / standing seam with heavy-duty insulation' },
      { trade: 'Walls', spec: 'Skim-coated walls with wood slat / natural stone accent allowance' },
      { trade: 'Floors', spec: '60×120 cm homogeneous porcelain tiles + engineered wood accents' },
      { trade: 'Ceilings', spec: 'Multi-level cove ceiling with concealed LED strip lighting' },
      { trade: 'Paint', spec: 'Premium washable interior & weather-shield exterior system' },
      { trade: 'Doors & Windows', spec: 'Custom solid hardwood main door & heavy-duty tempered glass windows' },
      { trade: 'Plumbing & Electrical', spec: 'Hot & cold water lines, rain shower sets, designer switches & CCTV rough-in' },
      { trade: 'Kitchen & Bathrooms', spec: 'Quartz island counter, soft-close custom cabinetry & tempered glass enclosures' },
    ],
    effective_from: '2026-01-01',
    effective_to: null,
    version_no: 1,
    status: 'inactive_example',
    notes: 'Sample reference rate (₱33,000/m²). Requires admin publication before client issue.',
    approved_by: null,
    approved_at: null,
    created_at: '2026-12-16T00:00:00Z',
  },
];

// ============================================================================
// EXACT INTEGER SCALED DECIMAL MATH (0.01 precision, half-up centavo rounding)
// ============================================================================

const MAX_QTY_HUNDREDTHS = 100_000_000n; // up to 1,000,000.00 m² or m

/** Parse exact decimal string ("106.06", "70") into integer hundredths (10606, 7000). */
export function parseDecimalToHundredths(raw: string, allowZero = false): number | null {
  const cleaned = raw.trim().replace(/[,\s]/g, '');
  if (!cleaned) return null;
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] ?? '').padEnd(2, '0'));
  const scaled = whole * 100n + frac;
  if (scaled > MAX_QTY_HUNDREDTHS) return null;
  if (!allowZero && scaled === 0n) return null;
  return Number(scaled);
}

/** Convert numeric value to hundredths safely (e.g., DB numeric(10,2) -> integer hundredths). */
export function numberToHundredths(val: number | null | undefined): number {
  if (val === null || val === undefined || !Number.isFinite(val)) return 0;
  return Math.round(val * 100);
}

/** Multiply two hundredths-scaled numbers (e.g., length × width) and round half-up to 0.01 precision. */
export function multiplyHundredthsHalfUp(aHundredths: number, bHundredths: number): number {
  if (aHundredths <= 0 || bHundredths <= 0) return 0;
  const prod = BigInt(aHundredths) * BigInt(bHundredths);
  return Number((prod + 50n) / 100n);
}

/** Multiply quantity (in hundredths) × unit rate (in centavos) using exact half-up rounding to centavos. */
export function computeLineTotalCents(qtyHundredths: number, rateCents: number): number {
  if (qtyHundredths <= 0 || rateCents <= 0) return 0;
  const prod = BigInt(qtyHundredths) * BigInt(rateCents);
  return Number((prod + 50n) / 100n);
}

export function formatAreaSqm(hundredths: number): string {
  const abs = Math.abs(Math.trunc(hundredths));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const sign = hundredths < 0 ? '−' : '';
  const numStr =
    rem === 0
      ? whole.toLocaleString('en-PH')
      : `${whole.toLocaleString('en-PH')}.${String(rem).padStart(2, '0')}`;
  return `${sign}${numStr} m²`;
}

export function formatQtyUnit(hundredths: number, unit: EstimateUnit): string {
  const abs = Math.abs(Math.trunc(hundredths));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const numStr =
    rem === 0
      ? whole.toLocaleString('en-PH')
      : `${whole.toLocaleString('en-PH')}.${String(rem).padStart(2, '0')}`;
  if (unit === 'sqm') return `${numStr} m²`;
  if (unit === 'lm') return `${numStr} m`;
  if (unit === 'lot') return `${numStr} lot`;
  return `${numStr} ${abs === 100 ? 'unit' : 'units'}`;
}

// ============================================================================
// BUDGET-FIRST MAXIMUM FLOOR AREA SOLVER (E04, E05, E10, E11)
// ============================================================================

export type BudgetAreaResult = {
  ok: boolean;
  error?: string;
  availableForBuildingCents: number;
  maxAreaHundredths: number; // Always >= 0 (never negative! E10)
  forwardBuildingCents: number;
  forwardTotalCents: number;
  remainingBudgetCents: number; // >= 0 if fits, < 0 if extras exceed budget
  extrasExceedBudget: boolean;
};

export function computeBudgetMaxArea(params: {
  budgetCents: number;
  fixedExtrasCents?: number;
  rateCents: number;
}): BudgetAreaResult {
  const { budgetCents, fixedExtrasCents = 0, rateCents } = params;

  if (rateCents <= 0) {
    return {
      ok: false,
      error: 'A positive selling rate is required to compute budget-based floor area.',
      availableForBuildingCents: budgetCents - fixedExtrasCents,
      maxAreaHundredths: 0,
      forwardBuildingCents: 0,
      forwardTotalCents: fixedExtrasCents,
      remainingBudgetCents: budgetCents - fixedExtrasCents,
      extrasExceedBudget: budgetCents < fixedExtrasCents,
    };
  }

  const available = budgetCents - fixedExtrasCents;

  // E10: Fixed extras exceed (or completely consume) budget -> 0 m² + shortfall, NEVER negative area
  if (available <= 0) {
    return {
      ok: true,
      availableForBuildingCents: available,
      maxAreaHundredths: 0,
      forwardBuildingCents: 0,
      forwardTotalCents: fixedExtrasCents,
      remainingBudgetCents: available,
      extrasExceedBudget: available < 0,
    };
  }

  // Exact integer floor division at 0.01 m² increment (E04, E05, E11)
  let maxAreaHundredths = Number((BigInt(available) * 100n) / BigInt(rateCents));
  let forwardBuildingCents = computeLineTotalCents(maxAreaHundredths, rateCents);

  // Recheck forward calculation to guarantee forward cost never exceeds available budget
  while (maxAreaHundredths > 0 && forwardBuildingCents > available) {
    maxAreaHundredths -= 1;
    forwardBuildingCents = computeLineTotalCents(maxAreaHundredths, rateCents);
  }

  const forwardTotalCents = forwardBuildingCents + fixedExtrasCents;
  return {
    ok: true,
    availableForBuildingCents: available,
    maxAreaHundredths,
    forwardBuildingCents,
    forwardTotalCents,
    remainingBudgetCents: budgetCents - forwardTotalCents,
    extrasExceedBudget: false,
  };
}

// ============================================================================
// RATE LOOKUP & CONFLICT DETECTION (E09)
// ============================================================================

export type RateResolution =
  | { status: 'matched'; rate: RateVersionRow; isSampleRate: boolean }
  | { status: 'missing' | 'conflict' | 'invalid'; rate: null; isSampleRate: false; reason: string };

function norm(str: string | null | undefined): string {
  return (str ?? '').trim().toLowerCase();
}

export function resolveApplicableRate(params: {
  rates: RateVersionRow[];
  projectType: EstimateProjectType;
  packageName: EstimatePackage;
  spaceType?: EstimateSpaceType;
  unit?: EstimateUnit;
  province?: string;
  municipality?: string;
  pricingDate: string;
  allowSampleFallback?: boolean;
}): RateResolution {
  const {
    rates,
    projectType,
    packageName,
    spaceType = 'enclosed',
    unit = 'sqm',
    province = '',
    municipality = '',
    pricingDate,
    allowSampleFallback = false,
  } = params;

  const targetProv = norm(province);
  const targetMuni = norm(municipality);

  const matchFromPool = (pool: RateVersionRow[], isSample: boolean): RateResolution | null => {
    const baseMatches = pool.filter((r) => {
      if (r.project_type !== projectType) return false;
      if (r.package_name !== packageName) return false;
      if (r.space_type !== spaceType) return false;
      if (r.unit !== unit) return false;
      if (r.effective_from > pricingDate) return false;
      if (r.effective_to && r.effective_to < pricingDate) return false;
      return true;
    });

    if (baseMatches.length === 0) return null;

    // 1. Prefer exact municipality match (never fall back to a DIFFERENT municipality!)
    if (targetMuni) {
      const exactMuni = baseMatches.filter(
        (r) =>
          norm(r.municipality) === targetMuni &&
          (!targetProv || !norm(r.province) || norm(r.province) === targetProv),
      );
      if (exactMuni.length === 1) {
        if (exactMuni[0].rate_cents <= 0) {
          return { status: 'invalid', rate: null, isSampleRate: false, reason: 'Matched rate must be greater than zero.' };
        }
        return { status: 'matched', rate: exactMuni[0], isSampleRate: isSample };
      }
      if (exactMuni.length > 1) {
        return {
          status: 'conflict',
          rate: null,
          isSampleRate: false,
          reason: `Conflicting rate rules found for ${municipality} (${exactMuni.map((r) => r.code).join(', ')}). Rate review required.`,
        };
      }
    }

    // 2. Approved wider province coverage (municipality === null)
    if (targetProv) {
      const provWide = baseMatches.filter(
        (r) => !norm(r.municipality) && norm(r.province) === targetProv,
      );
      if (provWide.length === 1) {
        if (provWide[0].rate_cents <= 0) {
          return { status: 'invalid', rate: null, isSampleRate: false, reason: 'Matched rate must be greater than zero.' };
        }
        return { status: 'matched', rate: provWide[0], isSampleRate: isSample };
      }
      if (provWide.length > 1) {
        return {
          status: 'conflict',
          rate: null,
          isSampleRate: false,
          reason: `Conflicting wider coverage rate rules for ${province} (${provWide.map((r) => r.code).join(', ')}). Rate review required.`,
        };
      }
    }

    // 3. Explicit national/all-areas coverage (municipality === null and province is '' or 'all')
    const national = baseMatches.filter(
      (r) => !norm(r.municipality) && (!norm(r.province) || norm(r.province) === 'all'),
    );
    if (national.length === 1) {
      if (national[0].rate_cents <= 0) {
        return { status: 'invalid', rate: null, isSampleRate: false, reason: 'Matched rate must be greater than zero.' };
      }
      return { status: 'matched', rate: national[0], isSampleRate: isSample };
    }
    if (national.length > 1) {
      return {
        status: 'conflict',
        rate: null,
        isSampleRate: false,
        reason: 'Multiple national coverage rules conflict. Rate review required.',
      };
    }

    // If explicitly in sample mode without a location yet, allow the single sample package match
    if (isSample && !targetMuni && !targetProv && baseMatches.length === 1) {
      return { status: 'matched', rate: baseMatches[0], isSampleRate: true };
    }

    return null;
  };

  const approvedPool = rates.filter((r) => r.status === 'approved');
  const approvedMatch = matchFromPool(approvedPool, false);
  if (approvedMatch) return approvedMatch;

  if (allowSampleFallback) {
    const samplePool = rates.filter((r) => r.status === 'inactive_example');
    const sampleMatch = matchFromPool(samplePool, true);
    if (sampleMatch) return sampleMatch;
  }

  const locLabel = [municipality, province].filter(Boolean).join(', ') || 'unspecified location';
  return {
    status: 'missing',
    rate: null,
    isSampleRate: false,
    reason: `Rate review required — no approved ${PACKAGE_LABELS[packageName]} rate covers ${locLabel}.`,
  };
}

// ============================================================================
// SCENARIO EVALUATION ENGINE (E01–E13)
// ============================================================================

export type ScenarioLineInput = {
  id: string;
  lineKind: LineKind;
  levelLabel: string;
  spaceType: EstimateSpaceType;
  description: string;
  /** Exact hundredths (e.g., 7000 = 70.00 m²). Computed from length × width if provided. */
  quantityHundredths: number;
  unit: EstimateUnit;
  lengthHundredths?: number | null;
  widthHundredths?: number | null;
  /** Multiplies per-unit area (e.g. 8 apartment units × 24 m² = 192 m² — E08) */
  unitCount?: number | null;
  /** Deducted from run before pricing (e.g. 30 m fence − 4 m gate opening = 26 m) */
  deductionHundredths?: number;
  measurementSource: AreaSource;
  coverageState: CoverageState;
  /** Marks ground-level footprint contribution or duplicate-coverage guard (E02, E08) */
  isFootprint?: boolean;
  coversFullFloor?: boolean;
  rateVersionId?: string | null;
  /** Explicit rate override in centavos (must be > 0 if priced) */
  rateCents: number | null;
  rateLabel?: string;
  rateIsSample?: boolean;
  rateHasConflict?: boolean;
  suppliedBy?: string;
  note?: string;
};

export type EvaluatedLine = ScenarioLineInput & {
  effectiveQtyHundredths: number;
  lineTotalCents: number;
  rowIssues: string[];
};

export type EvaluatedScenario = {
  lines: EvaluatedLine[];
  totalAreaHundredths: number;
  footprintHundredths: number;
  outsideFootprintHundredths: number | null;
  declaredAreaMismatchHundredths: number | null;
  buildingSubtotalCents: number;
  extrasSubtotalCents: number;
  allowancesSubtotalCents: number;
  adjustmentsCents: number;
  discountsCents: number;
  taxCents: number;
  preliminaryTotalCents: number;
  budgetDiffCents: number | null;
  budgetStatusLabel: string | null;
  needsAreaOrBudget: boolean;
  isComplete: boolean;
  usesSampleRates: boolean;
  needsRateReview: boolean;
  hasDuplicateOverlap: boolean;
  canIssueFullScope: boolean;
  canIssuePartialWithApproval: boolean;
  warnings: string[];
  blockingErrors: string[];
};

export function evaluateScenario(params: {
  mode: EstimationMode;
  projectType: EstimateProjectType;
  lotAreaHundredths?: number | null;
  declaredTotalHundredths?: number | null;
  clientBudgetCents?: number | null;
  adjustmentsCents?: number;
  discountsCents?: number;
  taxCents?: number;
  lines: ScenarioLineInput[];
}): EvaluatedScenario {
  const {
    mode,
    projectType,
    lotAreaHundredths = null,
    declaredTotalHundredths = null,
    clientBudgetCents = null,
    adjustmentsCents = 0,
    discountsCents = 0,
    taxCents = 0,
    lines,
  } = params;

  const warnings: string[] = [];
  const blockingErrors: string[] = [];

  let totalAreaHundredths = 0;
  let footprintHundredths = 0;
  let buildingSubtotalCents = 0;
  let extrasSubtotalCents = 0;
  let allowancesSubtotalCents = 0;
  let isComplete = true;
  let usesSampleRates = false;
  let needsRateReview = false;
  let hasDuplicateOverlap = false;

  // Detect duplicate apartment full-floor coverage when individual units + common areas already exist (E08)
  const areaLines = lines.filter((l) => l.lineKind === 'area' && l.coverageState !== 'excluded');
  const hasUnitBasedRows = areaLines.some((l) => (l.unitCount ?? 1) > 1);
  const hasCommonAreaRows = areaLines.some((l) => l.spaceType === 'common_area');
  const hasFullFloorRow = areaLines.some((l) => l.coversFullFloor);

  if (hasFullFloorRow && (hasUnitBasedRows || hasCommonAreaRows)) {
    hasDuplicateOverlap = true;
    blockingErrors.push(
      'Duplicate floor coverage detected: remove either the full-floor row or the individual unit/common-area rows so spaces are counted once.',
    );
  }

  // Detect non-residential categories lacking dedicated approval (routing reminder)
  if (!PROJECT_TYPE_META[projectType].residentialFirst) {
    warnings.push(PROJECT_TYPE_META[projectType].routingNote);
  }

  const evaluatedLines: EvaluatedLine[] = lines.map((line) => {
    const rowIssues: string[] = [];

    // Compute raw quantity: rectangle (L × W) OR entered quantity, multiplied by unitCount, less deduction
    let baseQty = line.quantityHundredths;
    if (
      line.lengthHundredths &&
      line.lengthHundredths > 0 &&
      line.widthHundredths &&
      line.widthHundredths > 0
    ) {
      baseQty = multiplyHundredthsHalfUp(line.lengthHundredths, line.widthHundredths);
    }

    const mult = line.unitCount && line.unitCount > 1 ? line.unitCount : 1;
    const grossQty = baseQty * mult;
    const deduction = Math.max(0, line.deductionHundredths ?? 0);
    const effectiveQtyHundredths = Math.max(0, grossQty - deduction);

    if (deduction > grossQty) {
      rowIssues.push('Deduction exceeds measured length/area.');
      blockingErrors.push(`${line.description}: deduction exceeds measured quantity.`);
    }

    if (line.rateIsSample) {
      usesSampleRates = true;
    }

    let lineTotalCents = 0;

    if (line.coverageState === 'included') {
      // E06: Included in parent area/rate adds 0 m² and ₱0 so nothing is double-counted
      lineTotalCents = 0;
    } else if (line.coverageState === 'excluded') {
      lineTotalCents = 0;
    } else if (line.coverageState === 'needs_pricing') {
      // E13: Leaves estimate incomplete & visible for follow-up
      isComplete = false;
      lineTotalCents = 0;
      rowIssues.push('Needs pricing before full-scope client issue.');
    } else {
      // Priced line ('priced_extra' or 'provisional_allowance', plus main building area rows)
      if (line.rateHasConflict) {
        needsRateReview = true;
        rowIssues.push('Conflicting rate rules — rate review required.');
        blockingErrors.push(`${line.description}: conflicting rate rules.`);
      } else if (line.rateCents === null || line.rateCents <= 0) {
        needsRateReview = true;
        rowIssues.push('Missing, zero, or negative rate — rate review required.');
        blockingErrors.push(`${line.description}: enter a valid positive rate.`);
      } else {
        lineTotalCents = computeLineTotalCents(effectiveQtyHundredths, line.rateCents);
      }

      if (line.lineKind === 'area') {
        if (line.unit === 'sqm') {
          totalAreaHundredths += effectiveQtyHundredths;
          const levelLower = line.levelLabel.toLowerCase();
          const looksGround =
            line.isFootprint === true ||
            (line.isFootprint !== false &&
              (levelLower.includes('ground') ||
                levelLower === 'gf' ||
                levelLower === '1f' ||
                levelLower.includes('1st')));
          if (looksGround) {
            footprintHundredths += effectiveQtyHundredths;
          }
        }
        buildingSubtotalCents += lineTotalCents;
      } else if (line.lineKind === 'allowance' || line.coverageState === 'provisional_allowance') {
        allowancesSubtotalCents += lineTotalCents;
      } else {
        extrasSubtotalCents += lineTotalCents;
      }
    }

    return {
      ...line,
      effectiveQtyHundredths,
      lineTotalCents,
      rowIssues,
    };
  });

  // E01: Lot size only with no proposed floor areas and no budget
  const needsAreaOrBudget =
    totalAreaHundredths === 0 &&
    buildingSubtotalCents === 0 &&
    extrasSubtotalCents === 0 &&
    allowancesSubtotalCents === 0 &&
    (mode === 'lot_only' || !clientBudgetCents || clientBudgetCents <= 0);

  if (needsAreaOrBudget) {
    warnings.push(
      'Lot area alone cannot produce a construction estimate. Enter proposed floor areas or a target client budget.',
    );
  }

  // E02: Lot vs footprint arithmetic check
  let outsideFootprintHundredths: number | null = null;
  if (lotAreaHundredths && lotAreaHundredths > 0 && footprintHundredths > 0) {
    outsideFootprintHundredths = lotAreaHundredths - footprintHundredths;
    if (footprintHundredths > lotAreaHundredths) {
      warnings.push(
        `Ground footprint (${formatAreaSqm(footprintHundredths)}) exceeds lot area (${formatAreaSqm(lotAreaHundredths)}). Verify setbacks and layout.`,
      );
    }
  }

  // E07: Declared total cross-check (never add declared total on top of floor rows!)
  let declaredAreaMismatchHundredths: number | null = null;
  if (
    declaredTotalHundredths &&
    declaredTotalHundredths > 0 &&
    areaLines.length > 0 &&
    totalAreaHundredths !== declaredTotalHundredths
  ) {
    declaredAreaMismatchHundredths = totalAreaHundredths - declaredTotalHundredths;
    const diffAbs = Math.abs(declaredAreaMismatchHundredths);
    warnings.push(
      `Floor rows sum to ${formatAreaSqm(totalAreaHundredths)} vs declared total ${formatAreaSqm(declaredTotalHundredths)} (${formatAreaSqm(diffAbs)} difference). Resolve before client issue.`,
    );
    blockingErrors.push(
      `Resolve the ${formatAreaSqm(diffAbs)} difference between declared area and floor rows before issuing.`,
    );
  }

  if (!isComplete) {
    warnings.push(
      'Partial estimate: one or more requested scope items still need pricing. Full-scope issue is disabled.',
    );
  }

  if (usesSampleRates) {
    warnings.push(
      'Uses inactive sample reference rates. A Pricing Admin must approve applicable rates before client issue.',
    );
    blockingErrors.push('Client estimates cannot be issued using inactive sample rates.');
  }

  const preliminaryTotalCents = Math.max(
    0,
    buildingSubtotalCents +
      extrasSubtotalCents +
      allowancesSubtotalCents +
      adjustmentsCents -
      discountsCents +
      taxCents,
  );

  let budgetDiffCents: number | null = null;
  let budgetStatusLabel: string | null = null;
  if (clientBudgetCents !== null && clientBudgetCents > 0 && !needsAreaOrBudget) {
    budgetDiffCents = clientBudgetCents - preliminaryTotalCents;
    if (budgetDiffCents >= 0) {
      budgetStatusLabel = isComplete
        ? 'Within budget for priced scope'
        : 'Within budget for priced scope (unresolved items pending)';
    } else {
      budgetStatusLabel = `Exceeds budget by ${formatPhp(Math.abs(budgetDiffCents), { wholeOnly: true })}`;
    }
  }

  const noHardErrors =
    !needsAreaOrBudget &&
    !needsRateReview &&
    !hasDuplicateOverlap &&
    !usesSampleRates &&
    blockingErrors.length === 0;

  return {
    lines: evaluatedLines,
    totalAreaHundredths,
    footprintHundredths,
    outsideFootprintHundredths,
    declaredAreaMismatchHundredths,
    buildingSubtotalCents,
    extrasSubtotalCents,
    allowancesSubtotalCents,
    adjustmentsCents,
    discountsCents,
    taxCents,
    preliminaryTotalCents,
    budgetDiffCents,
    budgetStatusLabel,
    needsAreaOrBudget,
    isComplete,
    usesSampleRates,
    needsRateReview,
    hasDuplicateOverlap,
    canIssueFullScope: noHardErrors && isComplete,
    canIssuePartialWithApproval: noHardErrors && !isComplete,
    warnings,
    blockingErrors,
  };
}

// ============================================================================
// FINISH COMPARISON ACROSS BARE / STANDARD / ELEGANT (E03)
// ============================================================================

export type FinishComparisonItem = {
  packageName: Exclude<EstimatePackage, 'custom'>;
  label: string;
  rateStatus: RateResolution['status'];
  rateCents: number | null;
  isSampleRate: boolean;
  rateCode: string | null;
  reason?: string;
  baseBuildingCents: number;
  totalWithExtrasCents: number;
  budgetDiffCents: number | null;
  budgetFitAreaHundredths: number | null;
  specRows: FinishSpecRow[];
};

export function compareResidentialFinishes(params: {
  rates: RateVersionRow[];
  totalAreaHundredths: number;
  fixedExtrasCents?: number;
  clientBudgetCents?: number | null;
  province?: string;
  municipality?: string;
  pricingDate: string;
  allowSampleFallback?: boolean;
}): FinishComparisonItem[] {
  const packages: Exclude<EstimatePackage, 'custom'>[] = ['bare', 'standard', 'elegant'];
  const {
    rates,
    totalAreaHundredths,
    fixedExtrasCents = 0,
    clientBudgetCents = null,
    province,
    municipality,
    pricingDate,
    allowSampleFallback = true,
  } = params;

  return packages.map((pkg) => {
    const resolved = resolveApplicableRate({
      rates,
      projectType: 'residential_new',
      packageName: pkg,
      spaceType: 'enclosed',
      unit: 'sqm',
      province,
      municipality,
      pricingDate,
      allowSampleFallback,
    });

    if (resolved.status !== 'matched') {
      return {
        packageName: pkg,
        label: PACKAGE_LABELS[pkg],
        rateStatus: resolved.status,
        rateCents: null,
        isSampleRate: false,
        rateCode: null,
        reason: resolved.reason,
        baseBuildingCents: 0,
        totalWithExtrasCents: fixedExtrasCents,
        budgetDiffCents: null,
        budgetFitAreaHundredths: null,
        specRows: [],
      };
    }

    const rateCents = resolved.rate.rate_cents;
    const baseBuildingCents = computeLineTotalCents(totalAreaHundredths, rateCents);
    const totalWithExtrasCents = baseBuildingCents + fixedExtrasCents;
    const budgetDiffCents =
      clientBudgetCents && clientBudgetCents > 0 ? clientBudgetCents - totalWithExtrasCents : null;
    const budgetFitAreaHundredths =
      clientBudgetCents && clientBudgetCents > 0
        ? computeBudgetMaxArea({
            budgetCents: clientBudgetCents,
            fixedExtrasCents,
            rateCents,
          }).maxAreaHundredths
        : null;

    return {
      packageName: pkg,
      label: PACKAGE_LABELS[pkg],
      rateStatus: 'matched',
      rateCents,
      isSampleRate: resolved.isSampleRate,
      rateCode: resolved.rate.code,
      baseBuildingCents,
      totalWithExtrasCents,
      budgetDiffCents,
      budgetFitAreaHundredths,
      specRows: resolved.rate.spec_rows ?? [],
    };
  });
}

// ============================================================================
// REVISION COMPARISON (E12)
// ============================================================================

export type RevisionDiff = {
  previousRevNo: number;
  currentRevNo: number;
  previousTotalCents: number;
  currentTotalCents: number;
  deltaTotalCents: number;
  previousAreaHundredths: number;
  currentAreaHundredths: number;
  deltaAreaHundredths: number;
};

export function compareRevisions(
  previous: { revisionNo: number; totalCents: number; areaHundredths: number },
  current: { revisionNo: number; totalCents: number; areaHundredths: number },
): RevisionDiff {
  return {
    previousRevNo: previous.revisionNo,
    currentRevNo: current.revisionNo,
    previousTotalCents: previous.totalCents,
    currentTotalCents: current.totalCents,
    deltaTotalCents: current.totalCents - previous.totalCents,
    previousAreaHundredths: previous.areaHundredths,
    currentAreaHundredths: current.areaHundredths,
    deltaAreaHundredths: current.areaHundredths - previous.areaHundredths,
  };
}

// ============================================================================
// CLIENT-SAFE PAYLOAD & MESSENGER COPY BUILDER (E14)
// ============================================================================

export type ClientSafeEstimatePayload = {
  estimateNo: string;
  revisionLabel: string;
  dateIso: string;
  clientName: string;
  projectName: string;
  location: string;
  packageLabel: string;
  totalAreaLabel: string;
  preliminaryTotalCents: number;
  buildingSubtotalCents: number;
  extrasSubtotalCents: number;
  allowancesSubtotalCents: number;
  isPartial: boolean;
  usesSampleRates: boolean;
  validUntil: string | null;
  taxWording: string;
  qualificationNotice: string;
  areaLines: Array<{
    level: string;
    description: string;
    qtyLabel: string;
    rateLabel: string;
    amountCents: number;
  }>;
  extrasAndAllowances: Array<{
    description: string;
    stateLabel: string;
    qtyLabel: string;
    amountCents: number;
  }>;
  pendingItems: Array<{ description: string; note: string }>;
  exclusions: Array<{ description: string; suppliedBy: string }>;
  specRows: FinishSpecRow[];
};

/** Strictly strips internal notes, review comments, margins & other scenarios (E14). */
export function buildClientSafePayload(params: {
  estimate: EstimateRow;
  revision: EstimateRevisionRow;
  scenario: EstimateScenarioRow;
  lines: EstimateScenarioLineRow[];
  specRows?: FinishSpecRow[];
}): ClientSafeEstimatePayload {
  const { estimate, revision, scenario, lines, specRows = [] } = params;
  const location = [estimate.municipality, estimate.province].filter(Boolean).join(', ') || 'Location TBD';

  const areaLines = lines
    .filter((l) => l.line_kind === 'area' && l.coverage_state !== 'excluded')
    .map((l) => ({
      level: l.level_label || 'Main',
      description: l.description,
      qtyLabel: formatQtyUnit(numberToHundredths(l.quantity), l.unit),
      rateLabel:
        l.coverage_state === 'included'
          ? 'Included'
          : l.rate_snapshot_cents
            ? `${formatPhp(l.rate_snapshot_cents, { wholeOnly: true })}/${l.unit === 'sqm' ? 'm²' : l.unit}`
            : 'Pending',
      amountCents: l.line_total_cents,
    }));

  const extrasAndAllowances = lines
    .filter(
      (l) =>
        l.line_kind !== 'area' &&
        (l.coverage_state === 'priced_extra' || l.coverage_state === 'provisional_allowance'),
    )
    .map((l) => ({
      description: l.description,
      stateLabel: COVERAGE_STATE_LABELS[l.coverage_state],
      qtyLabel: formatQtyUnit(numberToHundredths(l.quantity), l.unit),
      amountCents: l.line_total_cents,
    }));

  const pendingItems = lines
    .filter((l) => l.coverage_state === 'needs_pricing')
    .map((l) => ({
      description: l.description,
      note: l.note || 'To be priced after plan/site confirmation',
    }));

  const exclusions = lines
    .filter((l) => l.coverage_state === 'excluded')
    .map((l) => ({
      description: l.description,
      suppliedBy: l.supplied_by || 'Client / Separate arrangement',
    }));

  return {
    estimateNo: estimate.estimate_no,
    revisionLabel: `R${String(revision.revision_no).padStart(2, '0')}`,
    dateIso: scenario.pricing_date,
    clientName: estimate.client_name || 'Valued Client',
    projectName: estimate.project_name,
    location,
    packageLabel: PACKAGE_LABELS[scenario.package_name],
    totalAreaLabel: formatAreaSqm(numberToHundredths(scenario.total_area_sqm)),
    preliminaryTotalCents: scenario.preliminary_total_cents,
    buildingSubtotalCents: scenario.building_subtotal_cents,
    extrasSubtotalCents: scenario.extras_subtotal_cents,
    allowancesSubtotalCents: scenario.allowances_subtotal_cents,
    isPartial: !scenario.is_complete,
    usesSampleRates: scenario.uses_sample_rates,
    validUntil: revision.valid_until,
    taxWording: revision.tax_wording,
    qualificationNotice: CLIENT_QUALIFICATION_NOTICE,
    areaLines,
    extrasAndAllowances,
    pendingItems,
    exclusions,
    specRows,
  };
}

/** Generates Taglish Messenger reply strictly from selected revision; never leaks internal notes (E14). */
export function generateMessengerReply(params: {
  clientName?: string;
  floorDescriptions: string[];
  totalAreaHundredths: number;
  packageLabel: string;
  rateCents: number | null;
  usesSampleRates: boolean;
  preliminaryTotalCents: number;
  clientBudgetCents?: number | null;
  includeBudget?: boolean;
  budgetFitAreaHundredths?: number | null;
  pendingItemLabels?: string[];
}): string {
  const {
    clientName,
    floorDescriptions,
    totalAreaHundredths,
    packageLabel,
    rateCents,
    usesSampleRates,
    preliminaryTotalCents,
    clientBudgetCents = null,
    includeBudget = false,
    budgetFitAreaHundredths = null,
    pendingItemLabels = [],
  } = params;

  const greeting = clientName?.trim() ? `Hi ${clientName.trim()}!` : 'Hi po!';
  const areaStr = formatAreaSqm(totalAreaHundredths).replace(' m²', ' sqm');
  const floorIntro =
    floorDescriptions.length > 0
      ? `Para sa ${floorDescriptions.join(' at ')}, ${areaStr} po ang total floor area.`
      : `Para sa ${areaStr} total proposed floor area,`;

  const ratePrefix = usesSampleRates ? 'sample ' : '';
  const rateText = rateCents
    ? `Sa ${ratePrefix}${packageLabel} rate na ${formatPhp(rateCents, { wholeOnly: true })}/sqm, nasa ${formatPhpCompact(preliminaryTotalCents)} ang initial estimate bago ang additional works.`
    : `Nasa ${formatPhpCompact(preliminaryTotalCents)} ang initial estimate batay sa kasalukuyang scope.`;

  const lines = [`${greeting} ${floorIntro} ${rateText}`];

  if (includeBudget && clientBudgetCents && clientBudgetCents > 0) {
    const budgetCompact = formatPhpCompact(clientBudgetCents);
    if (budgetFitAreaHundredths && budgetFitAreaHundredths > 0) {
      const fitStr = formatAreaSqm(budgetFitAreaHundredths).replace(' m²', ' sqm');
      lines.push(
        `Kung ${budgetCompact} po ang target budget, puwede nating pag-aralan ang ${fitStr} total floor area kung bahay lang ang kasama.`,
      );
    } else {
      lines.push(
        `Kung ${budgetCompact} po ang target budget, maaari po nating i-adjust ang layout o finishes para mag-fit sa target scope.`,
      );
    }
  }

  const askItems =
    pendingItemLabels.length > 0
      ? pendingItemLabels.slice(0, 3).join(', ')
      : 'bakod, gate at permits';

  lines.push(
    `Kasama na rin po ba sa budget ang ${askItems}? Para ma-adjust natin ang proposed layout at preliminary estimate.`,
  );

  return lines.join('\n\n');
}

// ============================================================================
// ACCESS CONTROL & ZOD SCHEMAS (E15, E16)
// ============================================================================

export function canAccessEstimate(
  role: UserRole,
  currentUserId: string,
  estimate: Pick<EstimateRow, 'owner_id' | 'is_restricted'>,
): boolean {
  if (role === 'admin') return true;
  if (estimate.owner_id === currentUserId) return true;
  return !estimate.is_restricted;
}

export function canEditEstimates(role: UserRole): boolean {
  return role === 'admin' || role === 'encoder';
}

export function canApproveEstimates(role: UserRole): boolean {
  return role === 'admin';
}

export const createRateVersionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Enter a unique rate code (e.g. CAV-STD-2026).')
    .max(48)
    .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, dashes or underscores only.'),
  package_name: z.enum(['bare', 'standard', 'elegant', 'custom']),
  display_name: z.string().trim().min(2, 'Enter a display name.').max(120),
  project_type: z.enum([
    'residential_new',
    'apartment',
    'renovation',
    'commercial_fitout',
    'fence_gates',
    'roof_deck',
    'external_works',
  ]),
  space_type: z
    .enum([
      'enclosed',
      'terrace',
      'balcony',
      'carport',
      'roof_deck',
      'common_area',
      'fence_run',
      'gate',
      'other',
    ])
    .default('enclosed'),
  unit: z.enum(['sqm', 'lm', 'lot', 'unit']).default('sqm'),
  province: z.string().trim().max(120).default('Cavite'),
  municipality: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : null)),
  rate_php: z.string().trim().min(1, 'Enter a positive PHP rate.'),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid effective date.'),
  status: z.enum(['inactive_example', 'approved', 'retired']).default('approved'),
  tax_policy_note: z.string().trim().max(400).default(''),
  notes: z.string().trim().max(500).default(''),
});

export const recordDeliverySchema = z.object({
  estimate_id: z.string().uuid('Invalid estimate ID.'),
  revision_id: z.string().uuid('Invalid revision ID.'),
  channel: z.enum(['messenger', 'email', 'pdf_handover', 'in_person', 'other']),
  recipient: z.string().trim().min(2, 'Enter the client or recipient name.').max(160),
  next_action: z.string().trim().max(200).default('Follow up on preliminary estimate'),
  next_action_due: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Choose a valid follow-up date.'),
});
