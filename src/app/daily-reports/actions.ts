'use server';

import { revalidatePath } from 'next/cache';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type DcrActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  reportId?: string;
  ref?: string;
};

function revalidateDcr() {
  revalidatePath('/daily-reports');
  revalidatePath('/daily-reports/new');
  revalidatePath('/daily-reports/review');
  revalidatePath('/daily-reports/photos');
  revalidatePath('/daily-reports/exports');
  revalidatePath('/portal');
  revalidatePath('/pm');
}

function getStr(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

function getNum(fd: FormData, key: string): number {
  const n = Number(fd.get(key));
  return Number.isFinite(n) ? n : 0;
}

// ============================================================================
// CREATE / SUBMIT DAILY CONSTRUCTION REPORT (D01–D04, D13, D24)
// Enforces unique reporting slot & idempotent offline submission key!
// ============================================================================
export async function createOrSubmitDcrAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports/new' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot create or submit daily reports.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const cfProjectId = getStr(formData, 'cf_project_id') || null;
  let projectCode = getStr(formData, 'project_code').toUpperCase();
  let projectName = getStr(formData, 'project_name');
  const reportingArea = getStr(formData, 'reporting_area') || 'Main Site';
  const serviceDate = getStr(formData, 'service_date') || getManilaTodayIso();
  const shiftCode = (getStr(formData, 'shift_code') || 'DAY') as 'DAY' | 'NIGHT' | 'SWING';
  const shiftStart = getStr(formData, 'shift_start') || '08:00';
  const shiftEnd = getStr(formData, 'shift_end') || '17:00';
  const crossesMidnight = getStr(formData, 'crosses_midnight') === 'true';
  const workStatus = getStr(formData, 'work_status') || 'work_performed';
  const noWorkReason = getStr(formData, 'no_work_reason');
  const weatherAm = getStr(formData, 'weather_am');
  const weatherPm = getStr(formData, 'weather_pm');
  const crewSummary = getStr(formData, 'crew_summary');
  const attendanceSheetRef = getStr(formData, 'attendance_sheet_ref');
  const equipmentSummary = getStr(formData, 'equipment_summary');
  const materialsSummary = getStr(formData, 'materials_summary');
  const siteObservations = getStr(formData, 'site_observations');
  const safetyStatus = getStr(formData, 'safety_status') || 'awaiting_confirmation';
  const restrictedIncidentRef = getStr(formData, 'restricted_incident_ref');
  const tomorrowTask = getStr(formData, 'tomorrow_task');
  const tomorrowTarget = getStr(formData, 'tomorrow_target');
  const tomorrowPrereqs = getStr(formData, 'tomorrow_prereqs');
  const tomorrowOwner = getStr(formData, 'tomorrow_owner');
  const submitNow = getStr(formData, 'submit_now') === 'true';
  const submissionKey = getStr(formData, 'submission_key') || null;

  // Optional first work claim included in the same mobile submission
  const taskCode = getStr(formData, 'task_code').toUpperCase();
  const taskTitle = getStr(formData, 'task_title');
  const floorZone = getStr(formData, 'floor_zone');
  const exactSection = getStr(formData, 'exact_section');
  const unit = getStr(formData, 'unit') || 'm2';
  const drawingRef = getStr(formData, 'drawing_ref');
  const dailyTarget = getNum(formData, 'daily_target_qty');
  const approvedScope = getNum(formData, 'approved_scope_qty');
  const priorVerified = getNum(formData, 'prior_verified_qty');
  const reportedQty = getNum(formData, 'reported_qty');
  const isRework = getStr(formData, 'is_rework') === 'true';
  const evidenceRefs = getStr(formData, 'evidence_refs');

  // Optional disruption or delivery event logged on the same shift (D17 / D24)
  const eventType = getStr(formData, 'event_type');
  const eventStart = getStr(formData, 'event_start');
  const eventEnd = getStr(formData, 'event_end');
  const eventDesc = getStr(formData, 'event_desc');
  const eventOwner = getStr(formData, 'event_owner');
  const eventDue = getStr(formData, 'event_due') || null;

  // D13: Offline retry idempotency by submission_key
  if (submissionKey) {
    const { data: existingBySub } = await supabase
      .from('dcr_reports')
      .select('id, report_ref')
      .eq('submission_key', submissionKey)
      .maybeSingle();
    if (existingBySub) {
      return {
        ok: true,
        reportId: existingBySub.id,
        ref: existingBySub.report_ref,
        message: `Retry acknowledged — returned existing report ${existingBySub.report_ref} (zero duplicate).`,
      };
    }
  }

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

  if (!projectCode || !projectName) {
    return { ok: false, error: 'Select an active project (or enter project code and name).' };
  }
  if (workStatus === 'no_work' && !noWorkReason) {
    return { ok: false, error: 'Enter the reason for no work today (D02).' };
  }
  if (submitNow && safetyStatus === 'awaiting_confirmation') {
    return {
      ok: false,
      error: 'Explicitly declare safety status (No incident reported or Restricted event logged) before submitting.',
    };
  }

  // D01: Upsert unique reporting slot so two supervisors never create duplicate official reports
  const { data: slot, error: slotErr } = await supabase
    .from('dcr_slots')
    .upsert(
      {
        cf_project_id: cfProjectId,
        project_code: projectCode,
        project_name: projectName,
        reporting_area: reportingArea,
        service_date: serviceDate,
        shift_code: shiftCode,
        reporter_name: session.profile.full_name,
        created_by: session.userId,
      },
      { onConflict: 'project_code,reporting_area,service_date,shift_code' },
    )
    .select('id')
    .single();

  if (slotErr || !slot) {
    return { ok: false, error: slotErr?.message ?? 'Could not initialize reporting slot.' };
  }

  // Check if an official report already exists for this slot (D01!)
  const { data: existingReport } = await supabase
    .from('dcr_reports')
    .select('id, report_ref')
    .eq('slot_id', slot.id)
    .maybeSingle();

  let reportId = existingReport?.id ?? '';
  let reportRef = existingReport?.report_ref ?? '';

  if (!existingReport) {
    const dateSlug = serviceDate.replaceAll('-', '').slice(4);
    const shiftChar = shiftCode.slice(0, 1);
    reportRef = `DCR-${projectCode.replace(/[^A-Z0-9]/g, '').slice(-4)}-${dateSlug}-${shiftChar}-${String(Date.now()).slice(-2)}`;

    const { data: created, error: repErr } = await supabase
      .from('dcr_reports')
      .insert({
        report_ref: reportRef,
        slot_id: slot.id,
        cf_project_id: cfProjectId,
        project_code: projectCode,
        project_name: projectName,
        reporting_area: reportingArea,
        service_date: serviceDate,
        shift_code: shiftCode,
        shift_start: shiftStart,
        shift_end: shiftEnd,
        crosses_midnight: crossesMidnight,
        work_status: workStatus,
        no_work_reason: noWorkReason,
        weather_am: weatherAm,
        weather_pm: weatherPm,
        crew_summary: crewSummary,
        attendance_sheet_ref: attendanceSheetRef,
        equipment_summary: equipmentSummary,
        materials_summary: materialsSummary,
        site_observations: siteObservations,
        safety_status: safetyStatus,
        restricted_incident_ref: restrictedIncidentRef,
        tomorrow_task: tomorrowTask,
        tomorrow_target: tomorrowTarget,
        tomorrow_prereqs: tomorrowPrereqs,
        tomorrow_owner: tomorrowOwner,
        status: submitNow ? 'submitted' : 'draft',
        submission_key: submissionKey,
        prepared_by: session.userId,
        submitted_at: submitNow ? new Date().toISOString() : null,
      })
      .select('id, report_ref')
      .single();

    if (repErr || !created) {
      return { ok: false, error: repErr?.message ?? 'Could not save daily construction report.' };
    }
    reportId = created.id;
    reportRef = created.report_ref;
  }

  // Optional incremental work claim (only when work_performed or partial_shutdown & reportedQty > 0)
  if (workStatus !== 'no_work' && taskCode && reportedQty > 0) {
    const missingMap = approvedScope <= 0;
    await supabase.from('dcr_work_claims').insert({
      claim_ref: `${taskCode}-${String(Date.now()).slice(-3)}`,
      report_id: reportId,
      task_code: taskCode,
      task_title: taskTitle || taskCode,
      floor_zone: floorZone || reportingArea,
      exact_section: exactSection,
      unit,
      drawing_ref: drawingRef,
      daily_target_qty: dailyTarget,
      approved_scope_qty: approvedScope,
      prior_verified_qty: priorVerified,
      reported_qty: reportedQty,
      is_rework: isRework,
      missing_mapping_flag: missingMap,
      evidence_refs: evidenceRefs,
      claim_status: 'pending',
      created_by: session.userId,
    });
  }

  // Optional disruption / delivery / open action event (allowed even on no-work day per D24!)
  if (eventType && eventDesc) {
    const actRef = `A-${String(Date.now()).slice(-4)}`;
    await supabase.from('dcr_events_actions').insert({
      action_ref: actRef,
      report_id: reportId,
      cf_project_id: cfProjectId,
      project_code: projectCode,
      event_type: eventType,
      activity_affected: taskCode || reportingArea,
      start_time_text: eventStart,
      end_time_text: eventEnd,
      description: eventDesc,
      owner_name: eventOwner || session.profile.full_name,
      due_date: eventDue,
      status: 'open',
      created_by: session.userId,
    });
  }

  revalidateDcr();
  return {
    ok: true,
    reportId,
    ref: reportRef,
    message: existingReport
      ? `Joined existing slot report ${reportRef} (D01 — zero duplicate official report created).`
      : submitNow
        ? `Submitted ${reportRef} for engineer verification.`
        : `Saved draft ${reportRef}.`,
  };
}

// ============================================================================
// ADD WORK CLAIM TO EXISTING REPORT
// ============================================================================
export async function addWorkClaimAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot add work claims.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const reportId = getStr(formData, 'report_id');
  const taskCode = getStr(formData, 'task_code').toUpperCase();
  const taskTitle = getStr(formData, 'task_title') || taskCode;
  const floorZone = getStr(formData, 'floor_zone');
  const exactSection = getStr(formData, 'exact_section');
  const unit = getStr(formData, 'unit') || 'm2';
  const drawingRef = getStr(formData, 'drawing_ref');
  const dailyTarget = getNum(formData, 'daily_target_qty');
  const approvedScope = getNum(formData, 'approved_scope_qty');
  const priorVerified = getNum(formData, 'prior_verified_qty');
  const reportedQty = getNum(formData, 'reported_qty');
  const isRework = getStr(formData, 'is_rework') === 'true';
  const evidenceRefs = getStr(formData, 'evidence_refs');

  if (!reportId || !taskCode || reportedQty <= 0) {
    return { ok: false, error: 'Enter task code and positive new quantity installed today.' };
  }

  const { error } = await supabase.from('dcr_work_claims').insert({
    claim_ref: `${taskCode}-${String(Date.now()).slice(-3)}`,
    report_id: reportId,
    task_code: taskCode,
    task_title: taskTitle,
    floor_zone: floorZone,
    exact_section: exactSection,
    unit,
    drawing_ref: drawingRef,
    daily_target_qty: dailyTarget,
    approved_scope_qty: approvedScope,
    prior_verified_qty: priorVerified,
    reported_qty: reportedQty,
    is_rework: isRework,
    missing_mapping_flag: approvedScope <= 0,
    evidence_refs: evidenceRefs,
    claim_status: 'pending',
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  revalidatePath(`/daily-reports/${reportId}`);
  return { ok: true, message: `Added ${reportedQty} ${unit} claim for ${taskCode}.` };
}

// ============================================================================
// ENGINEER SPLIT DECISION & SIGNED CORRECTION (Calls Atomic RPC)
// ============================================================================
export async function decideWorkClaimAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports/review' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot verify construction claims.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const claimId = getStr(formData, 'claim_id');
  const outcome = getStr(formData, 'outcome'); // accept | partial_accept | hold | return | reject | correction
  const acceptQty = getNum(formData, 'accept_qty');
  const holdQty = getNum(formData, 'hold_qty');
  const returnQty = getNum(formData, 'return_qty');
  const rejectQty = getNum(formData, 'reject_qty');
  const signedCorrection = getNum(formData, 'signed_correction');
  const reason = getStr(formData, 'reason');
  const isPriorPeriod = getStr(formData, 'is_prior_period') === 'true';
  const movementKey =
    getStr(formData, 'movement_key') || `mov:${claimId}:${outcome}:${Date.now()}`;

  if (!claimId || !outcome) {
    return { ok: false, error: 'Claim ID and verification outcome are required.' };
  }
  if (outcome !== 'accept' && !reason) {
    return { ok: false, error: 'Provide a reason for partial approval, hold, return, rejection, or correction.' };
  }

  const { data, error } = await supabase.rpc('dcr_decide_work_claim', {
    p_claim_id: claimId,
    p_movement_key: movementKey,
    p_outcome: outcome,
    p_accept_qty: acceptQty,
    p_hold_qty: holdQty,
    p_return_qty: returnQty,
    p_reject_qty: rejectQty,
    p_signed_correction: signedCorrection,
    p_reason: reason,
    p_is_prior_period: isPriorPeriod,
  });

  if (error) return { ok: false, error: error.message };
  const res = data as { reused?: boolean; accepted_qty?: number } | null;

  revalidateDcr();
  return {
    ok: true,
    message: res?.reused
      ? 'Duplicate decision key ignored — returned original verification.'
      : `Recorded ${outcome.replaceAll('_', ' ')} decision.`,
  };
}

// ============================================================================
// SITE EVENTS, DISRUPTIONS, OPEN ACTIONS & EVIDENCE
// ============================================================================
export async function logSiteEventAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot log site events.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const reportId = getStr(formData, 'report_id') || null;
  const projectCode = getStr(formData, 'project_code');
  const eventType = getStr(formData, 'event_type') || 'open_action';
  const activity = getStr(formData, 'activity_affected');
  const startTime = getStr(formData, 'start_time_text');
  const endTime = getStr(formData, 'end_time_text');
  const description = getStr(formData, 'description');
  const ownerName = getStr(formData, 'owner_name') || session.profile.full_name;
  const dueDate = getStr(formData, 'due_date') || null;
  const sourceRef = getStr(formData, 'source_module_ref');

  if (!description) return { ok: false, error: 'Enter event or follow-up action details.' };

  const ref = `A-${String(Date.now()).slice(-4)}`;
  const { error } = await supabase.from('dcr_events_actions').insert({
    action_ref: ref,
    report_id: reportId,
    project_code: projectCode,
    event_type: eventType,
    activity_affected: activity,
    start_time_text: startTime,
    end_time_text: endTime,
    description,
    owner_name: ownerName,
    due_date: dueDate,
    source_module_ref: sourceRef,
    status: 'open',
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  if (reportId) revalidatePath(`/daily-reports/${reportId}`);
  return { ok: true, ref, message: `Logged ${ref} (${eventType.replaceAll('_', ' ')}).` };
}

export async function resolveEventAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot resolve actions.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const id = getStr(formData, 'event_id');
  const { error } = await supabase
    .from('dcr_events_actions')
    .update({ status: 'resolved', resolved_at: new Date().toISOString() })
    .eq('id', id);

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  return { ok: true, message: 'Marked action resolved.' };
}

export async function registerEvidenceAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports/photos' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot register evidence.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const reportId = getStr(formData, 'report_id');
  const projectCode = getStr(formData, 'project_code');
  const taskCode = getStr(formData, 'task_code').toUpperCase();
  const zoneCode = getStr(formData, 'zone_code').toUpperCase();
  const category = getStr(formData, 'category') || 'after';
  const caption = getStr(formData, 'caption');
  const filename = getStr(formData, 'original_filename');

  if (!reportId || !caption) {
    return { ok: false, error: 'Select a report and enter a clear location/evidence caption.' };
  }

  const ref = `EV-${String(Date.now()).slice(-5)}`;
  const { error } = await supabase.from('dcr_evidence').insert({
    evidence_ref: ref,
    report_id: reportId,
    project_code: projectCode,
    task_code: taskCode,
    zone_code: zoneCode,
    category,
    caption,
    original_filename: filename || `${ref}.jpg`,
    upload_status: 'uploaded',
    client_approved_derivative: false, // D20: NEVER client-visible until explicitly reviewed!
    uploader_id: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  return { ok: true, ref, message: `Registered evidence ${ref} (private until reviewed for client update).` };
}

export async function toggleClientApprovedEvidenceAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports/photos' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin / Project Manager can approve photos for client release (D20).' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const evidenceId = getStr(formData, 'evidence_id');
  const approved = getStr(formData, 'approved') === 'true';

  const { error } = await supabase
    .from('dcr_evidence')
    .update({ client_approved_derivative: approved })
    .eq('id', evidenceId);

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  return {
    ok: true,
    message: approved
      ? 'Approved photo derivative for client progress updates.'
      : 'Removed photo from client release selection.',
  };
}

// ============================================================================
// EXPLICITLY APPROVED CLIENT PROGRESS UPDATE RELEASE (D20 / D21)
// ============================================================================
export async function createOrReleaseClientUpdateAction(
  _prev: DcrActionState,
  formData: FormData,
): Promise<DcrActionState> {
  const session = await requireCashflowSession({ nextPath: '/daily-reports/exports' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only an Admin / Project Manager can approve and release client progress updates.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const reportId = getStr(formData, 'report_id');
  const verifiedPct = getNum(formData, 'verified_pct');
  const plannedPctRaw = getStr(formData, 'planned_pct');
  const plannedPct = plannedPctRaw === '' ? null : Number(plannedPctRaw);
  const agreedFinish = getStr(formData, 'agreed_finish_date') || null;
  const forecastFinish = getStr(formData, 'forecast_finish_date') || null;
  const nextUpdate = getStr(formData, 'next_update_date') || null;
  const completedSummary = getStr(formData, 'completed_summary');
  const nextSummary = getStr(formData, 'next_summary');
  const releaseNow = getStr(formData, 'release_now') === 'true';

  const { data: rep } = await supabase
    .from('dcr_reports')
    .select('id, cf_project_id, project_code, project_name, service_date')
    .eq('id', reportId)
    .single();
  if (!rep) return { ok: false, error: 'Source daily report not found.' };

  // Collect ONLY explicitly client-approved evidence derivatives (D20!)
  const { data: approvedPhotos } = await supabase
    .from('dcr_evidence')
    .select('id')
    .eq('report_id', reportId)
    .eq('client_approved_derivative', true);

  const { count } = await supabase
    .from('dcr_client_releases')
    .select('id', { count: 'exact', head: true })
    .eq('report_id', reportId);

  const nextVer = (count ?? 0) + 1;
  const ref = `CUP-${rep.project_code.replace(/[^A-Z0-9]/g, '').slice(-4)}-V${nextVer}-${String(Date.now()).slice(-3)}`;

  const { error } = await supabase.from('dcr_client_releases').insert({
    release_ref: ref,
    report_id: rep.id,
    cf_project_id: rep.cf_project_id,
    project_code: rep.project_code,
    project_name: rep.project_name,
    release_version: nextVer,
    cutoff_date: rep.service_date,
    verified_pct: verifiedPct,
    planned_pct: plannedPct,
    agreed_finish_date: agreedFinish,
    forecast_finish_date: forecastFinish,
    next_update_date: nextUpdate,
    completed_summary: completedSummary,
    next_summary: nextSummary,
    approved_evidence_ids: (approvedPhotos ?? []).map((p) => p.id),
    status: releaseNow ? 'released' : 'approved',
    approved_by: session.userId,
    released_at: releaseNow ? new Date().toISOString() : null,
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateDcr();
  return {
    ok: true,
    ref,
    message: releaseNow
      ? `Released client progress update ${ref} (v${nextVer}).`
      : `Approved client update preview ${ref} (v${nextVer}).`,
  };
}
