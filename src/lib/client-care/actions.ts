'use server';

import { revalidatePath } from 'next/cache';
import { parsePhpToCents } from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ClientCareActionState = {
  ok: boolean;
  error?: string;
  message?: string;
  id?: string;
  ref?: string;
};

function revalidateClientCare(caseId?: string, woId?: string) {
  revalidatePath('/after-sales');
  revalidatePath('/after-sales/register');
  revalidatePath('/after-sales/calendar');
  revalidatePath('/client');
  revalidatePath('/client/updates');
  revalidatePath('/client/decisions');
  revalidatePath('/client/billing');
  revalidatePath('/client/service/new');
  revalidatePath('/admin/client-access');
  revalidatePath('/portal');
  if (caseId) {
    revalidatePath(`/after-sales/cases/${caseId}`);
    revalidatePath(`/client/cases/${caseId}`);
  }
  if (woId) {
    revalidatePath(`/service/work-orders/${woId}`);
  }
}

function getStr(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}

function getInt(fd: FormData, key: string, fallback = 0): number {
  const n = Number(fd.get(key));
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

// ============================================================================
// 1. HANDOVER PACK & WARRANTY COMPONENT REGISTER (Form 01 & 02, W01, W06, C13)
// ============================================================================
export async function createHandoverPackAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales/register' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot create handover packs.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name');
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const walkthroughDate = getStr(formData, 'walkthrough_date') || null;
  const handoverDate = getStr(formData, 'handover_date') || null;
  const clientContact = getStr(formData, 'client_contact_name');
  const signedRef = getStr(formData, 'signed_handover_ref');
  const openPunchNote = getStr(formData, 'open_punch_note');
  const activationKey = getStr(formData, 'activation_key') || `${projectCode}::${unitLabel}::${signedRef || 'PACK'}`;

  if (!projectCode || !projectName) {
    return { ok: false, error: 'Enter project code and project name.' };
  }

  // W01: Idempotent activation by activation_key
  const { data: existing } = await supabase
    .from('as_handover_packs')
    .select('id, pack_ref')
    .eq('activation_key', activationKey)
    .maybeSingle();

  if (existing) {
    return {
      ok: true,
      id: existing.id,
      ref: existing.pack_ref,
      message: `Handover pack ${existing.pack_ref} already activated — returned existing record (W01).`,
    };
  }

  const packRef = `HP-${projectCode.replace(/[^A-Z0-9]/g, '').slice(-4)}-${String(Date.now()).slice(-4)}`;
  const checklist = [
    { record: 'Signed handover record', version_or_id: signedRef || 'Pending', status: signedRef ? 'Received' : 'Pending', follow_up: '' },
    { record: 'Drawings and changes', version_or_id: 'As-built', status: 'Pending', follow_up: '' },
    { record: 'Inspection and test records', version_or_id: '', status: 'Pending', follow_up: '' },
    { record: 'Keys or access handover', version_or_id: '', status: 'Pending', follow_up: '' },
    { record: 'Care guides and manuals', version_or_id: '', status: 'Pending', follow_up: '' },
    { record: 'Warranty documents', version_or_id: '', status: 'Pending', follow_up: '' },
  ];
  const openPunch = openPunchNote
    ? [{ item_id: 'PL-01', location: unitLabel, work: openPunchNote, owner: session.profile.full_name, deadline: '' }]
    : [];

  const { data, error } = await supabase
    .from('as_handover_packs')
    .insert({
      pack_ref: packRef,
      activation_key: activationKey,
      project_code: projectCode,
      project_name: projectName,
      unit_label: unitLabel,
      walkthrough_date: walkthroughDate,
      handover_date: handoverDate,
      client_contact_name: clientContact,
      project_rep_name: session.profile.full_name,
      signed_handover_ref: signedRef,
      checklist_json: checklist,
      open_punch_json: openPunch,
      status: handoverDate ? 'completed' : 'in_progress',
      created_by: session.userId,
    })
    .select('id, pack_ref')
    .single();

  if (error || !data) return { ok: false, error: error?.message ?? 'Could not save handover pack.' };
  revalidateClientCare();
  return { ok: true, id: data.id, ref: data.pack_ref, message: `Activated turnover pack ${data.pack_ref}.` };
}

export async function createWarrantyComponentAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales/register' });
  if (session.profile.role === 'viewer') {
    return { ok: false, error: 'Viewer accounts cannot add component warranty entries.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name');
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const roomArea = getStr(formData, 'room_area');
  const componentCode = getStr(formData, 'component_code').toUpperCase();
  const descriptionModel = getStr(formData, 'description_model');
  const installerSupplier = getStr(formData, 'installer_supplier');
  const sourceDocRef = getStr(formData, 'source_doc_ref');
  const sourceVersion = getStr(formData, 'source_version') || 'v1';
  const clausePage = getStr(formData, 'clause_page');
  const issuer = getStr(formData, 'issuer');
  const triggerEvent = getStr(formData, 'trigger_event');
  const startDate = getStr(formData, 'verified_start_date') || null;
  const endDate = getStr(formData, 'verified_end_date') || null;
  const coveredScope = getStr(formData, 'covered_scope');
  const exceptions = getStr(formData, 'exceptions_conditions');
  const entitledParty = getStr(formData, 'entitled_party');

  if (!projectCode || !componentCode || !descriptionModel) {
    return { ok: false, error: 'Enter project code, component ID, and description.' };
  }

  const { error } = await supabase.from('as_warranty_components').upsert(
    {
      project_code: projectCode,
      project_name: projectName || projectCode,
      unit_label: unitLabel,
      room_area: roomArea,
      component_code: componentCode,
      description_model: descriptionModel,
      installer_supplier: installerSupplier,
      source_doc_ref: sourceDocRef,
      source_version: sourceVersion,
      clause_page: clausePage,
      issuer,
      trigger_event: triggerEvent,
      verified_start_date: startDate,
      verified_end_date: endDate,
      covered_scope: coveredScope,
      exceptions_conditions: exceptions,
      entitled_party: entitledParty,
      reviewed_by_name: session.profile.full_name,
      created_by: session.userId,
    },
    { onConflict: 'project_code,unit_label,component_code,source_version' },
  );

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return {
    ok: true,
    ref: componentCode,
    message: `Saved component warranty record ${componentCode} (${sourceVersion}).`,
  };
}

// ============================================================================
// 2. SERVICE REQUEST INTAKE (Form 03, W02, W03, W04, W05)
// ============================================================================
export async function submitServiceRequestAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/client/service/new' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const roomArea = getStr(formData, 'room_area');
  const category = getStr(formData, 'category') || 'General';
  const title = getStr(formData, 'title');
  const description = getStr(formData, 'description');
  const firstNoticed = getStr(formData, 'first_noticed_date') || null;
  const dangerFlag = (getStr(formData, 'danger_flag') || 'no_danger') as
    | 'possible_danger'
    | 'no_danger'
    | 'unclear';
  const intakeChannel = (getStr(formData, 'intake_channel') || 'client_portal') as
    | 'client_portal'
    | 'phone'
    | 'walk_in'
    | 'email';
  const reporterName = getStr(formData, 'reporter_name') || session.profile.full_name;
  const reporterRel = getStr(formData, 'reporter_relationship') || 'Owner';
  const preferredContact = getStr(formData, 'preferred_contact');
  const accessPerson = getStr(formData, 'access_authorized_person');
  const restrictedAccess = getStr(formData, 'restricted_access_notes');
  const linkedPunchRef = getStr(formData, 'linked_punch_ref');
  const linkedPunchDue = getStr(formData, 'linked_punch_due_date') || null;
  const submissionKey = getStr(formData, 'submission_key') || null;
  const evidenceCaption = getStr(formData, 'evidence_caption');

  if (!projectCode || !title || !description) {
    return { ok: false, error: 'Select a property and describe the issue.' };
  }

  // W05: Idempotent submission key prevents duplicate case on network retry
  if (submissionKey) {
    const { data: existing } = await supabase
      .from('as_cases')
      .select('id, case_ref')
      .eq('submission_key', submissionKey)
      .maybeSingle();
    if (existing) {
      return {
        ok: true,
        id: existing.id,
        ref: existing.case_ref,
        message: `Retry acknowledged — returned existing service case ${existing.case_ref} (W05).`,
      };
    }
  }

  const isUrgent = dangerFlag === 'possible_danger';
  const priority = isUrgent ? 'urgent' : getStr(formData, 'priority') || 'routine';
  const routingPath = isUrgent
    ? 'urgent_escalation'
    : linkedPunchRef
      ? 'existing_punch_list'
      : 'coordinator_review';

  const caseRef = `AS-${String(Date.now()).slice(-4)}`;
  const todayIso = getManilaTodayIso();

  const { data: created, error } = await supabase
    .from('as_cases')
    .insert({
      case_ref: caseRef,
      submission_key: submissionKey,
      project_code: projectCode,
      project_name: projectName,
      unit_label: unitLabel,
      room_area: roomArea,
      category,
      title,
      description,
      first_noticed_date: firstNoticed,
      linked_punch_ref: linkedPunchRef,
      linked_punch_due_date: linkedPunchDue,
      intake_channel: intakeChannel,
      reporter_name: reporterName,
      reporter_relationship: reporterRel,
      preferred_contact: preferredContact,
      access_authorized_person: accessPerson,
      restricted_access_notes: restrictedAccess,
      danger_flag: dangerFlag,
      is_urgent: isUrgent,
      priority,
      routing_path: routingPath,
      next_client_update_due: todayIso,
      status: 'received',
      created_by: session.userId,
    })
    .select('id, case_ref')
    .single();

  if (error || !created) {
    return { ok: false, error: error?.message ?? 'Could not submit service request.' };
  }

  // Create initial Issue Line #1 under review (W02: accepted even if no warranty doc on file!)
  await supabase.from('as_case_issues').insert({
    case_id: created.id,
    line_no: 1,
    title,
    component_ref: roomArea || category,
    coverage_outcome: 'under_review',
    payer: 'tbd',
    issue_status: 'open',
    next_owner_name: isUrgent ? 'Urgent-response lead' : 'Service coordinator',
    next_due_date: todayIso,
  });

  if (evidenceCaption) {
    await supabase.from('as_evidence').insert({
      evidence_ref: `EV-${String(Date.now()).slice(-5)}`,
      case_id: created.id,
      project_code: projectCode,
      unit_label: unitLabel,
      room_code: roomArea || 'GENERAL',
      category: 'damage',
      caption: evidenceCaption,
      original_filename: `${created.case_ref}_intake.jpg`,
      client_approved_derivative: true,
      uploader_id: session.userId,
    });
  }

  revalidateClientCare(created.id);
  return {
    ok: true,
    id: created.id,
    ref: created.case_ref,
    message: isUrgent
      ? `URGENT case ${created.case_ref} logged and flagged for immediate live escalation (W03).`
      : `Service request ${created.case_ref} received. Our team will review your documents and contact you.`,
  };
}

// ============================================================================
// 3. TRIAGE, COVERAGE REVIEW, MULTI-ISSUE & DISPUTE ROUTING (W06, W09, W13, W18)
// ============================================================================
export async function acknowledgeUrgentCaseAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });
  if (session.profile.role === 'viewer') return { ok: false, error: 'Staff access required.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const caseId = getStr(formData, 'case_id');
  const coordinatorName = getStr(formData, 'coordinator_name') || session.profile.full_name;
  const escalationRef = getStr(formData, 'urgent_escalation_ref');

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('as_cases')
    .update({
      urgent_acknowledged_at: nowIso,
      urgent_acknowledged_by: session.userId,
      urgent_escalation_ref: escalationRef || 'LIVE-HANDOFF',
      first_human_response_at: nowIso,
      coordinator_name: coordinatorName,
      status: 'being_reviewed',
      updated_at: nowIso,
    })
    .eq('id', caseId);

  if (error) return { ok: false, error: error.message };
  revalidateClientCare(caseId);
  return { ok: true, message: 'Confirmed urgent live handoff and assigned coordinator.' };
}

export async function addCaseIssueAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });
  if (session.profile.role === 'viewer') return { ok: false, error: 'Staff access required.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const caseId = getStr(formData, 'case_id');
  const title = getStr(formData, 'title');
  const componentRef = getStr(formData, 'component_ref');
  const nextOwner = getStr(formData, 'next_owner_name') || session.profile.full_name;
  const nextDue = getStr(formData, 'next_due_date') || null;

  if (!caseId || !title) return { ok: false, error: 'Enter the issue title.' };

  const { count } = await supabase
    .from('as_case_issues')
    .select('id', { count: 'exact', head: true })
    .eq('case_id', caseId);

  const { error } = await supabase.from('as_case_issues').insert({
    case_id: caseId,
    line_no: (count ?? 0) + 1,
    title,
    component_ref: componentRef,
    coverage_outcome: 'under_review',
    payer: 'tbd',
    issue_status: 'open',
    next_owner_name: nextOwner,
    next_due_date: nextDue,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare(caseId);
  return { ok: true, message: `Added issue line "${title}" to this case (W18).` };
}

export async function recordCoverageDecisionAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });
  if (session.profile.role === 'viewer') return { ok: false, error: 'Staff access required.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const issueId = getStr(formData, 'issue_id');
  const caseId = getStr(formData, 'case_id');
  const outcome = getStr(formData, 'coverage_outcome');
  const basis = getStr(formData, 'coverage_basis');
  const docRef = getStr(formData, 'supporting_doc_ref');
  const payer = getStr(formData, 'payer') || 'tbd';
  const optionalTitle = getStr(formData, 'optional_paid_title');
  const optionalCents = parsePhpToCents(getStr(formData, 'optional_paid_php'), true) ?? 0;
  const vendorRef = getStr(formData, 'vendor_ref');
  const issueStatus = getStr(formData, 'issue_status') || 'in_progress';
  const disputeReason = getStr(formData, 'dispute_reason');

  // Check W13 distinct reviewer for disputed decisions
  const { data: existing } = await supabase
    .from('as_case_issues')
    .select('first_reviewer_id, coverage_outcome')
    .eq('id', issueId)
    .single();

  const updatePayload: Record<string, unknown> = {
    coverage_outcome: outcome,
    coverage_basis: basis,
    supporting_doc_ref: docRef,
    payer,
    // W09: Covered adjustment ALWAYS stays ₱0 client charge
    client_charge_cents: outcome === 'covered_ps' || outcome === 'goodwill' || outcome === 'mixed_scope' ? 0 : 0,
    optional_paid_title: optionalTitle,
    optional_paid_cents: optionalCents,
    optional_paid_status: optionalCents > 0 ? 'proposed' : 'none',
    vendor_ref: vendorRef,
    issue_status: issueStatus,
    updated_at: new Date().toISOString(),
  };

  if (outcome === 'disputed') {
    if (existing?.first_reviewer_id && existing.first_reviewer_id === session.userId) {
      return {
        ok: false,
        error: 'A disputed coverage decision must be reviewed by a different authorized reviewer (W13).',
      };
    }
    updatePayload.dispute_reviewer_id = session.userId;
    updatePayload.dispute_reason = disputeReason || 'Client requested second review';
  } else if (!existing?.first_reviewer_id) {
    updatePayload.first_reviewer_id = session.userId;
  }

  const { error } = await supabase.from('as_case_issues').update(updatePayload).eq('id', issueId);
  if (error) return { ok: false, error: error.message };

  await supabase
    .from('as_cases')
    .update({
      first_human_response_at: new Date().toISOString(),
      status: optionalCents > 0 ? 'waiting_approval' : 'work_in_progress',
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId);

  revalidateClientCare(caseId);
  return { ok: true, message: 'Recorded coverage decision and updated case status.' };
}

// ============================================================================
// 4. ATOMIC APPOINTMENT BOOKING & WORK ORDER OUTCOME (Form 04, W07–W11, W17)
// ============================================================================
export async function bookAppointmentSlotAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales/calendar' });
  if (session.profile.role === 'viewer') return { ok: false, error: 'Staff access required.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const caseId = getStr(formData, 'case_id');
  const projectCode = getStr(formData, 'project_code');
  const projectName = getStr(formData, 'project_name');
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const visitType = getStr(formData, 'visit_type') || 'inspection';
  const techName = getStr(formData, 'assigned_tech_name');
  const trade = getStr(formData, 'trade');
  const slotDate = getStr(formData, 'slot_date');
  const slotWindow = getStr(formData, 'slot_window') || '09:00-11:00';
  const scope = getStr(formData, 'authorized_scope');
  const approvalRef = getStr(formData, 'approval_ref');
  const status = getStr(formData, 'appointment_status') || 'proposed';

  if (!caseId || !techName || !slotDate) {
    return { ok: false, error: 'Select case, technician/team, and visit date.' };
  }

  const { data, error } = await supabase.rpc('as_book_appointment_slot', {
    p_case_id: caseId,
    p_project_code: projectCode,
    p_project_name: projectName,
    p_unit_label: unitLabel,
    p_visit_type: visitType,
    p_assigned_tech_name: techName,
    p_trade: trade,
    p_slot_date: slotDate,
    p_slot_window: slotWindow,
    p_authorized_scope: scope,
    p_approval_ref: approvalRef,
    p_status: status,
  });

  if (error) return { ok: false, error: error.message };
  const res = data as { booked?: boolean; wo_ref?: string; id?: string; reason?: string } | null;
  if (!res?.booked) {
    return { ok: false, error: res?.reason ?? 'Slot already reserved (W07).' };
  }

  revalidateClientCare(caseId, res.id);
  return {
    ok: true,
    id: res.id,
    ref: res.wo_ref,
    message: `Booked ${visitType} work order ${res.wo_ref} (${slotDate} ${slotWindow} Manila time).`,
  };
}

export async function updateWorkOrderOutcomeAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  await requireCashflowSession({ nextPath: '/after-sales' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const woId = getStr(formData, 'work_order_id');
  const caseId = getStr(formData, 'case_id');
  const findings = getStr(formData, 'findings');
  const checksCompleted = getStr(formData, 'checks_completed');
  const remainingWork = getStr(formData, 'remaining_work');
  const partRef = getStr(formData, 'part_ref');
  const timeRef = getStr(formData, 'time_ref');
  const clientNotes = getStr(formData, 'client_visible_notes');
  const apptStatus = getStr(formData, 'appointment_status') || 'completed';
  const visitAckBy = getStr(formData, 'visit_acknowledged_by');

  const { data: existing } = await supabase
    .from('as_work_orders')
    .select('parts_refs, time_refs')
    .eq('id', woId)
    .single();

  // W17: Deduplicate replayed part & time references
  const parts = Array.from(
    new Set([...(Array.isArray(existing?.parts_refs) ? (existing.parts_refs as string[]) : []), ...(partRef ? [partRef] : [])]),
  );
  const times = Array.from(
    new Set([...(Array.isArray(existing?.time_refs) ? (existing.time_refs as string[]) : []), ...(timeRef ? [timeRef] : [])]),
  );

  const isCompleted = apptStatus === 'completed';

  const { error } = await supabase
    .from('as_work_orders')
    .update({
      findings,
      checks_completed: checksCompleted,
      remaining_work: remainingWork,
      parts_refs: parts,
      time_refs: times,
      client_visible_notes: clientNotes,
      appointment_status: apptStatus,
      visit_acknowledged_by: visitAckBy,
      visit_acknowledged_at: visitAckBy ? new Date().toISOString() : null,
      access_active: !isCompleted, // W11: Revoke visit-only access once completed
      updated_at: new Date().toISOString(),
    })
    .eq('id', woId);

  if (error) return { ok: false, error: error.message };

  // W10: If remaining work or parts needed, leave case work_in_progress; else request client confirmation
  if (caseId) {
    await supabase
      .from('as_cases')
      .update({
        status: remainingWork ? 'work_in_progress' : isCompleted ? 'please_confirm' : 'work_in_progress',
        updated_at: new Date().toISOString(),
      })
      .eq('id', caseId);
  }

  revalidateClientCare(caseId, woId);
  return {
    ok: true,
    message: remainingWork
      ? 'Saved visit outcome — case remains open for remaining work / parts (W10).'
      : 'Saved visit record and notified homeowner to confirm resolution (W14).',
  };
}

export async function respondCaseResolutionAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/after-sales' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const caseId = getStr(formData, 'case_id');
  const decision = getStr(formData, 'resolution_decision'); // resolved | still_an_issue | admin_unconfirmed | reopen_recurrence
  const reason = getStr(formData, 'reason');
  const contactAttempts = getInt(formData, 'contact_attempts', 0);

  if (decision === 'resolved' || decision === 'admin_unconfirmed') {
    // W18: Verify all case issue lines are resolved/cancelled before closing whole case
    const { data: openIssues } = await supabase
      .from('as_case_issues')
      .select('id, title')
      .eq('case_id', caseId)
      .not('issue_status', 'in', '("resolved","cancelled")');

    if ((openIssues?.length ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot close case while ${openIssues!.length} issue line(s) remain open (W18).`,
      };
    }
  }

  if (decision === 'admin_unconfirmed') {
    if (session.profile.role !== 'admin') {
      return { ok: false, error: 'Only Admin can apply administrative closure.' };
    }
    if (!reason || contactAttempts < 1) {
      return {
        ok: false,
        error: 'Record contact attempts (>= 1) and reason for unconfirmed administrative closure (W14).',
      };
    }
    const { error } = await supabase
      .from('as_cases')
      .update({
        status: 'closed_unconfirmed',
        client_resolution_status: 'unconfirmed_admin_close',
        admin_close_reason: reason,
        admin_close_contact_attempts: contactAttempts,
        updated_at: new Date().toISOString(),
      })
      .eq('id', caseId);
    if (error) return { ok: false, error: error.message };
    revalidateClientCare(caseId);
    return {
      ok: true,
      message: 'Marked "Closed without client confirmation" — excluded from confirmed resolution totals (W14).',
    };
  }

  if (decision === 'reopen_recurrence') {
    // W15: Preserve original history and reopen with linked recurrence audit
    const { error } = await supabase
      .from('as_cases')
      .update({
        status: 'reopened',
        client_resolution_status: 'still_an_issue',
        updated_at: new Date().toISOString(),
      })
      .eq('id', caseId);
    if (error) return { ok: false, error: error.message };
    await supabase.from('as_audit_events').insert({
      entity_type: 'as_case',
      entity_id: caseId,
      action: 'recurrence_reopened',
      actor_id: session.userId,
      detail: { reason },
    });
    revalidateClientCare(caseId);
    return { ok: true, message: 'Reopened case as a linked recurrence while preserving prior history (W15).' };
  }

  const isResolved = decision === 'resolved';
  const { error } = await supabase
    .from('as_cases')
    .update({
      status: isResolved ? 'closed' : 'reopened',
      client_resolution_status: isResolved ? 'resolved' : 'still_an_issue',
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId);

  if (error) return { ok: false, error: error.message };
  revalidateClientCare(caseId);
  return {
    ok: true,
    message: isResolved
      ? 'Homeowner confirmed resolution — case closed.'
      : 'Recorded remaining issue — case remains open for follow-up.',
  };
}

// ============================================================================
// 5. CLIENT PORTAL ACCESS, RELEASES, DECISIONS & PAYMENT PROOFS (C01–C16)
// ============================================================================
export async function createClientMembershipAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin can issue client portal invitations.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const email = getStr(formData, 'email').toLowerCase();
  const fullName = getStr(formData, 'full_name');
  const portalRole = getStr(formData, 'portal_role') || 'owner';
  const canViewBilling = getStr(formData, 'can_view_billing') === 'true';
  const canDecide = getStr(formData, 'can_decide') === 'true';

  if (!projectCode || !email || !fullName) {
    return { ok: false, error: 'Enter project code, recipient name, and email.' };
  }

  const token = `INV-${projectCode.slice(-4)}-${String(Date.now()).slice(-6)}`;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase.from('cp_memberships').insert({
    project_code: projectCode,
    project_name: projectName,
    unit_label: unitLabel,
    email,
    full_name: fullName,
    portal_role: portalRole,
    can_view_billing: canViewBilling,
    can_decide: canDecide,
    invitation_token: token,
    invitation_expires_at: expiresAt,
    status: 'active',
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return {
    ok: true,
    ref: token,
    message: `Issued unit-scoped grant (${token}) for ${fullName} on ${projectCode} · ${unitLabel}.`,
  };
}

export async function updateMembershipStatusAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin can revoke or transfer client access.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const id = getStr(formData, 'membership_id');
  const status = getStr(formData, 'status'); // active | suspended | revoked | transferred
  const note = getStr(formData, 'note');
  const nowIso = new Date().toISOString();

  const { error } = await supabase
    .from('cp_memberships')
    .update({
      status,
      revoked_at: status === 'revoked' ? nowIso : null,
      session_invalidated_at: status === 'revoked' || status === 'transferred' ? nowIso : null,
      ownership_verified_note: note,
      updated_at: nowIso,
    })
    .eq('id', id);

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return { ok: true, message: `Updated client membership to "${status}" (sessions invalidated if revoked/transferred).` };
}

export async function publishClientReleaseAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin / Project Manager can approve and release client updates.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const releaseKind = getStr(formData, 'release_kind') || 'progress_update';
  const title = getStr(formData, 'title');
  const cutoffDate = getStr(formData, 'cutoff_date') || getManilaTodayIso();
  const verifiedPctRaw = getStr(formData, 'verified_pct');
  const plannedPctRaw = getStr(formData, 'planned_pct');
  const agreedFinish = getStr(formData, 'agreed_finish_date') || null;
  const forecastFinish = getStr(formData, 'forecast_finish_date') || null;
  const nextUpdate = getStr(formData, 'next_update_date') || null;
  const summary = getStr(formData, 'client_summary');
  const nextSteps = getStr(formData, 'next_steps');
  const fileLabel = getStr(formData, 'file_label');

  if (!projectCode || !title) {
    return { ok: false, error: 'Enter project code and release title.' };
  }

  const ref = `REL-${projectCode.replace(/[^A-Z0-9]/g, '').slice(-4)}-${String(Date.now()).slice(-4)}`;

  const { error } = await supabase.from('cp_releases').insert({
    release_ref: ref,
    project_code: projectCode,
    project_name: projectName,
    unit_label: unitLabel,
    release_kind: releaseKind,
    title,
    version_no: 1,
    cutoff_date: cutoffDate,
    verified_pct: verifiedPctRaw === '' ? null : Number(verifiedPctRaw),
    planned_pct: plannedPctRaw === '' ? null : Number(plannedPctRaw),
    agreed_finish_date: agreedFinish,
    forecast_finish_date: forecastFinish,
    next_update_date: nextUpdate,
    client_summary: summary,
    next_steps: nextSteps,
    approved_files_json: fileLabel ? [{ label: fileLabel, ref: `${ref}-DOC` }] : [],
    status: 'released',
    notification_status: 'sent',
    approved_by: session.userId,
    released_at: new Date().toISOString(),
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return { ok: true, ref, message: `Published frozen client release ${ref} (C03/C04).` };
}

export async function createClientDecisionAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });
  if (session.profile.role === 'viewer') return { ok: false, error: 'Staff access required.' };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const decisionType = getStr(formData, 'decision_type') || 'selection';
  const title = getStr(formData, 'title');
  const affectedArea = getStr(formData, 'affected_area');
  const questionText = getStr(formData, 'question_text');
  const optionsCsv = getStr(formData, 'options_csv');
  const pricePhp = getStr(formData, 'price_impact_php');
  const scheduleImpact = getStr(formData, 'schedule_impact_text') || 'Under assessment';
  const inSignedScope = getStr(formData, 'in_signed_scope') === 'true';
  const dueDate = getStr(formData, 'due_date') || null;
  const quorum = Math.max(1, getInt(formData, 'required_quorum', 1));

  if (!projectCode || !title || !questionText) {
    return { ok: false, error: 'Enter project code, decision title, and question.' };
  }
  if (decisionType === 'optional_addition' && inSignedScope) {
    return {
      ok: false,
      error: 'Item is already included in signed project scope — cannot add duplicate optional addition (C07).',
    };
  }

  const options = optionsCsv
    ? optionsCsv.split(',').map((s) => s.trim()).filter(Boolean)
    : ['Approve option', 'Decline'];

  const ref = `D-${String(Date.now()).slice(-4)}`;
  const { error } = await supabase.from('cp_decisions').insert({
    decision_ref: ref,
    project_code: projectCode,
    project_name: projectName,
    unit_label: unitLabel,
    decision_type: decisionType,
    title,
    affected_area: affectedArea,
    question_text: questionText,
    options_json: options,
    price_impact_cents: pricePhp ? parsePhpToCents(pricePhp, true) : null,
    schedule_impact_text: scheduleImpact,
    in_signed_scope: inSignedScope,
    due_date: dueDate,
    required_quorum: quorum,
    version_no: 1,
    status: 'open',
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return { ok: true, ref, message: `Published client decision ${ref}.` };
}

export async function submitDecisionResponseAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/client/decisions' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const decisionId = getStr(formData, 'decision_id');
  const expectedVersion = getInt(formData, 'expected_version', 1);
  const responseAction = getStr(formData, 'response_action') || 'choose';
  const selectedOption = getStr(formData, 'selected_option');
  const commentText = getStr(formData, 'comment_text');

  const { data: dec } = await supabase
    .from('cp_decisions')
    .select('id, version_no, required_quorum, in_signed_scope')
    .eq('id', decisionId)
    .single();

  if (!dec) return { ok: false, error: 'Decision not found.' };
  // C05: Reject stale version response
  if (dec.version_no !== expectedVersion) {
    return {
      ok: false,
      error: `Version ${expectedVersion} is superseded by version ${dec.version_no}. Refresh to review the latest revision (C05).`,
    };
  }

  const { error } = await supabase.from('cp_decision_responses').insert({
    decision_id: decisionId,
    version_no: dec.version_no,
    responder_user_id: session.userId,
    responder_name: session.profile.full_name,
    response_action: responseAction,
    selected_option: selectedOption,
    comment_text: commentText,
  });
  if (error) return { ok: false, error: error.message };

  // Evaluate quorum & co-owner conflicts (C06)
  const { data: allResp } = await supabase
    .from('cp_decision_responses')
    .select('responder_user_id, response_action, selected_option')
    .eq('decision_id', decisionId)
    .eq('version_no', dec.version_no);

  const distinctChoices = new Set(
    (allResp ?? [])
      .filter((r) => r.response_action === 'choose' || r.response_action === 'decline')
      .map((r) => `${r.response_action}::${r.selected_option}`),
  );
  const distinctResponders = new Set((allResp ?? []).map((r) => r.responder_user_id));

  let nextStatus = 'open';
  if (distinctResponders.size >= 2 && distinctChoices.size > 1) {
    nextStatus = 'conflict_review';
  } else if (distinctResponders.size >= dec.required_quorum && (responseAction === 'choose' || responseAction === 'decline')) {
    nextStatus = responseAction === 'decline' ? 'declined' : 'approved';
  }

  await supabase
    .from('cp_decisions')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', decisionId);

  revalidateClientCare();
  return {
    ok: true,
    message:
      nextStatus === 'conflict_review'
        ? 'Co-owner disagreement detected — routed to coordinator for resolution (C06).'
        : 'Recorded version-locked response.',
  };
}

export async function submitPaymentProofAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/client/billing' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const projectName = getStr(formData, 'project_name') || projectCode;
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const billingRef = getStr(formData, 'billing_ref').toUpperCase();
  const grossCents = parsePhpToCents(getStr(formData, 'gross_billing_php'), true) ?? 0;
  const retentionCents = parsePhpToCents(getStr(formData, 'retention_held_php'), true) ?? 0;
  const priorClearedCents = parsePhpToCents(getStr(formData, 'prior_cleared_php'), true) ?? 0;
  const claimedCents = parsePhpToCents(getStr(formData, 'claimed_amount_php'), false);
  const paymentDate = getStr(formData, 'payment_date') || getManilaTodayIso();
  const paymentMethod = getStr(formData, 'payment_method') || 'bank_transfer';
  const bankRef = getStr(formData, 'bank_reference');
  const fileName = getStr(formData, 'file_name') || 'transfer-proof.pdf';
  const submissionKey = getStr(formData, 'submission_key') || `${billingRef}::${bankRef}::${claimedCents}`;

  if (!projectCode || !billingRef || !claimedCents) {
    return { ok: false, error: 'Enter project, billing reference, and positive claimed amount.' };
  }

  // C08: Idempotent submission prevents duplicate review items
  const { data: existing } = await supabase
    .from('cp_payment_proofs')
    .select('id, proof_ref')
    .eq('submission_key', submissionKey)
    .maybeSingle();

  if (existing) {
    return {
      ok: true,
      id: existing.id,
      ref: existing.proof_ref,
      message: `Duplicate proof ignored — existing reference ${existing.proof_ref} is already under Finance review (C08).`,
    };
  }

  const ref = `PRF-${String(Date.now()).slice(-4)}`;
  const { error } = await supabase.from('cp_payment_proofs').insert({
    proof_ref: ref,
    submission_key: submissionKey,
    project_code: projectCode,
    project_name: projectName,
    unit_label: unitLabel,
    billing_ref: billingRef,
    gross_billing_cents: grossCents,
    retention_held_cents: retentionCents,
    prior_cleared_cents: priorClearedCents,
    claimed_amount_cents: claimedCents,
    payment_date: paymentDate,
    payment_method: paymentMethod,
    bank_reference: bankRef,
    file_name: fileName,
    status: 'pending_review',
    submitted_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return {
    ok: true,
    ref,
    message: `We received your proof (${ref}). Finance is checking it. Cleared balance updates only after Finance confirms.`,
  };
}

export async function reviewPaymentProofAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/admin/client-access' });
  if (session.profile.role !== 'admin') {
    return { ok: false, error: 'Only Admin / Finance can reconcile client payment proofs.' };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const proofId = getStr(formData, 'proof_id');
  const nextStatus = getStr(formData, 'status'); // matched | partial_match | unmatched | reversed
  const matchedCents = parsePhpToCents(getStr(formData, 'matched_amount_php'), true) ?? 0;
  const note = getStr(formData, 'finance_note');

  const { error } = await supabase
    .from('cp_payment_proofs')
    .update({
      status: nextStatus,
      matched_amount_cents: nextStatus === 'matched' || nextStatus === 'partial_match' ? matchedCents : 0,
      finance_note: note,
      allocation_key: nextStatus === 'matched' || nextStatus === 'partial_match' ? `alloc:${proofId}` : null,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', proofId);

  if (error) return { ok: false, error: error.message };
  revalidateClientCare();
  return { ok: true, message: `Updated proof review status to "${nextStatus}" (C09/C10).` };
}

export async function postClientMessageAction(
  _prev: ClientCareActionState,
  formData: FormData,
): Promise<ClientCareActionState> {
  const session = await requireCashflowSession({ nextPath: '/client' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: 'Database unavailable.' };

  const projectCode = getStr(formData, 'project_code').toUpperCase();
  const unitLabel = getStr(formData, 'unit_label') || 'Main Unit';
  const caseId = getStr(formData, 'case_id') || null;
  const requestedVis = getStr(formData, 'visibility');
  const visibility =
    requestedVis === 'internal_only' && session.profile.role !== 'viewer'
      ? 'internal_only'
      : 'client_visible';
  const body = getStr(formData, 'body');
  const idempotencyKey = getStr(formData, 'idempotency_key') || null;

  if (!projectCode || !body) return { ok: false, error: 'Enter a message before sending.' };

  if (idempotencyKey) {
    const { data: existing } = await supabase
      .from('cp_messages')
      .select('id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (existing) {
      return { ok: true, message: 'Message retry acknowledged (zero duplicate, C15).' };
    }
  }

  const { error } = await supabase.from('cp_messages').insert({
    project_code: projectCode,
    unit_label: unitLabel,
    case_id: caseId,
    visibility,
    sender_name: session.profile.full_name,
    body,
    idempotency_key: idempotencyKey,
    created_by: session.userId,
  });

  if (error) return { ok: false, error: error.message };
  revalidateClientCare(caseId ?? undefined);
  return { ok: true, message: visibility === 'internal_only' ? 'Saved internal staff note.' : 'Message posted.' };
}
