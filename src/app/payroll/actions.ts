'use server';

import { revalidatePath } from 'next/cache';
import { parsePhpToCents } from '@/domain/cashflow';
import {
  checkStaleApprovalInvalidation,
  computeMultiSiteEmployeeStatement,
  computePostLockPayAdjustment,
  evaluateCombinedEmployeeDay,
  evaluateDailyAttendanceSegment,
  evaluatePaymentSubmissionGuard,
  parseHhMmToMinutes,
  resolveApplicableRateForDate,
  validatePayrollAccessAndApproval,
  type PayDayType,
  type PayStatementLine,
  type PayWorkerRateRow,
  type SiteIntervalInput,
  type WorkSegmentPayInput,
} from '@/domain/payroll';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type PayActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  ref?: string;
};

function revalidatePayroll() {
  revalidatePath('/payroll');
  revalidatePath('/attendance/today');
  revalidatePath('/attendance/review');
  revalidatePath('/payroll/runs');
  revalidatePath('/payroll/payments');
  revalidatePath('/payroll/settings');
  revalidatePath('/me/payslips');
  revalidatePath('/portal');
  revalidatePath('/cashflow');
}

function getStr(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

function getNum(fd: FormData, key: string): number {
  const n = Number(fd.get(key));
  return Number.isFinite(n) ? n : 0;
}

// ============================================================================
// ROSTER, RATES, RULES & ASSIGNMENTS (P01, P10, P23, P24)
// ============================================================================
export async function saveWorkerAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot add or edit workers.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const employeeCode = getStr(formData, 'employee_code').toUpperCase();
  const fullName = getStr(formData, 'full_name');
  const trade = getStr(formData, 'trade');
  const employerName =
    getStr(formData, 'employer_name') || 'Prime Stallion Construction and Development Inc.';
  const engagementType = getStr(formData, 'engagement_type') || 'daily_employee';
  const payGroup = getStr(formData, 'pay_group') || 'Weekly Daily-Paid';
  const contactPreference = getStr(formData, 'contact_preference');
  const paymentChannel = getStr(formData, 'payment_channel_default') || 'bank_transfer';
  const bankName = getStr(formData, 'bank_name');
  const bankAccountMasked = getStr(formData, 'bank_account_masked');
  const bankBeneficiaryName = getStr(formData, 'bank_beneficiary_name');
  const userProfileId = getStr(formData, 'user_profile_id') || null;
  const startDate = getStr(formData, 'effective_start_date') || getManilaTodayIso();

  if (!employeeCode || !fullName) {
    return { ok: false, error: 'Employee ID and full name are required.' };
  }

  // P01: Check for existing duplicate employee ID before inserting
  const { data: existing } = await supabase
    .from('pay_workers')
    .select('id, employee_code, full_name')
    .eq('employee_code', employeeCode)
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      error: `Duplicate employee ID blocked: ${employeeCode} already belongs to ${existing.full_name}.`,
    };
  }

  const { error } = await supabase.from('pay_workers').insert({
    employee_code: employeeCode,
    full_name: fullName,
    trade,
    employer_name: employerName,
    engagement_type: engagementType,
    pay_group: payGroup,
    contact_preference: contactPreference,
    payment_channel_default: paymentChannel,
    bank_name: bankName,
    bank_account_masked: bankAccountMasked,
    bank_beneficiary_name: bankBeneficiaryName,
    user_profile_id: userProfileId,
    effective_start_date: startDate,
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return { ok: true, message: `Added worker ${employeeCode} · ${fullName}.` };
}

export async function saveWorkerRateAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin/Payroll Approvers can save compensation rates.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const workerId = getStr(formData, 'worker_id');
  const payBasis = getStr(formData, 'pay_basis') || 'daily';
  const rateCents = parsePhpToCents(getStr(formData, 'daily_rate_php'), false, false);
  const divisor = getNum(formData, 'hourly_divisor') || 8;
  const otMult = getNum(formData, 'ot_ordinary_multiplier') || 1.25;
  const effectiveFrom = getStr(formData, 'effective_from') || getManilaTodayIso();
  const wageOrderRef = getStr(formData, 'wage_order_ref');
  const notes = getStr(formData, 'notes');

  if (!workerId || !rateCents || rateCents <= 0) {
    return { ok: false, error: 'Select a worker and enter a positive daily/base rate in PHP.' };
  }

  const { error } = await supabase.from('pay_worker_rates').insert({
    worker_id: workerId,
    pay_basis: payBasis,
    daily_rate_cents: rateCents,
    hourly_divisor: divisor,
    ot_ordinary_multiplier: otMult,
    effective_from: effectiveFrom,
    wage_order_ref: wageOrderRef,
    status: 'approved',
    notes,
    created_by: session.userId,
    approved_by: session.userId,
    approved_at: new Date().toISOString(),
  });

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return { ok: true, message: `Saved effective rate from ${effectiveFrom}.` };
}

export async function savePayRuleAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin users can register pay rule references.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const ruleCode = getStr(formData, 'rule_code').toUpperCase();
  const category = getStr(formData, 'category') || 'wage_order';
  const jurisdiction = getStr(formData, 'jurisdiction') || 'CALABARZON / Region IV-A';
  const sourceReference = getStr(formData, 'source_reference');
  const effectiveFrom = getStr(formData, 'effective_from') || getManilaTodayIso();
  const notes = getStr(formData, 'notes');

  if (!ruleCode || !sourceReference) {
    return { ok: false, error: 'Rule code and official agency/order reference are required.' };
  }

  const { error } = await supabase.from('pay_rule_versions').upsert(
    {
      rule_code: ruleCode,
      category,
      jurisdiction,
      source_reference: sourceReference,
      effective_from: effectiveFrom,
      notes,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    },
    { onConflict: 'rule_code' },
  );

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return { ok: true, message: `Saved rule reference ${ruleCode}.` };
}

export async function saveAssignmentAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot manage site assignments.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const workerId = getStr(formData, 'worker_id');
  const cfProjectId = getStr(formData, 'cf_project_id') || null;
  let projectCode = getStr(formData, 'project_code').toUpperCase();
  let projectName = getStr(formData, 'project_name');
  const workCode = getStr(formData, 'work_code').toUpperCase();
  const crewName = getStr(formData, 'crew_name');
  const foremanName = getStr(formData, 'foreman_name');
  const shiftStart = getStr(formData, 'default_shift_start') || '08:00';
  const shiftEnd = getStr(formData, 'default_shift_end') || '17:00';

  if (!workerId) return { ok: false, error: 'Select a worker.' };

  if (cfProjectId) {
    const { data: proj } = await supabase
      .from('cf_projects')
      .select('code, name')
      .eq('id', cfProjectId)
      .maybeSingle();
    if (proj) {
      projectCode = projectCode || proj.code;
      projectName = projectName || proj.name;
    }
  }

  if (!projectCode) return { ok: false, error: 'Select a project or enter a project code.' };

  const { error } = await supabase.from('pay_assignments').insert({
    worker_id: workerId,
    cf_project_id: cfProjectId,
    project_code: projectCode,
    project_name: projectName || projectCode,
    work_code: workCode || 'GEN-01',
    crew_name: crewName,
    foreman_name: foremanName,
    default_shift_start: shiftStart,
    default_shift_end: shiftEnd,
    effective_from: getManilaTodayIso(),
    is_active: true,
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return { ok: true, message: `Assigned worker to ${projectCode} (${workCode || 'GEN-01'}).` };
}

export async function revokeAssignmentAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot revoke assignments.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const assignmentId = getStr(formData, 'assignment_id');
  if (!assignmentId) return { ok: false, error: 'Assignment ID required.' };

  // P24: Revoke site access while preserving all prior attendance & payslips
  const { error } = await supabase
    .from('pay_assignments')
    .update({
      is_active: false,
      effective_to: getManilaTodayIso(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', assignmentId);

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return {
    ok: true,
    message: 'Site assignment ended. Historical attendance and private payslip access are preserved.',
  };
}

export async function saveAdvanceAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/settings' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin/Finance users can record cash advances.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const workerId = getStr(formData, 'worker_id');
  const principalCents = parsePhpToCents(getStr(formData, 'principal_php'), false, false);
  const installmentCapCents =
    parsePhpToCents(getStr(formData, 'installment_cap_php'), true, false) ?? 0;
  const legalBasis = getStr(formData, 'legal_basis_note');

  if (!workerId || !principalCents || principalCents <= 0) {
    return { ok: false, error: 'Select a worker and enter a positive advance amount.' };
  }

  const ref = `ADV-${String(Date.now()).slice(-5)}`;
  const { error } = await supabase.from('pay_advances').insert({
    advance_ref: ref,
    worker_id: workerId,
    principal_cents: principalCents,
    recovered_cents: 0,
    installment_cap_cents: installmentCapCents,
    legal_basis_note: legalBasis || 'Authorized written employee advance schedule',
    status: 'approved',
    created_by: session.userId,
    approved_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return { ok: true, ref, message: `Recorded cash advance ${ref}.` };
}

// ============================================================================
// DAILY FIELD ATTENDANCE & EXCEPTION REVIEW (P02–P09, P15)
// ============================================================================
export async function recordDailyAttendanceAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/attendance/today' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot record crew attendance.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const workerId = getStr(formData, 'worker_id');
  const assignmentId = getStr(formData, 'assignment_id') || null;
  const cfProjectId = getStr(formData, 'cf_project_id') || null;
  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const workCode = getStr(formData, 'work_code').toUpperCase() || 'GEN-01';
  const workDate = getStr(formData, 'work_date') || getManilaTodayIso();
  const dayType = (getStr(formData, 'day_type') || 'ordinary') as PayDayType;
  const timeIn = getStr(formData, 'time_in');
  const breakOut = getStr(formData, 'break_out');
  const breakBack = getStr(formData, 'break_back');
  const timeOut = getStr(formData, 'time_out');
  const standbyMinutes = Math.max(0, Math.round(getNum(formData, 'standby_minutes')));
  const leaveCategory = getStr(formData, 'leave_category');
  const otPreAuth = getStr(formData, 'ot_pre_authorized') === 'true';
  const otAuthRef = getStr(formData, 'ot_auth_ref');
  const crossesMidnight = getStr(formData, 'crosses_midnight') === 'true';
  const reason = getStr(formData, 'reason');
  const idempotencyKey =
    getStr(formData, 'idempotency_key') ||
    `ev:${workerId}:${workDate}:${projectCode}:${timeIn}:${timeOut}`;

  if (!workerId || !projectCode || !timeIn) {
    return { ok: false, error: 'Select a worker, site/project, and actual time-in (24-hour HH:MM).' };
  }

  // P02: Record immutable field time event idempotently via RPC
  const { data: evRes, error: evErr } = await supabase.rpc('pay_record_time_event', {
    p_idempotency_key: idempotencyKey,
    p_worker_id: workerId,
    p_assignment_id: assignmentId,
    p_cf_project_id: cfProjectId,
    p_project_code: projectCode,
    p_work_code: workCode,
    p_work_date: workDate,
    p_event_type: timeOut ? 'time_out' : 'time_in',
    p_local_time_text: timeOut ? `${timeIn}-${timeOut}` : timeIn,
    p_device_id: 'web-mobile',
    p_source_channel: 'mobile_foreman',
    p_notes: reason,
  });

  if (evErr) return { ok: false, error: evErr.message };
  const reused = Boolean((evRes as { reused?: boolean } | null)?.reused);
  if (reused) {
    return {
      ok: true,
      message: 'Offline retry detected — original attendance record preserved with zero duplicate.',
    };
  }

  // Evaluate daily segment rules (P03 missing checkout, P06 break deduction, P07 unapproved OT, P08 standby/leave)
  const evalRes = evaluateDailyAttendanceSegment({
    timeIn,
    timeOut: timeOut || null,
    breakOut: breakOut || null,
    breakBack: breakBack || null,
    otPreAuthorized: otPreAuth,
    standbyMinutes,
    paidLeaveMinutes: leaveCategory === 'paid_leave' ? 480 : 0,
    crossesMidnight,
  });

  // P04: Check for overlapping time intervals across other sites on the same day!
  const { data: sameDaySegs } = await supabase
    .from('pay_time_segments')
    .select('*')
    .eq('worker_id', workerId)
    .eq('work_date', workDate);

  let hasOverlap = false;
  const startMin = parseHhMmToMinutes(timeIn);
  const rawEndMin = timeOut ? parseHhMmToMinutes(timeOut) : null;
  if (startMin !== null && rawEndMin !== null && sameDaySegs && sameDaySegs.length > 0) {
    const intervals: SiteIntervalInput[] = sameDaySegs
      .filter((s) => s.time_in_text && s.time_out_text)
      .map((s) => {
        const sIn = parseHhMmToMinutes(s.time_in_text) ?? 0;
        const sOut = parseHhMmToMinutes(s.time_out_text) ?? sIn;
        return {
          segmentId: s.id,
          shiftId: s.shift_id || s.id,
          workDate: s.work_date,
          projectCode: s.project_code,
          workCode: s.work_code,
          startMinuteOfDay: sIn,
          endMinuteOfDay: sOut <= sIn ? sOut + 1440 : sOut,
          unpaidBreakMinutes: Number(s.unpaid_break_minutes ?? 0),
          dayType: s.day_type as PayDayType,
        };
      });
    intervals.push({
      segmentId: 'incoming',
      shiftId: 'incoming',
      workDate,
      projectCode,
      workCode,
      startMinuteOfDay: startMin,
      endMinuteOfDay: rawEndMin <= startMin && crossesMidnight ? rawEndMin + 1440 : rawEndMin,
      unpaidBreakMinutes: evalRes.unpaidBreakMinutes,
      dayType,
    });
    const combined = evaluateCombinedEmployeeDay(intervals);
    hasOverlap = combined.hasOverlap;
  }

  const segRef = `ATT-${workDate.replaceAll('-', '').slice(2)}-${String(Date.now()).slice(-4)}`;
  const reviewStatus = hasOverlap ? 'disputed' : evalRes.status;
  const combinedReason = [reason, ...evalRes.flags, hasOverlap ? 'Overlapping site interval detected (P04).' : '']
    .filter(Boolean)
    .join(' · ');

  const { error: segErr } = await supabase.from('pay_time_segments').insert({
    segment_ref: segRef,
    worker_id: workerId,
    assignment_id: assignmentId,
    cf_project_id: cfProjectId,
    project_code: projectCode,
    project_name: projectName,
    work_code: workCode,
    shift_id: crossesMidnight ? `SHF-${workerId.slice(0, 6)}-${workDate}` : segRef,
    work_date: workDate,
    day_type: dayType,
    time_in_text: timeIn,
    break_out_text: breakOut,
    break_back_text: breakBack,
    time_out_text: timeOut,
    unpaid_break_minutes: evalRes.unpaidBreakMinutes,
    worked_minutes: evalRes.workedMinutes,
    regular_minutes: evalRes.regularMinutes,
    overtime_minutes: evalRes.overtimeMinutes,
    ot_pre_authorized: otPreAuth,
    ot_auth_ref: otAuthRef,
    standby_minutes: standbyMinutes,
    leave_category: leaveCategory,
    is_missing_checkout: evalRes.isMissingCheckout,
    has_overlap_flag: hasOverlap,
    review_status: reviewStatus,
    revision_no: 1,
    reason: combinedReason,
    created_by: session.userId,
  });

  if (segErr) return { ok: false, error: segErr.message };
  revalidatePayroll();
  return {
    ok: true,
    ref: segRef,
    message: evalRes.isMissingCheckout
      ? `Synced ${segRef} — marked Needs confirmation until checkout is recorded.`
      : hasOverlap
        ? `Synced ${segRef} — flagged Disputed due to overlapping hours at another site.`
        : `Synced ${segRef} (${(evalRes.workedMinutes / 60).toFixed(2).replace(/\.?0+$/, '')}h worked).`,
  };
}

export async function reviewTimeSegmentAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/attendance/review' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot review attendance exceptions.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const segmentId = getStr(formData, 'segment_id');
  const expectedRevision = Math.max(1, Math.round(getNum(formData, 'expected_revision')));
  const decision = getStr(formData, 'decision'); // 'verify' | 'payroll_approve' | 'correct' | 'dispute'
  const newTimeOut = getStr(formData, 'time_out');
  const reason = getStr(formData, 'review_reason');

  const { data: seg } = await supabase
    .from('pay_time_segments')
    .select('*')
    .eq('id', segmentId)
    .single();
  if (!seg) return { ok: false, error: 'Attendance segment not found.' };

  // P15: Reject stale revision edits!
  if (Number(seg.revision_no) !== expectedRevision) {
    return {
      ok: false,
      error: `Stale revision detected (expected R${expectedRevision}, current R${seg.revision_no}). Reload and review latest time.`,
    };
  }
  if (seg.review_status === 'locked') {
    return {
      ok: false,
      error: 'Locked payroll periods cannot be edited in place. Create a linked payroll adjustment instead (P21).',
    };
  }

  let nextWorked = Number(seg.worked_minutes);
  let nextRegular = Number(seg.regular_minutes);
  let nextOt = Number(seg.overtime_minutes);
  let nextMissing = Boolean(seg.is_missing_checkout);
  const resolvedOut = newTimeOut || seg.time_out_text;

  if (newTimeOut) {
    const recalc = evaluateDailyAttendanceSegment({
      timeIn: seg.time_in_text,
      timeOut: newTimeOut,
      breakOut: seg.break_out_text || null,
      breakBack: seg.break_back_text || null,
      otPreAuthorized: true,
    });
    nextWorked = recalc.workedMinutes;
    nextRegular = recalc.regularMinutes;
    nextOt = recalc.overtimeMinutes;
    nextMissing = recalc.isMissingCheckout;
  }

  if ((decision === 'verify' || decision === 'payroll_approve') && nextMissing) {
    return { ok: false, error: 'Provide the verified checkout time before approving this shift (P03).' };
  }

  const nextStatus =
    decision === 'payroll_approve'
      ? 'payroll_approved'
      : decision === 'verify' || decision === 'correct'
        ? 'site_verified'
        : 'disputed';

  const nextRev = Number(seg.revision_no) + 1;

  const { error } = await supabase
    .from('pay_time_segments')
    .update({
      time_out_text: resolvedOut,
      worked_minutes: nextWorked,
      regular_minutes: nextRegular,
      overtime_minutes: nextOt,
      is_missing_checkout: nextMissing,
      has_overlap_flag: decision === 'payroll_approve' ? false : seg.has_overlap_flag,
      review_status: nextStatus,
      revision_no: nextRev,
      reason: reason || seg.reason,
      reviewer_id: session.userId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', segmentId);

  if (error) return { ok: false, error: error.message };

  // P15: Editing approved time invalidates any draft/in_review pay runs covering this date!
  await supabase
    .from('pay_runs')
    .update({ status: 'draft', approver_id: null, approved_at: null, updated_at: new Date().toISOString() })
    .in('status', ['in_review'])
    .lte('period_start', seg.work_date)
    .gte('period_end', seg.work_date);

  revalidatePayroll();
  return {
    ok: true,
    message: `Updated ${seg.segment_ref} to ${nextStatus.replaceAll('_', ' ')} (R${nextRev}).`,
  };
}

// ============================================================================
// PAYROLL RUNS, TWO-PERSON APPROVAL & POST-LOCK ADJUSTMENTS (P10–P16, P21, P23)
// ============================================================================
export async function createAndCalculatePayRunAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/runs' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot prepare payroll runs.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const payGroup = getStr(formData, 'pay_group') || 'Weekly Daily-Paid';
  const periodStart = getStr(formData, 'period_start');
  const periodEnd = getStr(formData, 'period_end');
  const payday = getStr(formData, 'payday') || periodEnd;
  const defaultEmpDedCents =
    parsePhpToCents(getStr(formData, 'default_deduction_php'), true, false) ?? 0;
  const defaultEmployerCostCents =
    parsePhpToCents(getStr(formData, 'default_employer_cost_php'), true, false) ?? 0;
  const notes = getStr(formData, 'notes');

  if (!periodStart || !periodEnd || periodEnd < periodStart) {
    return { ok: false, error: 'Enter a valid cutoff period start and end date.' };
  }

  const [{ data: workers }, { data: rates }, { data: segments }, { data: advances }] =
    await Promise.all([
      supabase.from('pay_workers').select('*').eq('is_active', true),
      supabase.from('pay_worker_rates').select('*').eq('status', 'approved'),
      supabase
        .from('pay_time_segments')
        .select('*')
        .gte('work_date', periodStart)
        .lte('work_date', periodEnd),
      supabase.from('pay_advances').select('*').eq('status', 'approved'),
    ]);

  const segList = segments ?? [];
  const rateList = (rates ?? []) as PayWorkerRateRow[];
  const advList = advances ?? [];
  const eligibleWorkers = (workers ?? []).filter(
    (w) => w.engagement_type !== 'subcontractor_coord',
  );

  if (eligibleWorkers.length === 0) {
    return {
      ok: false,
      error: 'No active employees registered yet. Add workers and approved rates in Payroll Settings first.',
    };
  }

  const year = periodEnd.slice(0, 4);
  const runRef = `PAY-${year}-${String(Date.now()).slice(-4)}`;

  let totalGross = 0;
  let totalDed = 0;
  let totalAdv = 0;
  let totalNet = 0;
  let totalEmpCost = 0;
  let exceptionCount = 0;

  const statementDrafts: Array<Record<string, unknown>> = [];

  for (const w of eligibleWorkers) {
    const wSegs = segList.filter((s) => s.worker_id === w.id);
    if (wSegs.length === 0) continue;

    // Count unverified / missing / overlapping segments as run exceptions
    const unready = wSegs.filter(
      (s) =>
        s.is_missing_checkout ||
        s.has_overlap_flag ||
        s.review_status === 'needs_confirmation' ||
        s.review_status === 'disputed',
    );
    exceptionCount += unready.length;

    const wRates = rateList.filter((r) => r.worker_id === w.id);
    const payInputs: WorkSegmentPayInput[] = [];
    const sourceRevisions: Record<string, number> = {};
    const lines: PayStatementLine[] = [];

    for (const s of wSegs) {
      sourceRevisions[s.id] = Number(s.revision_no);
      const rateRes = resolveApplicableRateForDate(wRates, s.work_date);
      if (!rateRes.ok) {
        // P23: Missing rate/rule routes to exception review & manual fallback!
        exceptionCount += 1;
        continue;
      }
      const rate = rateRes.rate;
      payInputs.push({
        workDate: s.work_date,
        projectCode: s.project_code,
        projectName: s.project_name || s.project_code,
        workCode: s.work_code,
        regularMinutes: Number(s.regular_minutes),
        overtimeMinutes: Number(s.overtime_minutes),
        dailyRateCents: Number(rate.daily_rate_cents),
        hourlyDivisor: Number(rate.hourly_divisor) || 8,
        otMultiplier: Number(rate.ot_ordinary_multiplier) || 1.25,
        ruleRef: rate.wage_order_ref || rate.rule_version_code,
      });
    }

    if (payInputs.length === 0) continue;

    const wAdvs = advList.filter((a) => a.worker_id === w.id);
    const eligibleAdvBalance = wAdvs.reduce(
      (sum, a) => sum + Math.max(0, Number(a.principal_cents) - Number(a.recovered_cents)),
      0,
    );
    const requestedAdvRecovery = wAdvs.reduce(
      (sum, a) => sum + Number(a.installment_cap_cents ?? 0),
      0,
    );

    const calc = computeMultiSiteEmployeeStatement({
      segments: payInputs,
      employeeDeductionsCents: defaultEmpDedCents,
      requestedAdvanceRecoveryCents: requestedAdvRecovery,
      eligibleAdvanceBalanceCents: eligibleAdvBalance,
      employerCostCents: defaultEmployerCostCents,
    });

    if (calc.netPayCents < 0) exceptionCount += 1;

    if (calc.regularPayCents > 0) {
      lines.push({
        code: 'REG',
        label: 'Regular pay',
        kind: 'earning',
        unitsLabel: `${(calc.regularMinutes / 60).toFixed(2).replace(/\.?0+$/, '')} hrs`,
        rateCents: Math.round(calc.regularPayCents / Math.max(1, calc.regularMinutes / 60)),
        amountCents: calc.regularPayCents,
      });
    }
    if (calc.overtimePayCents > 0) {
      lines.push({
        code: 'OT',
        label: 'Qualifying overtime',
        kind: 'earning',
        unitsLabel: `${(calc.overtimeMinutes / 60).toFixed(2).replace(/\.?0+$/, '')} hrs`,
        rateCents: Math.round(calc.overtimePayCents / Math.max(1, calc.overtimeMinutes / 60)),
        amountCents: calc.overtimePayCents,
      });
    }
    if (calc.employeeDeductionsCents > 0) {
      lines.push({
        code: 'EMP-DED',
        label: 'Authorized employee deductions',
        kind: 'deduction',
        unitsLabel: '1 cutoff',
        rateCents: calc.employeeDeductionsCents,
        amountCents: -calc.employeeDeductionsCents,
      });
    }
    if (calc.advanceRecoveryCents > 0) {
      lines.push({
        code: 'ADV-REC',
        label: 'Cash advance recovery (applied on settlement)',
        kind: 'advance_recovery',
        unitsLabel: 'Installment',
        rateCents: calc.advanceRecoveryCents,
        amountCents: -calc.advanceRecoveryCents,
      });
    }

    totalGross += calc.grossCents;
    totalDed += calc.employeeDeductionsCents;
    totalAdv += calc.advanceRecoveryCents;
    totalNet += calc.netPayCents;
    totalEmpCost += calc.employerCostCents;

    statementDrafts.push({
      statement_ref: `STM-${runRef.slice(-4)}-${w.employee_code}`,
      worker_id: w.id,
      revision_no: 1,
      regular_minutes: calc.regularMinutes,
      overtime_minutes: calc.overtimeMinutes,
      gross_cents: calc.grossCents,
      employee_deductions_cents: calc.employeeDeductionsCents,
      advance_recovery_cents: calc.advanceRecoveryCents,
      net_pay_cents: calc.netPayCents,
      employer_cost_cents: calc.employerCostCents,
      project_labor_cost_cents: calc.projectLaborCostCents,
      advance_balance_after_cents: calc.advanceBalanceAfterCents,
      lines_json: lines,
      project_splits_json: calc.projectSplits,
      source_segment_revisions: sourceRevisions,
      payment_status: 'unpaid',
    });
  }

  if (statementDrafts.length === 0) {
    return {
      ok: false,
      error: 'No calculated employee statements found for this period. Record attendance and ensure workers have approved rates.',
    };
  }

  const { data: runRow, error: runErr } = await supabase
    .from('pay_runs')
    .insert({
      run_ref: runRef,
      pay_group: payGroup,
      period_start: periodStart,
      period_end: periodEnd,
      payday,
      status: 'in_review',
      preparer_id: session.userId,
      total_gross_cents: totalGross,
      total_deductions_cents: totalDed,
      total_advance_recovery_cents: totalAdv,
      total_net_cents: totalNet,
      total_employer_cost_cents: totalEmpCost,
      exception_count: exceptionCount,
      notes,
    })
    .select('id')
    .single();

  if (runErr || !runRow) return { ok: false, error: runErr?.message ?? 'Could not create pay run.' };

  await supabase.from('pay_statements').insert(
    statementDrafts.map((st) => ({ ...st, run_id: runRow.id })),
  );

  revalidatePayroll();
  return {
    ok: true,
    ref: runRef,
    message: `Calculated draft ${runRef} for ${statementDrafts.length} employee(s) (${exceptionCount} exception(s) flagged). Ready for second-person review.`,
  };
}

export async function transitionPayRunAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/runs' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const runId = getStr(formData, 'run_id');
  const action = getStr(formData, 'run_action'); // 'approve_and_lock' | 'return_draft'

  const { data: run } = await supabase.from('pay_runs').select('*').eq('id', runId).single();
  if (!run) return { ok: false, error: 'Payroll run not found.' };

  if (action === 'return_draft') {
    await supabase
      .from('pay_runs')
      .update({ status: 'draft', approver_id: null, approved_at: null })
      .eq('id', runId);
    revalidatePayroll();
    return { ok: true, message: `Returned ${run.run_ref} to Draft.` };
  }

  // P16: Enforce strict two-person approval separation!
  const authCheck = validatePayrollAccessAndApproval({
    action: 'approve_run',
    actorUserId: session.userId,
    actorRole: session.profile.role,
    preparerUserId: run.preparer_id,
  });

  if (!authCheck.allowed) {
    await supabase.from('pay_audit_events').insert({
      entity_type: 'pay_run',
      entity_id: runId,
      event_type: authCheck.auditEventType ?? 'approval_denied',
      actor_id: session.userId,
      details: { run_ref: run.run_ref, reason: authCheck.reason },
    });
    return { ok: false, error: authCheck.reason };
  }

  if (Number(run.exception_count) > 0) {
    return {
      ok: false,
      error: `Resolve ${run.exception_count} open exception(s) and recalculate before locking ${run.run_ref}.`,
    };
  }

  // P15: Verify source time segment revisions have not changed since preview!
  const { data: stmts } = await supabase.from('pay_statements').select('*').eq('run_id', runId);
  const allSnapRevs: Record<string, number> = {};
  for (const st of stmts ?? []) {
    const revMap = (st.source_segment_revisions ?? {}) as Record<string, number>;
    for (const [k, v] of Object.entries(revMap)) allSnapRevs[k] = Number(v);
  }
  const segIds = Object.keys(allSnapRevs);
  if (segIds.length > 0) {
    const { data: liveSegs } = await supabase
      .from('pay_time_segments')
      .select('id, revision_no')
      .in('id', segIds);
    const liveMap: Record<string, number> = {};
    for (const ls of liveSegs ?? []) liveMap[ls.id] = Number(ls.revision_no);
    const revCheck = checkStaleApprovalInvalidation({
      snapshotRevisions: allSnapRevs,
      currentRevisions: liveMap,
    });
    if (!revCheck.valid) {
      return {
        ok: false,
        error: `Approved time changed after preview (${revCheck.staleSegmentIds.length} segment(s) modified). Recalculate before locking (P15).`,
      };
    }
    // Lock all included source segments
    await supabase
      .from('pay_time_segments')
      .update({ review_status: 'locked', updated_at: new Date().toISOString() })
      .in('id', segIds);
  }

  // Create Cash Flow forecast-only open_item (payable, item_kind='payroll') — NEVER posts actual cash yet!
  let forecastItemId: string | null = run.finance_forecast_item_id;
  if (!forecastItemId && Number(run.total_net_cents) > 0) {
    const { data: overheadProj } = await supabase
      .from('cf_projects')
      .select('id')
      .eq('code', 'PS-OVERHEAD')
      .maybeSingle();
    if (overheadProj) {
      const { data: oi } = await supabase
        .from('open_items')
        .insert({
          project_id: overheadProj.id,
          direction: 'payable',
          item_kind: 'payroll',
          title: `Payroll Run ${run.run_ref} (${run.period_start} to ${run.period_end})`,
          counterparty: run.pay_group,
          reference_no: run.run_ref,
          gross_amount_cents: Number(run.total_net_cents),
          due_date: run.payday,
          notes: 'Locked payroll forecast. Finance settles actual payments in /payroll/payments.',
          created_by: session.userId,
        })
        .select('id')
        .single();
      forecastItemId = oi?.id ?? null;
    }
  }

  const { error } = await supabase
    .from('pay_runs')
    .update({
      status: 'locked',
      approver_id: session.userId,
      approved_at: new Date().toISOString(),
      locked_at: new Date().toISOString(),
      finance_forecast_item_id: forecastItemId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', runId);

  if (error) return { ok: false, error: error.message };

  revalidatePayroll();
  return {
    ok: true,
    message: `Approved and locked ${run.run_ref}. Cash Flow forecast scheduled; Finance may now submit settlement instructions.`,
  };
}

export async function createPayAdjustmentAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/runs' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin approver can post a linked payroll adjustment.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const statementId = getStr(formData, 'statement_id');
  const revisedNetCents = parsePhpToCents(getStr(formData, 'revised_net_php'), false, false);
  const reason = getStr(formData, 'adjustment_reason');

  if (!statementId || revisedNetCents === null || !reason) {
    return { ok: false, error: 'Select statement, enter revised net amount, and provide reason.' };
  }

  const { data: orig } = await supabase
    .from('pay_statements')
    .select('*')
    .eq('id', statementId)
    .single();
  if (!orig) return { ok: false, error: 'Original statement not found.' };

  // P21: Retain original statement and record ONLY the approved delta in a new linked revision!
  const adj = computePostLockPayAdjustment({
    originalPaidNetCents: Number(orig.net_pay_cents),
    revisedNetCents,
    originalRevisionNo: Number(orig.revision_no),
  });

  if (adj.adjustmentDeltaCents === 0) {
    return { ok: false, error: 'Revised net matches original paid net — zero adjustment needed.' };
  }

  const newRef = `${orig.statement_ref}-R${adj.nextRevisionNo}`;
  const { error } = await supabase.from('pay_statements').insert({
    statement_ref: newRef,
    run_id: orig.run_id,
    worker_id: orig.worker_id,
    revision_no: adj.nextRevisionNo,
    parent_statement_id: orig.id,
    regular_minutes: 0,
    overtime_minutes: 0,
    gross_cents: adj.adjustmentDeltaCents,
    employee_deductions_cents: 0,
    advance_recovery_cents: 0,
    net_pay_cents: adj.adjustmentDeltaCents,
    employer_cost_cents: 0,
    project_labor_cost_cents: adj.adjustmentDeltaCents,
    advance_balance_after_cents: Number(orig.advance_balance_after_cents),
    lines_json: [
      {
        code: 'ADJ',
        label: `Linked adjustment to ${orig.statement_ref}: ${reason}`,
        kind: adj.adjustmentDeltaCents >= 0 ? 'earning' : 'deduction',
        unitsLabel: `Rev ${adj.nextRevisionNo}`,
        rateCents: Math.abs(adj.adjustmentDeltaCents),
        amountCents: adj.adjustmentDeltaCents,
      },
    ],
    project_splits_json: orig.project_splits_json,
    payment_status: 'unpaid',
    dispute_note: reason,
  });

  if (error) return { ok: false, error: error.message };

  await supabase.from('pay_runs').update({ status: 'adjusted' }).eq('id', orig.run_id);
  revalidatePayroll();
  return {
    ok: true,
    ref: newRef,
    message: `Created linked adjustment ${newRef}. Original statement ${orig.statement_ref} preserved intact.`,
  };
}

// ============================================================================
// FINANCE PAYMENT SUBMISSION, SETTLEMENT & CASH FLOW RECONCILIATION (P17–P22)
// ============================================================================
export async function submitPaymentInstructionAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/payments' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin/Finance Releasers can submit payment instructions.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const statementId = getStr(formData, 'statement_id');
  const fundingAccountId = getStr(formData, 'funding_account_id') || null;
  const channel = getStr(formData, 'channel') || 'bank_transfer';
  const custodianName = getStr(formData, 'custodian_name');

  const { data: stmt } = await supabase
    .from('pay_statements')
    .select('*')
    .eq('id', statementId)
    .single();
  if (!stmt) return { ok: false, error: 'Statement not found.' };

  const { data: priorAttempts } = await supabase
    .from('pay_payments')
    .select('id, status, attempt_no')
    .eq('statement_id', statementId)
    .order('attempt_no', { ascending: false });

  // P17 / P18: Prevent retry if prior result is unknown or pending; allow retry only on confirmed failure!
  const guard = evaluatePaymentSubmissionGuard(
    (priorAttempts ?? []) as Array<{ status: 'pending' | 'submitted' | 'unknown_pending' | 'settled' | 'failed' | 'returned' | 'unclaimed' }>,
  );
  if (!guard.canSubmitNewAttempt) {
    return { ok: false, error: guard.reason };
  }

  const nextAttempt = (priorAttempts?.[0]?.attempt_no ?? 0) + 1;
  const pmtRef = `PMT-${String(Date.now()).slice(-5)}`;

  const { error } = await supabase.from('pay_payments').insert({
    payment_ref: pmtRef,
    run_id: stmt.run_id,
    statement_id: stmt.id,
    worker_id: stmt.worker_id,
    funding_account_id: fundingAccountId,
    channel,
    attempt_no: nextAttempt,
    retry_of_payment_id: priorAttempts?.[0]?.id ?? null,
    expected_amount_cents: Math.max(1, Number(stmt.net_pay_cents)),
    status: 'submitted',
    custodian_name: custodianName,
    released_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };

  await supabase
    .from('pay_statements')
    .update({ payment_status: 'submitted' })
    .eq('id', statementId);
  await supabase.from('pay_runs').update({ status: 'submitted' }).eq('id', stmt.run_id);

  revalidatePayroll();
  return { ok: true, ref: pmtRef, message: `Submitted payment instruction ${pmtRef} (Attempt ${nextAttempt}).` };
}

export async function reconcilePaymentAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/payroll/payments' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin/Finance users can reconcile payroll settlements.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const paymentId = getStr(formData, 'payment_id');
  const outcome = getStr(formData, 'outcome'); // 'settle' | 'mark_failed' | 'mark_unknown' | 'attach_proof'
  const bankReference = getStr(formData, 'bank_reference');
  const batchDebitRef = getStr(formData, 'batch_debit_ref');
  const voucherNo = getStr(formData, 'voucher_no');
  const proofRef = getStr(formData, 'proof_ref');
  const failureReason = getStr(formData, 'failure_reason');
  const bankWithdrawAccountId = getStr(formData, 'bank_withdraw_account_id') || null;

  const { data: pmt } = await supabase.from('pay_payments').select('*').eq('id', paymentId).single();
  if (!pmt) return { ok: false, error: 'Payment instruction not found.' };

  const existingProofs = Array.isArray(pmt.proof_refs) ? (pmt.proof_refs as string[]) : [];
  const mergedProofs = proofRef
    ? Array.from(new Set([...existingProofs, proofRef]))
    : existingProofs;

  // P19: Attaching additional proof docs later NEVER alters payment amount or count
  if (outcome === 'attach_proof') {
    await supabase
      .from('pay_payments')
      .update({ proof_refs: mergedProofs, updated_at: new Date().toISOString() })
      .eq('id', paymentId);
    revalidatePayroll();
    return { ok: true, message: `Attached payment proof reference to ${pmt.payment_ref}.` };
  }

  if (outcome === 'mark_unknown') {
    await supabase
      .from('pay_payments')
      .update({ status: 'unknown_pending', updated_at: new Date().toISOString() })
      .eq('id', paymentId);
    revalidatePayroll();
    return {
      ok: true,
      message: `${pmt.payment_ref} marked Result Unknown — duplicate retries blocked until verified (P17).`,
    };
  }

  if (outcome === 'mark_failed') {
    // P18: Failed transfer reopens obligation; advance recovery NOT finalized
    await supabase
      .from('pay_payments')
      .update({
        status: 'failed',
        failure_reason: failureReason || 'Rejected by bank before debit',
        updated_at: new Date().toISOString(),
      })
      .eq('id', paymentId);
    await supabase
      .from('pay_statements')
      .update({ payment_status: 'failed' })
      .eq('id', pmt.statement_id);
    await supabase.from('pay_runs').update({ status: 'partly_settled' }).eq('id', pmt.run_id);
    revalidatePayroll();
    return {
      ok: true,
      message: `${pmt.payment_ref} marked Failed. Only this failed row may be retried (P18).`,
    };
  }

  // SETTLE (P19 idempotent cash posting + P20 cash withdrawal transfer leg + P13 finalize advance recovery)
  const settleKey = `pay_settle:${pmt.id}`;
  if (pmt.status === 'settled' && pmt.cash_flow_txn_id) {
    // Idempotent duplicate settlement import: keep ONE cash posting, merge proofs!
    await supabase
      .from('pay_payments')
      .update({ proof_refs: mergedProofs, updated_at: new Date().toISOString() })
      .eq('id', paymentId);
    revalidatePayroll();
    return {
      ok: true,
      message: `${pmt.payment_ref} was already settled — duplicate cash posting prevented (P19).`,
    };
  }

  let cashFlowTxnId: string | null = pmt.cash_flow_txn_id;
  let cashTransferTxnId: string | null = pmt.cash_transfer_txn_id;
  const todayIso = getManilaTodayIso();

  if (pmt.funding_account_id) {
    const [{ data: proj }, { data: cat }] = await Promise.all([
      supabase.from('cf_projects').select('id').eq('code', 'PS-OVERHEAD').maybeSingle(),
      supabase
        .from('categories')
        .select('id')
        .eq('kind', 'outflow')
        .ilike('name', '%Labor%')
        .limit(1)
        .maybeSingle(),
    ]);

    // P20: If cash payroll with bank withdrawal source, post 1 internal transfer first!
    if (
      pmt.channel === 'cash' &&
      bankWithdrawAccountId &&
      bankWithdrawAccountId !== pmt.funding_account_id &&
      !cashTransferTxnId
    ) {
      const { data: xfer } = await supabase
        .from('transactions')
        .insert({
          txn_date: todayIso,
          cleared_date: todayIso,
          status: 'cleared',
          txn_type: 'transfer',
          amount_cents: Number(pmt.expected_amount_cents),
          account_id: bankWithdrawAccountId,
          counterpart_account_id: pmt.funding_account_id,
          project_id: proj?.id ?? null,
          payment_method: 'cash',
          reference_no: voucherNo || pmt.payment_ref,
          counterparty: pmt.custodian_name || 'Site cash custodian',
          description: `Cash payroll withdrawal for ${pmt.payment_ref}`,
          submission_key: `${settleKey}:transfer`,
          created_by: session.userId,
        })
        .select('id')
        .single();
      cashTransferTxnId = xfer?.id ?? null;
    }

    if (!cashFlowTxnId) {
      const { data: txn } = await supabase
        .from('transactions')
        .insert({
          txn_date: todayIso,
          cleared_date: todayIso,
          status: 'cleared',
          txn_type: 'outflow',
          amount_cents: Number(pmt.expected_amount_cents),
          account_id: pmt.funding_account_id,
          project_id: proj?.id ?? null,
          category_id: cat?.id ?? null,
          payment_method:
            pmt.channel === 'cash'
              ? 'cash'
              : pmt.channel === 'cheque'
                ? 'check_pdc'
                : pmt.channel === 'ewallet'
                  ? 'gcash'
                  : 'bank_transfer',
          reference_no: bankReference || voucherNo || pmt.payment_ref,
          counterparty: `Payroll ${pmt.payment_ref}`,
          description: `Payroll settlement ${pmt.payment_ref}${batchDebitRef ? ` (Batch ${batchDebitRef})` : ''}`,
          submission_key: settleKey,
          created_by: session.userId,
        })
        .select('id')
        .single();
      cashFlowTxnId = txn?.id ?? null;
    }
  }

  await supabase
    .from('pay_payments')
    .update({
      status: 'settled',
      settled_amount_cents: Number(pmt.expected_amount_cents),
      bank_reference: bankReference || pmt.bank_reference,
      batch_debit_ref: batchDebitRef || pmt.batch_debit_ref,
      voucher_no: voucherNo || pmt.voucher_no,
      settlement_idempotency_key: settleKey,
      cash_flow_txn_id: cashFlowTxnId,
      cash_transfer_txn_id: cashTransferTxnId,
      proof_refs: mergedProofs,
      settled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', paymentId);

  await supabase
    .from('pay_statements')
    .update({ payment_status: 'settled' })
    .eq('id', pmt.statement_id);

  // P13: Apply cash advance recovery ONLY upon confirmed settlement!
  const { data: stmt } = await supabase
    .from('pay_statements')
    .select('advance_recovery_cents, worker_id')
    .eq('id', pmt.statement_id)
    .single();

  if (stmt && Number(stmt.advance_recovery_cents) > 0) {
    let toApply = Number(stmt.advance_recovery_cents);
    const { data: openAdvs } = await supabase
      .from('pay_advances')
      .select('*')
      .eq('worker_id', stmt.worker_id)
      .eq('status', 'approved')
      .order('created_at', { ascending: true });

    for (const adv of openAdvs ?? []) {
      if (toApply <= 0) break;
      const rem = Math.max(0, Number(adv.principal_cents) - Number(adv.recovered_cents));
      const take = Math.min(rem, toApply);
      if (take > 0) {
        const nextRec = Number(adv.recovered_cents) + take;
        await supabase
          .from('pay_advances')
          .update({
            recovered_cents: nextRec,
            status: nextRec >= Number(adv.principal_cents) ? 'closed' : 'approved',
            updated_at: new Date().toISOString(),
          })
          .eq('id', adv.id);
        toApply -= take;
      }
    }
  }

  // Recompute run status (partly_settled vs reconciled)
  const { data: runStmts } = await supabase
    .from('pay_statements')
    .select('payment_status')
    .eq('run_id', pmt.run_id);
  const allSettled = (runStmts ?? []).every((s) => s.payment_status === 'settled');
  await supabase
    .from('pay_runs')
    .update({ status: allSettled ? 'reconciled' : 'partly_settled' })
    .eq('id', pmt.run_id);

  revalidatePayroll();
  return {
    ok: true,
    message: `Settled ${pmt.payment_ref}${cashFlowTxnId ? ' and matched to Cash Flow' : ''}.`,
  };
}

// ============================================================================
// EMPLOYEE DISCREPANCIES & MISSING-TOOL CUSTODY REVIEWS (P14 / /me/payslips)
// ============================================================================
export async function fileDisputeAction(
  _prev: PayActionState,
  formData: FormData,
): Promise<PayActionState> {
  const session = await requireCashflowSession({ nextPath: '/me/payslips' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const workerId = getStr(formData, 'worker_id');
  const statementId = getStr(formData, 'statement_id') || null;
  const category = getStr(formData, 'category') || 'payslip_discrepancy';
  const description = getStr(formData, 'description');
  const ownerName = getStr(formData, 'owner_name') || 'Payroll Officer';

  if (!workerId || !description) {
    return { ok: false, error: 'Describe the discrepancy or custody follow-up.' };
  }

  const ref = `DSP-${String(Date.now()).slice(-5)}`;
  const { error } = await supabase.from('pay_disputes').insert({
    dispute_ref: ref,
    worker_id: workerId,
    statement_id: statementId,
    category,
    description,
    owner_name: ownerName,
    due_date: getManilaTodayIso(),
    status: 'open',
    reported_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePayroll();
  return {
    ok: true,
    ref,
    message:
      category === 'tool_custody_followup'
        ? `Logged custody review ${ref} — zero automatic wage deduction applied (P14).`
        : `Submitted discrepancy ${ref} for payroll review.`,
  };
}
