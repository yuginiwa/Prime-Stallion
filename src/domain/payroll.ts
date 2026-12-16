import type { UserRole } from '@/domain/cashflow';

// ============================================================================
// PRIME STALLION PAYROLL & ATTENDANCE DOMAIN ENGINE
// Pure integer-centavo & exact-minute calculations enforcing P01–P24.
// Contains ZERO pre-loaded production sample records or fabricated tax tables.
// ============================================================================

export type PayEngagementType =
  | 'daily_employee'
  | 'monthly_employee'
  | 'piece_work_review'
  | 'subcontractor_coord';

export type PayBasis = 'daily' | 'hourly' | 'monthly' | 'output_manual';
export type PayChannel = 'bank_transfer' | 'ewallet' | 'cheque' | 'cash';
export type PayDayType = 'ordinary' | 'rest_day' | 'special_non_working' | 'regular_holiday';

export type PayTimeEventType =
  | 'time_in'
  | 'break_start'
  | 'break_end'
  | 'time_out'
  | 'site_transfer'
  | 'rain_standby'
  | 'leave_entry'
  | 'missing_correction';

export type PayReviewStatus =
  | 'needs_confirmation'
  | 'pending_review'
  | 'site_verified'
  | 'payroll_approved'
  | 'disputed'
  | 'locked';

export type PayRunStatus =
  | 'draft'
  | 'in_review'
  | 'locked'
  | 'submitted'
  | 'partly_settled'
  | 'reconciled'
  | 'adjusted';

export type PayPaymentStatus =
  | 'pending'
  | 'submitted'
  | 'unknown_pending'
  | 'settled'
  | 'failed'
  | 'returned'
  | 'unclaimed';

export type PayWorkerRow = {
  id: string;
  employee_code: string;
  user_profile_id: string | null;
  full_name: string;
  trade: string;
  employer_name: string;
  engagement_type: PayEngagementType;
  pay_group: string;
  contact_preference: string;
  payment_channel_default: PayChannel;
  bank_name: string;
  bank_account_masked: string;
  bank_beneficiary_name: string;
  effective_start_date: string;
  separation_date: string | null;
  is_active: boolean;
};

export type PayWorkerRateRow = {
  id: string;
  worker_id: string;
  pay_basis: PayBasis;
  daily_rate_cents: number;
  hourly_divisor: number;
  ot_ordinary_multiplier: number;
  effective_from: string;
  effective_to: string | null;
  wage_order_ref: string;
  rule_version_code: string;
  status: 'draft' | 'approved' | 'superseded';
  notes: string;
};

export type PayRuleVersionRow = {
  id: string;
  rule_code: string;
  category:
    | 'wage_order'
    | 'overtime'
    | 'holiday_calendar'
    | 'sss'
    | 'philhealth'
    | 'pagibig'
    | 'bir_withholding'
    | 'allocation_policy';
  jurisdiction: string;
  source_reference: string;
  effective_from: string;
  effective_to: string | null;
  rounding_method: string;
  employer_allocation_basis: string;
  checksum: string;
  notes: string;
  is_active: boolean;
};

export type PayAssignmentRow = {
  id: string;
  worker_id: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  work_code: string;
  crew_name: string;
  foreman_name: string;
  timezone: string;
  default_shift_start: string;
  default_shift_end: string;
  rest_day: string;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
};

export type PayTimeSegmentRow = {
  id: string;
  segment_ref: string;
  worker_id: string;
  assignment_id: string | null;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  work_code: string;
  shift_id: string;
  work_date: string;
  day_type: PayDayType;
  time_in_text: string;
  break_out_text: string;
  break_back_text: string;
  time_out_text: string;
  unpaid_break_minutes: number;
  worked_minutes: number;
  regular_minutes: number;
  overtime_minutes: number;
  ot_pre_authorized: boolean;
  ot_auth_ref: string;
  standby_minutes: number;
  leave_category: string;
  is_missing_checkout: boolean;
  has_overlap_flag: boolean;
  review_status: PayReviewStatus;
  revision_no: number;
  reason: string;
  evidence_ref: string;
  reviewer_id: string | null;
  reviewed_at: string | null;
  created_by: string;
  created_at: string;
};

export type PayAdvanceRow = {
  id: string;
  advance_ref: string;
  worker_id: string;
  cf_project_id: string | null;
  disbursement_txn_id: string | null;
  principal_cents: number;
  recovered_cents: number;
  installment_cap_cents: number;
  legal_basis_note: string;
  status: 'pending_review' | 'approved' | 'closed';
};

export type PayRunRow = {
  id: string;
  run_ref: string;
  employer_name: string;
  pay_group: string;
  period_start: string;
  period_end: string;
  payday: string;
  revision_no: number;
  status: PayRunStatus;
  preparer_id: string;
  approver_id: string | null;
  approved_at: string | null;
  locked_at: string | null;
  total_gross_cents: number;
  total_deductions_cents: number;
  total_advance_recovery_cents: number;
  total_net_cents: number;
  total_employer_cost_cents: number;
  exception_count: number;
  finance_forecast_item_id: string | null;
  notes: string;
  created_at: string;
};

export type PayStatementLine = {
  code: string;
  label: string;
  kind: 'earning' | 'deduction' | 'advance_recovery' | 'employer_cost';
  projectCode?: string;
  workCode?: string;
  unitsLabel: string;
  rateCents: number;
  amountCents: number;
  ruleRef?: string;
};

export type PayProjectSplit = {
  projectCode: string;
  projectName: string;
  workCode: string;
  regularMinutes: number;
  overtimeMinutes: number;
  earningsCents: number;
  employerCostCents: number;
  totalProjectLaborCents: number;
};

export type PayStatementRow = {
  id: string;
  statement_ref: string;
  run_id: string;
  worker_id: string;
  revision_no: number;
  parent_statement_id: string | null;
  regular_minutes: number;
  overtime_minutes: number;
  gross_cents: number;
  employee_deductions_cents: number;
  advance_recovery_cents: number;
  net_pay_cents: number;
  employer_cost_cents: number;
  project_labor_cost_cents: number;
  advance_balance_after_cents: number;
  lines_json: PayStatementLine[];
  project_splits_json: PayProjectSplit[];
  source_segment_revisions: Record<string, number>;
  payment_status: 'unpaid' | 'submitted' | 'settled' | 'failed' | 'unclaimed';
  dispute_note: string;
  created_at: string;
};

export type PayPaymentRow = {
  id: string;
  payment_ref: string;
  run_id: string;
  statement_id: string;
  worker_id: string;
  funding_account_id: string | null;
  channel: PayChannel;
  attempt_no: number;
  retry_of_payment_id: string | null;
  expected_amount_cents: number;
  settled_amount_cents: number;
  status: PayPaymentStatus;
  bank_reference: string;
  batch_debit_ref: string;
  settlement_idempotency_key: string | null;
  cash_flow_txn_id: string | null;
  cash_transfer_txn_id: string | null;
  proof_refs: string[];
  custodian_name: string;
  voucher_no: string;
  failure_reason: string;
  released_by: string | null;
  settled_at: string | null;
  created_at: string;
};

export type PayDisputeRow = {
  id: string;
  dispute_ref: string;
  worker_id: string;
  statement_id: string | null;
  segment_id: string | null;
  category: 'time_discrepancy' | 'payslip_discrepancy' | 'tool_custody_followup' | 'other';
  description: string;
  owner_name: string;
  due_date: string | null;
  status: 'open' | 'in_review' | 'resolved';
  resolution_note: string;
  reported_by: string;
  created_at: string;
};

export const ENGAGEMENT_LABELS: Record<PayEngagementType, string> = {
  daily_employee: 'Daily-paid employee',
  monthly_employee: 'Monthly-paid employee',
  piece_work_review: 'Piece-work (requires HR/Payroll classification)',
  subcontractor_coord: 'Subcontractor crew (site coordination only)',
};

export const REVIEW_STATUS_LABELS: Record<PayReviewStatus, string> = {
  needs_confirmation: 'Needs confirmation',
  pending_review: 'Pending review',
  site_verified: 'Site verified',
  payroll_approved: 'Payroll approved',
  disputed: 'Disputed',
  locked: 'Locked',
};

export const RUN_STATUS_LABELS: Record<PayRunStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  locked: 'Locked',
  submitted: 'Submitted',
  partly_settled: 'Partly settled',
  reconciled: 'Reconciled',
  adjusted: 'Adjusted',
};

export const PAYMENT_STATUS_LABELS: Record<PayPaymentStatus, string> = {
  pending: 'Pending',
  submitted: 'Submitted',
  unknown_pending: 'Result unknown (verify before retry)',
  settled: 'Settled',
  failed: 'Failed',
  returned: 'Returned',
  unclaimed: 'Unclaimed cash',
};

export function formatMinutesAsHours(mins: number): string {
  const hrs = mins / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(2).replace(/\.?0+$/, '')}h`;
}

export function parseHhMmToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

// ============================================================================
// P01: ROSTER IMPORT PREVIEW & DUPLICATE ID FLAGGING
// ============================================================================
export type RosterImportRow = {
  employeeCode: string;
  fullName: string;
  trade: string;
  projectCode?: string;
  dailyRateCents?: number;
};

export function previewRosterImport(
  incoming: RosterImportRow[],
  existingCodes: string[],
): {
  uniqueProfiles: RosterImportRow[];
  flaggedDuplicates: Array<{ employeeCode: string; reason: string }>;
  flaggedWarnings: Array<{ employeeCode: string; reason: string }>;
} {
  const existingSet = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  const seen = new Set<string>();
  const uniqueProfiles: RosterImportRow[] = [];
  const flaggedDuplicates: Array<{ employeeCode: string; reason: string }> = [];
  const flaggedWarnings: Array<{ employeeCode: string; reason: string }> = [];

  for (const row of incoming) {
    const code = row.employeeCode.trim().toUpperCase();
    if (!code) {
      flaggedWarnings.push({ employeeCode: '(blank)', reason: 'Missing employee ID.' });
      continue;
    }
    if (existingSet.has(code) || seen.has(code)) {
      flaggedDuplicates.push({
        employeeCode: code,
        reason: existingSet.has(code)
          ? `Employee ID ${code} already exists in the roster.`
          : `Employee ID ${code} appears more than once in this import batch.`,
      });
      continue;
    }
    seen.add(code);
    uniqueProfiles.push({ ...row, employeeCode: code });
    if (!row.projectCode?.trim()) {
      flaggedWarnings.push({ employeeCode: code, reason: 'Missing initial site assignment.' });
    }
    if (!row.dailyRateCents || row.dailyRateCents <= 0) {
      flaggedWarnings.push({ employeeCode: code, reason: 'Missing approved compensation rate.' });
    }
  }

  return { uniqueProfiles, flaggedDuplicates, flaggedWarnings };
}

// ============================================================================
// P02: OFFLINE PUNCH IDEMPOTENCY & CONFLICT DETECTION
// ============================================================================
export type TimeEventSubmission = {
  idempotencyKey: string;
  workerId: string;
  workDate: string;
  eventType: PayTimeEventType;
  localTimeText: string;
};

export function deduplicateOfflineTimeEvent(
  existing: TimeEventSubmission[],
  incoming: TimeEventSubmission,
): { ok: boolean; reused: boolean; conflict?: string; events: TimeEventSubmission[] } {
  const found = existing.find((e) => e.idempotencyKey === incoming.idempotencyKey);
  if (found) {
    const same =
      found.workerId === incoming.workerId &&
      found.workDate === incoming.workDate &&
      found.eventType === incoming.eventType &&
      found.localTimeText === incoming.localTimeText;
    if (!same) {
      return {
        ok: false,
        reused: false,
        conflict: `Conflicting payload for idempotency key ${incoming.idempotencyKey}.`,
        events: existing,
      };
    }
    return { ok: true, reused: true, events: existing };
  }
  return { ok: true, reused: false, events: [...existing, incoming] };
}

// ============================================================================
// P03 / P06 / P07 / P08: DAILY SEGMENT EVALUATION (ZERO FABRICATED HOURS)
// ============================================================================
export function evaluateDailyAttendanceSegment(params: {
  timeIn: string;
  timeOut?: string | null;
  breakOut?: string | null;
  breakBack?: string | null;
  verifiedUnpaidBreakMinutes?: number;
  standardWorkdayMinutes?: number;
  otPreAuthorized?: boolean;
  standbyMinutes?: number;
  paidLeaveMinutes?: number;
  crossesMidnight?: boolean;
}): {
  status: PayReviewStatus;
  isMissingCheckout: boolean;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  unpaidBreakMinutes: number;
  flags: string[];
} {
  const flags: string[] = [];
  const start = parseHhMmToMinutes(params.timeIn);
  const stdMins = params.standardWorkdayMinutes ?? 480; // 8 hours

  // P03: Missing checkout -> Needs confirmation, NEVER fabricate hours or automatic absence!
  if (!params.timeOut || !params.timeOut.trim()) {
    flags.push('Missing checkout — needs confirmation (no fabricated hours).');
    return {
      status: 'needs_confirmation',
      isMissingCheckout: true,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      unpaidBreakMinutes: 0,
      flags,
    };
  }

  const rawEnd = parseHhMmToMinutes(params.timeOut);
  if (start === null || rawEnd === null) {
    flags.push('Invalid 24-hour time format.');
    return {
      status: 'needs_confirmation',
      isMissingCheckout: false,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      unpaidBreakMinutes: 0,
      flags,
    };
  }

  const end = rawEnd <= start && params.crossesMidnight ? rawEnd + 1440 : rawEnd;
  if (end <= start) {
    flags.push('Out-of-sequence punch: checkout is not after time-in.');
    return {
      status: 'disputed',
      isMissingCheckout: false,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      unpaidBreakMinutes: 0,
      flags,
    };
  }

  let unpaidBreak = params.verifiedUnpaidBreakMinutes ?? 0;
  if (params.breakOut && params.breakBack) {
    const bStart = parseHhMmToMinutes(params.breakOut);
    const bEnd = parseHhMmToMinutes(params.breakBack);
    if (bStart !== null && bEnd !== null && bEnd > bStart) {
      unpaidBreak = bEnd - bStart;
    } else {
      flags.push('Break interval is invalid or overlapping.');
    }
  }

  // P08: Rain standby or paid leave overlapping active work -> flag & never double-count minutes!
  if ((params.paidLeaveMinutes ?? 0) > 0 && end > start) {
    flags.push('Paid leave overlaps recorded work — resolve classification to prevent duplicate minutes.');
  }
  if ((params.standbyMinutes ?? 0) > 0) {
    flags.push(`Rain/shutdown standby (${params.standbyMinutes}m) flagged for pay decision.`);
  }

  const grossSpan = end - start;
  const workedMinutes = Math.max(0, grossSpan - unpaidBreak);
  const regularMinutes = Math.min(stdMins, workedMinutes);
  const overtimeMinutes = Math.max(0, workedMinutes - stdMins);

  // P07: Extra work without prior authorization retains all worked minutes & opens review
  if (overtimeMinutes > 0 && !params.otPreAuthorized) {
    flags.push('Extra time worked without prior authorization — actual hours retained for documented pay review.');
  }

  const status: PayReviewStatus =
    flags.length > 0 ? 'pending_review' : 'site_verified';

  return {
    status,
    isMissingCheckout: false,
    workedMinutes,
    regularMinutes,
    overtimeMinutes,
    unpaidBreakMinutes: unpaidBreak,
    flags,
  };
}

// ============================================================================
// P04 / P05 / P09: COMBINED EMPLOYEE DAY ACROSS SITES & MIDNIGHT BOUNDARIES
// ============================================================================
export type SiteIntervalInput = {
  segmentId: string;
  shiftId: string;
  workDate: string;
  projectCode: string;
  workCode: string;
  startMinuteOfDay: number; // 0..1439
  endMinuteOfDay: number; // may exceed 1440 if crossing midnight (e.g., 1680 = 04:00 next day)
  unpaidBreakMinutes: number;
  dayType: PayDayType;
  nextDayType?: PayDayType;
};

export function evaluateCombinedEmployeeDay(
  intervals: SiteIntervalInput[],
  standardWorkdayMinutes = 480,
): {
  hasOverlap: boolean;
  overlapPairs: Array<[string, string]>;
  totalWorkedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  datedSegments: Array<{
    shiftId: string;
    dateSide: 'same_day' | 'next_day';
    dayType: PayDayType;
    minutes: number;
    projectCode: string;
  }>;
} {
  const sorted = [...intervals].sort((a, b) => a.startMinuteOfDay - b.startMinuteOfDay);
  const overlapPairs: Array<[string, string]> = [];

  // P04: Detect overlapping intervals across sites
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      if (sorted[j].startMinuteOfDay < sorted[i].endMinuteOfDay) {
        overlapPairs.push([sorted[i].segmentId, sorted[j].segmentId]);
      }
    }
  }

  // P05 & P09: Sum combined worked minutes (zero duplicate counting on overlap -> caller blocks pay!)
  let totalWorkedMinutes = 0;
  const datedSegments: Array<{
    shiftId: string;
    dateSide: 'same_day' | 'next_day';
    dayType: PayDayType;
    minutes: number;
    projectCode: string;
  }> = [];

  for (const iv of sorted) {
    const netMins = Math.max(0, iv.endMinuteOfDay - iv.startMinuteOfDay - iv.unpaidBreakMinutes);
    totalWorkedMinutes += netMins;

    // P09: Overnight shift crossing midnight (1440) keeps one shiftId & splits into dated segments
    if (iv.endMinuteOfDay > 1440 && iv.startMinuteOfDay < 1440) {
      const preMidnightGross = 1440 - iv.startMinuteOfDay;
      const postMidnightGross = iv.endMinuteOfDay - 1440;
      const breakPre = Math.min(iv.unpaidBreakMinutes, preMidnightGross);
      const breakPost = iv.unpaidBreakMinutes - breakPre;

      datedSegments.push({
        shiftId: iv.shiftId,
        dateSide: 'same_day',
        dayType: iv.dayType,
        minutes: Math.max(0, preMidnightGross - breakPre),
        projectCode: iv.projectCode,
      });
      datedSegments.push({
        shiftId: iv.shiftId,
        dateSide: 'next_day',
        dayType: iv.nextDayType ?? iv.dayType,
        minutes: Math.max(0, postMidnightGross - breakPost),
        projectCode: iv.projectCode,
      });
    } else {
      datedSegments.push({
        shiftId: iv.shiftId,
        dateSide: 'same_day',
        dayType: iv.dayType,
        minutes: netMins,
        projectCode: iv.projectCode,
      });
    }
  }

  const regularMinutes = Math.min(standardWorkdayMinutes, totalWorkedMinutes);
  const overtimeMinutes = Math.max(0, totalWorkedMinutes - standardWorkdayMinutes);

  return {
    hasOverlap: overlapPairs.length > 0,
    overlapPairs,
    totalWorkedMinutes,
    regularMinutes,
    overtimeMinutes,
    datedSegments,
  };
}

// ============================================================================
// P10 / P23: DATED RATE RESOLUTION & MISSING RULE MANUAL FALLBACK
// ============================================================================
export function resolveApplicableRateForDate(
  rates: PayWorkerRateRow[],
  workDate: string,
): { ok: true; rate: PayWorkerRateRow } | { ok: false; requiresManualFallback: true; reason: string } {
  const approved = rates.filter(
    (r) =>
      r.status === 'approved' &&
      r.effective_from <= workDate &&
      (r.effective_to === null || r.effective_to >= workDate),
  );

  if (approved.length === 0) {
    return {
      ok: false,
      requiresManualFallback: true,
      reason: `No approved pay rate effective on ${workDate}. Routed to payroll review & manual fallback.`,
    };
  }

  // Pick the most recent effective_from on or before workDate
  approved.sort((a, b) => b.effective_from.localeCompare(a.effective_from));
  return { ok: true, rate: approved[0] };
}

// ============================================================================
// P11: CUMULATIVE MONTHLY CONTRIBUTION RECONCILIATION (TWO CUTOFFS)
// ============================================================================
export function reconcileMonthlyStatutoryContribution(params: {
  cutoff1BaseCents: number;
  cutoff2BaseCents: number;
  monthlyCapCents: number;
  rateDecimal: number; // e.g. 0.045
  alreadyDeductedInMonthCents: number;
}): {
  cumulativeBaseCents: number;
  cappedMonthlyBaseCents: number;
  targetMonthlyTotalCents: number;
  cutoff2DeductionCents: number;
} {
  const cumulativeBaseCents = Math.max(0, params.cutoff1BaseCents + params.cutoff2BaseCents);
  const cappedMonthlyBaseCents = Math.min(cumulativeBaseCents, params.monthlyCapCents);
  const targetMonthlyTotalCents = Math.round(cappedMonthlyBaseCents * params.rateDecimal);
  const cutoff2DeductionCents = Math.max(
    0,
    targetMonthlyTotalCents - Math.max(0, params.alreadyDeductedInMonthCents),
  );

  return {
    cumulativeBaseCents,
    cappedMonthlyBaseCents,
    targetMonthlyTotalCents,
    cutoff2DeductionCents,
  };
}

// ============================================================================
// P12 / P13 / P14: EXACT CENTAVO STATEMENT & MULTI-SITE PROJECT ALLOCATION
// ============================================================================
export type WorkSegmentPayInput = {
  workDate: string;
  projectCode: string;
  projectName: string;
  workCode: string;
  regularMinutes: number;
  overtimeMinutes: number;
  dailyRateCents: number;
  hourlyDivisor?: number; // default 8
  otMultiplier?: number; // default 1.25
  ruleRef?: string;
};

export function computeMultiSiteEmployeeStatement(params: {
  segments: WorkSegmentPayInput[];
  employeeDeductionsCents: number;
  requestedAdvanceRecoveryCents: number;
  eligibleAdvanceBalanceCents: number;
  employerCostCents: number;
  flaggedMissingToolsCount?: number;
}): {
  regularMinutes: number;
  overtimeMinutes: number;
  regularPayCents: number;
  overtimePayCents: number;
  grossCents: number;
  employeeDeductionsCents: number;
  advanceRecoveryCents: number;
  advanceExcessBlockedCents: number;
  advanceBalanceAfterCents: number;
  netPayCents: number;
  employerCostCents: number;
  projectLaborCostCents: number;
  projectSplits: PayProjectSplit[];
  toolCustodyReviewRequired: boolean;
  toolWageDeductionCents: number; // ALWAYS 0 (P14!)
  reconcilesToCentavo: boolean;
} {
  let regularMinutes = 0;
  let overtimeMinutes = 0;
  let regularPayCents = 0;
  let overtimePayCents = 0;

  const byProject = new Map<string, PayProjectSplit>();

  for (const seg of params.segments) {
    const divisor = seg.hourlyDivisor ?? 8;
    const otMult = seg.otMultiplier ?? 1.25;
    const hourlyExact = seg.dailyRateCents / divisor;
    const regCents = Math.round((hourlyExact * seg.regularMinutes) / 60);
    const otCents = Math.round((hourlyExact * otMult * seg.overtimeMinutes) / 60);

    regularMinutes += seg.regularMinutes;
    overtimeMinutes += seg.overtimeMinutes;
    regularPayCents += regCents;
    overtimePayCents += otCents;

    const key = `${seg.projectCode}::${seg.workCode}`;
    const prev = byProject.get(key) ?? {
      projectCode: seg.projectCode,
      projectName: seg.projectName,
      workCode: seg.workCode,
      regularMinutes: 0,
      overtimeMinutes: 0,
      earningsCents: 0,
      employerCostCents: 0,
      totalProjectLaborCents: 0,
    };
    prev.regularMinutes += seg.regularMinutes;
    prev.overtimeMinutes += seg.overtimeMinutes;
    prev.earningsCents += regCents + otCents;
    byProject.set(key, prev);
  }

  const grossCents = regularPayCents + overtimePayCents;
  const employeeDeductionsCents = Math.max(0, Math.round(params.employeeDeductionsCents));

  // P13: Cap advance recovery at eligible remaining advance balance!
  const requestedAdv = Math.max(0, Math.round(params.requestedAdvanceRecoveryCents));
  const eligibleAdv = Math.max(0, Math.round(params.eligibleAdvanceBalanceCents));
  const advanceRecoveryCents = Math.min(requestedAdv, eligibleAdv);
  const advanceExcessBlockedCents = Math.max(0, requestedAdv - eligibleAdv);
  const advanceBalanceAfterCents = Math.max(0, eligibleAdv - advanceRecoveryCents);

  // P14: Missing inventory tool NEVER triggers an automatic wage deduction!
  const toolCustodyReviewRequired = (params.flaggedMissingToolsCount ?? 0) > 0;
  const toolWageDeductionCents = 0;

  const netPayCents = grossCents - employeeDeductionsCents - advanceRecoveryCents;
  const employerCostCents = Math.max(0, Math.round(params.employerCostCents));
  const projectLaborCostCents = grossCents + employerCostCents;

  // Deterministic centavo allocation of employerCostCents by regularMinutes (largest-remainder / deterministic last)
  const splits = Array.from(byProject.values()).sort((a, b) =>
    a.projectCode.localeCompare(b.projectCode),
  );
  if (splits.length > 0 && employerCostCents > 0) {
    let allocated = 0;
    const totalBasis =
      regularMinutes > 0
        ? regularMinutes
        : splits.reduce((s, p) => s + p.earningsCents, 0);

    splits.forEach((p, idx) => {
      if (idx === splits.length - 1) {
        p.employerCostCents = employerCostCents - allocated;
      } else {
        const shareWeight = regularMinutes > 0 ? p.regularMinutes : p.earningsCents;
        const share =
          totalBasis > 0 ? Math.round((employerCostCents * shareWeight) / totalBasis) : 0;
        p.employerCostCents = share;
        allocated += share;
      }
      p.totalProjectLaborCents = p.earningsCents + p.employerCostCents;
    });
  } else {
    for (const p of splits) {
      p.totalProjectLaborCents = p.earningsCents;
    }
  }

  const splitsSum = splits.reduce((s, p) => s + p.totalProjectLaborCents, 0);
  // Reconciliation check: Net + (Emp Ded + Employer Cost) + Advance Recovery === Project Labor Cost
  const cashAndLiabilitiesSum =
    netPayCents + (employeeDeductionsCents + employerCostCents) + advanceRecoveryCents;
  const reconcilesToCentavo =
    splitsSum === projectLaborCostCents && cashAndLiabilitiesSum === projectLaborCostCents;

  return {
    regularMinutes,
    overtimeMinutes,
    regularPayCents,
    overtimePayCents,
    grossCents,
    employeeDeductionsCents,
    advanceRecoveryCents,
    advanceExcessBlockedCents,
    advanceBalanceAfterCents,
    netPayCents,
    employerCostCents,
    projectLaborCostCents,
    projectSplits: splits,
    toolCustodyReviewRequired,
    toolWageDeductionCents,
    reconcilesToCentavo,
  };
}

// ============================================================================
// P15 / P16: STALE REVISION GUARD & TWO-PERSON / PRIVATE PAYSLIP SECURITY
// ============================================================================
export function checkStaleApprovalInvalidation(params: {
  snapshotRevisions: Record<string, number>;
  currentRevisions: Record<string, number>;
}): { valid: boolean; staleSegmentIds: string[] } {
  const staleSegmentIds: string[] = [];
  for (const [segId, snapRev] of Object.entries(params.snapshotRevisions)) {
    if ((params.currentRevisions[segId] ?? snapRev) !== snapRev) {
      staleSegmentIds.push(segId);
    }
  }
  return { valid: staleSegmentIds.length === 0, staleSegmentIds };
}

export function validatePayrollAccessAndApproval(params: {
  action: 'approve_run' | 'view_payslip';
  actorUserId: string;
  actorRole: UserRole;
  preparerUserId?: string;
  statementOwnerUserId?: string | null;
}): { allowed: boolean; auditEventType?: string; reason?: string } {
  if (params.action === 'approve_run') {
    if (params.actorRole !== 'admin') {
      return {
        allowed: false,
        auditEventType: 'approval_denied_role',
        reason: 'Only an authorized Admin approver can approve and lock a payroll run.',
      };
    }
    if (params.preparerUserId && params.actorUserId === params.preparerUserId) {
      return {
        allowed: false,
        auditEventType: 'self_approval_blocked',
        reason: 'Preparer cannot approve their own payroll run. Assign a second authorized reviewer.',
      };
    }
    return { allowed: true };
  }

  // view_payslip (P16): Admin/Payroll or strictly the worker's own linked user profile
  if (params.actorRole === 'admin' || params.actorRole === 'encoder') {
    return { allowed: true };
  }
  if (params.statementOwnerUserId && params.statementOwnerUserId === params.actorUserId) {
    return { allowed: true };
  }
  return {
    allowed: false,
    auditEventType: 'unauthorized_payslip_access_denied',
    reason: 'Access denied: employees may view only their own private payslips.',
  };
}

// ============================================================================
// P17 / P18 / P19 / P20 / P21 / P22 / P24: SETTLEMENT, ADJUSTMENTS & ACCESS
// ============================================================================
export function evaluatePaymentSubmissionGuard(priorAttempts: Array<{ status: PayPaymentStatus }>): {
  canSubmitNewAttempt: boolean;
  reason?: string;
} {
  if (priorAttempts.some((a) => a.status === 'settled')) {
    return { canSubmitNewAttempt: false, reason: 'Obligation is already settled.' };
  }
  if (priorAttempts.some((a) => a.status === 'submitted' || a.status === 'unknown_pending')) {
    return {
      canSubmitNewAttempt: false,
      reason: 'Prior payment attempt result is still pending or unknown. Verify bank status before retrying.',
    };
  }
  return { canSubmitNewAttempt: true };
}

export function reconcilePartialPaydaySettlement(
  payments: Array<{ id: string; expectedCents: number; status: PayPaymentStatus }>,
) {
  const approvedTotalCents = payments.reduce((s, p) => s + p.expectedCents, 0);
  const settledTotalCents = payments
    .filter((p) => p.status === 'settled')
    .reduce((s, p) => s + p.expectedCents, 0);
  const outstandingTotalCents = approvedTotalCents - settledTotalCents;
  const retryableIds = payments
    .filter((p) => p.status === 'failed' || p.status === 'returned')
    .map((p) => p.id);

  return {
    approvedTotalCents,
    settledTotalCents,
    outstandingTotalCents,
    retryableIds,
  };
}

export function deduplicateSettlementAndProofs(params: {
  existingSettlementKeys: string[];
  existingProofRefs: string[];
  incomingSettlementKey: string;
  incomingProofRefs: string[];
}): {
  shouldPostCashOutflow: boolean;
  mergedProofRefs: string[];
} {
  const alreadyPosted = params.existingSettlementKeys.includes(params.incomingSettlementKey);
  const mergedProofRefs = Array.from(
    new Set([...params.existingProofRefs, ...params.incomingProofRefs.filter(Boolean)]),
  );
  return {
    shouldPostCashOutflow: !alreadyPosted,
    mergedProofRefs,
  };
}

// P20: Cash payroll = 1 internal transfer (bank -> site cash) + 1 wage outflow (site cash -> worker)
export function buildCashPayrollLedgerLegs(params: {
  bankAccountId: string;
  siteCashAccountId: string;
  netPayCents: number;
  voucherNo: string;
}) {
  return {
    transferLeg: {
      txnType: 'transfer' as const,
      fromAccountId: params.bankAccountId,
      toAccountId: params.siteCashAccountId,
      amountCents: params.netPayCents,
      isExpense: false,
    },
    wageOutflowLeg: {
      txnType: 'outflow' as const,
      fromAccountId: params.siteCashAccountId,
      amountCents: params.netPayCents,
      voucherNo: params.voucherNo,
      isExpense: true,
    },
    totalWageExpenseCents: params.netPayCents,
  };
}

// P21: Post-lock adjustment preserves original paid statement & produces only the approved delta
export function computePostLockPayAdjustment(params: {
  originalPaidNetCents: number;
  revisedNetCents: number;
  originalRevisionNo: number;
}) {
  const deltaCents = params.revisedNetCents - params.originalPaidNetCents;
  return {
    originalStatementPreserved: true,
    nextRevisionNo: params.originalRevisionNo + 1,
    adjustmentDeltaCents: deltaCents,
    payableDifferenceCents: Math.max(0, deltaCents),
    overpaymentRecoveryCents: Math.max(0, -deltaCents),
  };
}

// P22: Single batch bank debit reconciliation against component employee payments
export function reconcileBankBatchDebit(params: {
  batchDebitCents: number;
  componentPaymentsCents: number[];
  postingMode: 'aggregate_batch' | 'component_rows';
}): {
  balanced: boolean;
  varianceCents: number;
  cashPostingCount: number;
  totalCashPostedCents: number;
} {
  const componentSum = params.componentPaymentsCents.reduce((s, c) => s + c, 0);
  const varianceCents = params.batchDebitCents - componentSum;
  const balanced = varianceCents === 0;
  return {
    balanced,
    varianceCents,
    cashPostingCount: balanced
      ? params.postingMode === 'aggregate_batch'
        ? 1
        : params.componentPaymentsCents.length
      : 0,
    totalCashPostedCents: balanced ? params.batchDebitCents : 0,
  };
}

// P24: Revoking site assignment removes active site roster access while keeping history & /me/payslips
export function evaluateSiteAssignmentRevocation(params: {
  assignmentIsActive: boolean;
  historicalStatementsCount: number;
}) {
  return {
    canPunchAtSite: params.assignmentIsActive,
    historicalStatementsPreservedCount: params.historicalStatementsCount,
    canEmployeeViewOwnHistory: true,
  };
}

// Privacy-safe payment proof download filename (NO bank numbers, NO names, NO amounts!)
export function buildPaymentProofDownloadName(params: {
  dateIso: string;
  runRef: string;
  paymentRef: string;
  channelTag: 'BANK' | 'EWALLET' | 'CHEQUE' | 'CASH';
  seqNo: number;
  ext?: string;
}): string {
  const cleanDate = params.dateIso.replace(/[^0-9-]/g, '').slice(0, 10) || '2026-01-01';
  const cleanRun = params.runRef.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  const cleanPmt = params.paymentRef.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  const seq = String(Math.max(1, params.seqNo)).padStart(2, '0');
  const ext = (params.ext ?? 'pdf').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'pdf';
  return `${cleanDate}_${cleanRun}_${cleanPmt}_${params.channelTag}_${seq}.${ext}`;
}
