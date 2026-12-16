'use server';

import { revalidatePath } from 'next/cache';
import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  addDaysIso,
  parsePhpToCents,
} from '@/domain/cashflow';
import { parseDecimalToHundredths } from '@/domain/estimates';
import {
  buildDefaultResidentialTasks,
  checkDuplicateChangeOrder,
  checkTurnoverReadiness,
  validateScheduleBaseline,
  type OperationalStage,
  type PmTaskRow,
} from '@/domain/pm';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type PmActionResult = {
  ok: boolean;
  message: string;
  pmProjectId?: string;
  cfProjectId?: string;
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * P01 & P02: Link an existing Cash Flow project OR create a new linked project (1:1 cf_projects).
 * Retrying the same cf_project_id or contract_ref reopens the existing job with ZERO financial postings!
 */
export async function createOrLinkPmProjectAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/pm/new',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const mode = String(formData.get('setup_mode') ?? 'link_cf'); // 'link_cf' | 'create_new'
  const existingCfId = String(formData.get('cf_project_id') ?? '').trim();
  const contractRef = String(formData.get('contract_ref') ?? '').trim().toUpperCase() || null;
  const stage = String(formData.get('operational_stage') ?? 'active') as OperationalStage;
  const agreedStart = String(formData.get('agreed_start_date') ?? '').trim() || getManilaTodayIso();
  const agreedFinish = String(formData.get('agreed_finish_date') ?? '').trim() || addDaysIso(agreedStart, 180);
  const municipality = String(formData.get('municipality') ?? '').trim();
  const province = String(formData.get('province') ?? '').trim();
  const seedTemplate = formData.get('seed_residential_template') === 'true';

  // P01: Idempotent check by contract_ref
  if (contractRef) {
    const { data: byContract } = await supabase
      .from('pm_projects')
      .select('id, cf_project_id')
      .eq('contract_ref', contractRef)
      .maybeSingle();

    if (byContract) {
      return {
        ok: true,
        pmProjectId: byContract.id,
        cfProjectId: byContract.cf_project_id,
        message: `Contract ${contractRef} is already linked to an active operations workspace (reopened without creating duplicates).`,
      };
    }
  }

  let cfProjectId = existingCfId;

  if (mode === 'link_cf') {
    if (!/^[0-9a-f-]{36}$/i.test(existingCfId)) {
      return { ok: false, message: 'Select an existing Cash Flow project to link.' };
    }
    // P02: If already linked, reopen cleanly without touching transactions or wallets!
    const { data: existingLink } = await supabase
      .from('pm_projects')
      .select('id, cf_project_id')
      .eq('cf_project_id', existingCfId)
      .maybeSingle();

    if (existingLink) {
      return {
        ok: true,
        pmProjectId: existingLink.id,
        cfProjectId: existingLink.cf_project_id,
        message: 'Operations workspace already exists for this Cash Flow project.',
      };
    }
  } else {
    const code = String(formData.get('project_code') ?? '').trim().toUpperCase();
    const name = String(formData.get('project_name') ?? '').trim();
    const clientName = String(formData.get('client_name') ?? '').trim();
    const contractCents = parsePhpToCents(String(formData.get('contract_php') ?? '0'), true, false) ?? 0;
    const budgetCents = parsePhpToCents(String(formData.get('budget_php') ?? '0'), true, false) ?? 0;

    if (code.length < 2 || name.length < 2) {
      return { ok: false, message: 'Enter both a project code and project title.' };
    }

    const { data: insertedCf, error: cfErr } = await supabase
      .from('cf_projects')
      .insert({
        code,
        name,
        client_name: clientName,
        location: [municipality, province].filter(Boolean).join(', '),
        project_type: 'build',
        status: 'active',
        contract_amount_cents: contractCents,
        budget_cents: budgetCents,
        start_date: agreedStart,
        target_end_date: agreedFinish,
        created_by: session.userId,
      })
      .select('id')
      .single();

    if (cfErr || !insertedCf) {
      return {
        ok: false,
        message: `Could not register project: ${cfErr?.message ?? 'Code may already exist'}`,
      };
    }
    cfProjectId = insertedCf.id;
  }

  const { data: pmRow, error: pmErr } = await supabase
    .from('pm_projects')
    .insert({
      cf_project_id: cfProjectId,
      contract_ref: contractRef,
      operational_stage: stage,
      agreed_start_date: agreedStart,
      agreed_finish_date: agreedFinish,
      forecast_finish_date: agreedFinish,
      municipality,
      province,
      project_manager_id: session.userId,
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (pmErr || !pmRow) {
    if (pmErr && /relation .*pm_projects.* does not exist/i.test(pmErr.message)) {
      return {
        ok: false,
        message: 'Run supabase/migrations/006_project_management_schema.sql in Supabase SQL Editor first.',
      };
    }
    return { ok: false, message: `Could not create operations workspace: ${pmErr?.message ?? 'Unknown error'}` };
  }

  if (seedTemplate) {
    const defaults = buildDefaultResidentialTasks();
    const totalDays = Math.max(30, Math.round((new Date(agreedFinish).getTime() - new Date(agreedStart).getTime()) / 86_400_000));
    const stepDays = Math.max(7, Math.floor(totalDays / defaults.length));

    await supabase.from('pm_tasks').insert(
      defaults.map((t, i) => {
        const start = addDaysIso(agreedStart, i * stepDays);
        const end = i === defaults.length - 1 ? agreedFinish : addDaysIso(agreedStart, (i + 1) * stepDays);
        return {
          pm_project_id: pmRow.id,
          task_code: t.task_code,
          phase_name: t.phase_name,
          title: t.title,
          unit: t.unit,
          approved_qty: t.approved_qty,
          weight_pct: t.weight_pct,
          planned_pct_cutoff: 0,
          baseline_start: start,
          baseline_finish: end,
          forecast_start: start,
          forecast_finish: end,
          predecessor_task_code: t.predecessor_task_code,
          requires_inspection: t.requires_inspection,
          sort_order: i,
        };
      }),
    );
  }

  revalidatePath('/pm', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    pmProjectId: pmRow.id,
    cfProjectId,
    message: 'Project operations workspace ready (existing finance history preserved, zero cash entries posted).',
  };
}

export async function addPmTaskAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const taskCode = String(formData.get('task_code') ?? '').trim().toUpperCase();
  const phaseName = String(formData.get('phase_name') ?? 'Construction').trim();
  const title = String(formData.get('title') ?? '').trim();
  const unit = String(formData.get('unit') ?? 'lot');
  const approvedQtyH = parseDecimalToHundredths(String(formData.get('approved_qty') ?? '1'), false);
  const weightPct = Number.parseFloat(String(formData.get('weight_pct') ?? '0')) || 0;
  const plannedPct = Number.parseFloat(String(formData.get('planned_pct_cutoff') ?? '0')) || 0;
  const pred = String(formData.get('predecessor_task_code') ?? '').trim().toUpperCase();
  const start = String(formData.get('baseline_start') ?? '').trim() || null;
  const finish = String(formData.get('baseline_finish') ?? '').trim() || null;
  const drawingRef = String(formData.get('drawing_ref') ?? '').trim();
  const drawingRev = String(formData.get('drawing_rev') ?? '').trim();
  const requiresInspection = formData.get('requires_inspection') === 'true';

  if (!taskCode || title.length < 2 || !approvedQtyH) {
    return { ok: false, message: 'Provide a task code, title, and positive scope quantity.' };
  }

  const { error } = await supabase.from('pm_tasks').insert({
    pm_project_id: pmProjectId,
    task_code: taskCode,
    phase_name: phaseName,
    title,
    unit,
    approved_qty: approvedQtyH / 100,
    weight_pct: weightPct,
    planned_pct_cutoff: Math.max(0, Math.min(100, plannedPct)),
    predecessor_task_code: pred,
    baseline_start: start,
    baseline_finish: finish,
    forecast_start: start,
    forecast_finish: finish,
    drawing_ref: drawingRef,
    drawing_rev: drawingRev,
    requires_inspection: requiresInspection,
  });

  if (error) return { ok: false, message: `Could not add task: ${error.message}` };
  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  return { ok: true, message: `Task ${taskCode} added.` };
}

/** P03: Enforces exact 100% task weights and zero dependency cycles before approving baseline! */
export async function approveBaselineAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const [pmRes, tasksRes] = await Promise.all([
    supabase.from('pm_projects').select('id, baseline_version').eq('id', pmProjectId).maybeSingle(),
    supabase.from('pm_tasks').select('task_code, title, weight_pct, predecessor_task_code').eq('pm_project_id', pmProjectId),
  ]);

  if (!pmRes.data) return { ok: false, message: 'Project not found.' };

  const validation = validateScheduleBaseline((tasksRes.data ?? []) as PmTaskRow[]);
  if (!validation.valid) {
    return { ok: false, message: validation.errors.join(' ') };
  }

  const nextVer = (pmRes.data.baseline_version ?? 0) + 1;
  await supabase
    .from('pm_projects')
    .update({
      baseline_version: nextVer,
      baseline_approved_at: new Date().toISOString(),
      operational_stage: 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', pmProjectId);

  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  return { ok: true, message: `Baseline 0${nextVer} approved (weights verified at 100.00%, zero dependency cycles).` };
}

/** P05: Updates current forecast date while preserving agreed contractual finish date untouched. */
export async function updateProjectForecastAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const forecastFinish = String(formData.get('forecast_finish_date') ?? '').trim();
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(forecastFinish)) {
    return { ok: false, message: 'Choose a valid forecast finish date.' };
  }

  await supabase
    .from('pm_projects')
    .update({
      forecast_finish_date: forecastFinish,
      forecast_updated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', pmProjectId);

  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return { ok: true, message: `Forecast finish updated to ${forecastFinish} (agreed completion date preserved).` };
}

/** P06 & P08: Submits daily site diary & reported quantity (pending engineer review; idempotent submission_key!). */
export async function submitDailyReportAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const reportDate = String(formData.get('report_date') ?? getManilaTodayIso());
  const shift = String(formData.get('shift') ?? 'Day');
  const weather = String(formData.get('weather_conditions') ?? 'Clear').trim();
  const crewCount = Math.max(0, Number.parseInt(String(formData.get('crew_count') ?? '0'), 10) || 0);
  const equipmentNotes = String(formData.get('equipment_notes') ?? '').trim();
  const tomorrowPlan = String(formData.get('tomorrow_plan') ?? '').trim();
  const taskId = String(formData.get('task_id') ?? '').trim();
  const qtyH = parseDecimalToHundredths(String(formData.get('reported_qty') ?? '0'), false);
  const zoneLabel = String(formData.get('zone_label') ?? '').trim();
  const evidenceNote = String(formData.get('evidence_note') ?? '').trim();
  const submissionKey = String(formData.get('submission_key') ?? '').trim().slice(0, 120);

  // P08: Idempotent retry protection
  if (submissionKey) {
    const { data: existing } = await supabase
      .from('pm_daily_reports')
      .select('id')
      .eq('reported_by', session.userId)
      .eq('submission_key', submissionKey)
      .maybeSingle();

    if (existing) {
      return {
        ok: true,
        message: 'Daily site report already submitted (retry safely ignored without adding duplicate quantities).',
      };
    }
  }

  const { data: report, error: repErr } = await supabase
    .from('pm_daily_reports')
    .insert({
      pm_project_id: pmProjectId,
      report_date: reportDate,
      shift,
      weather_conditions: weather,
      crew_count: crewCount,
      equipment_notes: equipmentNotes,
      tomorrow_plan: tomorrowPlan,
      submission_key: submissionKey || null,
      status: 'submitted',
      reported_by: session.userId,
    })
    .select('id')
    .single();

  if (repErr || !report) {
    return { ok: false, message: `Could not submit daily report: ${repErr?.message ?? 'Unknown error'}` };
  }

  if (/^[0-9a-f-]{36}$/i.test(taskId) && qtyH && qtyH > 0) {
    await supabase.from('pm_report_lines').insert({
      report_id: report.id,
      pm_project_id: pmProjectId,
      task_id: taskId,
      reported_qty: qtyH / 100,
      zone_label: zoneLabel,
      evidence_note: evidenceNote,
      status: 'pending_review',
    });
  }

  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return {
    ok: true,
    message: 'Daily site report submitted for Site Engineer review (official progress updates only after approval).',
  };
}

/** P06, P07 & P09: Atomic engineer verification via PostgreSQL pm_verify_report_line RPC! */
export async function verifyReportLineAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const lineId = String(formData.get('line_id') ?? '');
  const decision = String(formData.get('decision') ?? 'approve');
  const acceptQtyH =
    decision === 'return'
      ? 0
      : parseDecimalToHundredths(String(formData.get('accept_qty') ?? '0'), true);
  const comment = String(formData.get('review_comment') ?? '').trim();

  if (acceptQtyH === null) {
    return { ok: false, message: 'Enter a valid non-negative accepted quantity.' };
  }

  const { data, error } = await supabase.rpc('pm_verify_report_line', {
    p_line_id: lineId,
    p_accept_qty: acceptQtyH / 100,
    p_comment: comment,
  });

  if (error) {
    return { ok: false, message: error.message || 'Verification failed or conflicted.' };
  }

  const resObj = (data ?? {}) as { line_status?: string; verified_qty?: number; approved_qty?: number };
  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return {
    ok: true,
    message:
      resObj.line_status === 'returned'
        ? 'Line returned with comments (0 additional progress credited).'
        : `Approved! Verified total is now ${resObj.verified_qty ?? 0} of ${resObj.approved_qty ?? 0}.`,
  };
}

export async function createPmIssueAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  if (title.length < 2) return { ok: false, message: 'Enter a concise issue or RFI title.' };

  const { error } = await supabase.from('pm_issues').insert({
    pm_project_id: pmProjectId,
    issue_kind: String(formData.get('issue_kind') ?? 'site_issue'),
    title,
    description: String(formData.get('description') ?? '').trim(),
    affected_task_code: String(formData.get('affected_task_code') ?? '').trim().toUpperCase(),
    drawing_ref: String(formData.get('drawing_ref') ?? '').trim(),
    owner_name: String(formData.get('owner_name') ?? '').trim(),
    due_date: String(formData.get('due_date') ?? '').trim() || null,
    priority: String(formData.get('priority') ?? 'normal'),
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return { ok: true, message: 'Issue / decision item logged.' };
}

export async function resolvePmIssueAction(
  pmProjectId: string,
  issueId: string,
  resolutionNote: string,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: `/pm/${pmProjectId}/issues` });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase
    .from('pm_issues')
    .update({ status: 'resolved', resolution_note: resolutionNote, updated_at: new Date().toISOString() })
    .eq('id', issueId);

  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return { ok: true, message: 'Issue resolved.' };
}

/** P10: Material requests & delivery receipts track accepted/rejected/remaining with zero duplicate payable. */
export async function createPmMaterialAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const itemName = String(formData.get('item_name') ?? '').trim();
  const orderedH = parseDecimalToHundredths(String(formData.get('ordered_qty') ?? '0'), false);
  if (itemName.length < 2 || !orderedH) {
    return { ok: false, message: 'Enter material name and positive ordered quantity.' };
  }

  const { error } = await supabase.from('pm_materials').insert({
    pm_project_id: pmProjectId,
    item_name: itemName,
    unit: String(formData.get('unit') ?? 'pcs').trim(),
    cost_code: String(formData.get('cost_code') ?? '').trim(),
    ordered_qty: orderedH / 100,
    po_ref: String(formData.get('po_ref') ?? '').trim(),
    needed_date: String(formData.get('needed_date') ?? '').trim() || null,
    status: 'ordered',
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}/issues`);
  return { ok: true, message: `Material order "${itemName}" logged.` };
}

export async function recordMaterialDeliveryAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const materialId = String(formData.get('material_id') ?? '');
  const deliveredH = parseDecimalToHundredths(String(formData.get('delivered_qty') ?? '0'), true) ?? 0;
  const rejectedH = parseDecimalToHundredths(String(formData.get('rejected_qty') ?? '0'), true) ?? 0;
  const drRef = String(formData.get('dr_ref') ?? '').trim();

  const { data: mat } = await supabase
    .from('pm_materials')
    .select('ordered_qty')
    .eq('id', materialId)
    .maybeSingle();

  const accepted = Math.max(0, (deliveredH - rejectedH) / 100);
  const ordered = Number(mat?.ordered_qty ?? 0);
  const nextStatus = accepted >= ordered ? 'delivered' : accepted > 0 ? 'partially_delivered' : 'ordered';

  await supabase
    .from('pm_materials')
    .update({
      delivered_qty: deliveredH / 100,
      rejected_qty: rejectedH / 100,
      dr_ref: drRef,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', materialId);

  revalidatePath(`/pm/${pmProjectId}/issues`);
  return {
    ok: true,
    message: `Delivery updated: ${accepted} accepted, ${Math.max(0, ordered - accepted)} remaining (no duplicate payable created).`,
  };
}

/** P15: Uploading a new current drawing supersedes older revisions of the same sheet automatically. */
export async function uploadPmDrawingAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const discipline = String(formData.get('discipline') ?? 'Architectural').trim();
  const sheetNo = String(formData.get('sheet_no') ?? '').trim().toUpperCase();
  const title = String(formData.get('title') ?? '').trim();
  const revisionNo = String(formData.get('revision_no') ?? 'Rev 01').trim();
  const isClientVisible = formData.get('is_client_visible') === 'true';
  const file = formData.get('file');

  if (!sheetNo || title.length < 2) {
    return { ok: false, message: 'Enter sheet number and drawing title.' };
  }

  let storagePath: string | null = null;
  let fileName = '';

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_RECEIPT_BYTES) return { ok: false, message: 'File exceeds 5 MB limit.' };
    if (!ALLOWED_RECEIPT_MIMES.includes(file.type as (typeof ALLOWED_RECEIPT_MIMES)[number])) {
      return { ok: false, message: 'File must be JPEG, PNG, WebP, or PDF.' };
    }
    const ext = MIME_TO_EXT[file.type] ?? 'bin';
    storagePath = `${pmProjectId}/${crypto.randomUUID()}.${ext}`;
    fileName = file.name.slice(0, 200);
    const buffer = Buffer.from(await file.arrayBuffer());
    const { error: upErr } = await supabase.storage
      .from('pm-files')
      .upload(storagePath, buffer, { contentType: file.type, upsert: false });
    if (upErr) return { ok: false, message: `Upload failed: ${upErr.message}` };
  }

  // Supersede previous current revisions of the same sheet_no (P15)
  await supabase
    .from('pm_drawings')
    .update({ release_status: 'superseded' })
    .eq('pm_project_id', pmProjectId)
    .eq('sheet_no', sheetNo)
    .eq('release_status', 'current');

  const { error } = await supabase.from('pm_drawings').insert({
    pm_project_id: pmProjectId,
    discipline,
    sheet_no: sheetNo,
    title,
    revision_no: revisionNo,
    release_status: 'current',
    effective_date: getManilaTodayIso(),
    storage_path: storagePath,
    file_name: fileName,
    is_client_visible: isClientVisible,
    uploaded_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  return { ok: true, message: `Drawing ${sheetNo} (${revisionNo}) released as Current.` };
}

export async function updateRemainingCostForecastAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const cents = parsePhpToCents(String(formData.get('remaining_uncommitted_php') ?? '0'), true, false);
  if (cents === null) return { ok: false, message: 'Enter a valid non-negative PHP estimate.' };

  await supabase
    .from('pm_projects')
    .update({ remaining_uncommitted_cents: cents, updated_at: new Date().toISOString() })
    .eq('id', pmProjectId);

  revalidatePath(`/pm/${pmProjectId}/commercial`);
  return { ok: true, message: 'Remaining uncommitted work estimate updated.' };
}

/** P12: Change orders detect duplicate scope keys; pending COs never alter signed contract value. */
export async function createPmChangeOrderAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const coCode = String(formData.get('co_code') ?? '').trim().toUpperCase();
  const title = String(formData.get('title') ?? '').trim();
  const scopeKey = String(formData.get('scope_item_key') ?? '').trim();
  const priceDelta = parsePhpToCents(String(formData.get('price_delta_php') ?? '0'), true, true) ?? 0;
  const budgetDelta = parsePhpToCents(String(formData.get('budget_delta_php') ?? '0'), true, true) ?? 0;
  const timeDelta = Number.parseInt(String(formData.get('time_delta_days') ?? '0'), 10) || 0;

  if (!coCode || title.length < 2) return { ok: false, message: 'Enter change order code and title.' };

  if (scopeKey) {
    const { data: existingCos } = await supabase
      .from('pm_change_orders')
      .select('scope_item_key')
      .eq('pm_project_id', pmProjectId)
      .neq('status', 'rejected');
    const dup = checkDuplicateChangeOrder(
      (existingCos ?? []).map((c) => String(c.scope_item_key ?? '')),
      scopeKey,
    );
    if (dup.duplicate) {
      return { ok: false, message: dup.message ?? 'Duplicate scope item detected.' };
    }
  }

  const { error } = await supabase.from('pm_change_orders').insert({
    pm_project_id: pmProjectId,
    co_code: coCode,
    title,
    scope_item_key: scopeKey,
    initiating_party: String(formData.get('initiating_party') ?? 'Client'),
    reason: String(formData.get('reason') ?? '').trim(),
    price_delta_cents: priceDelta,
    budget_delta_cents: budgetDelta,
    time_delta_days: timeDelta,
    status: 'pending',
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}/commercial`);
  return { ok: true, message: `Change order ${coCode} logged as pending (signed value unchanged until approved).` };
}

export async function decidePmChangeOrderAction(
  pmProjectId: string,
  coId: string,
  decision: 'approved' | 'rejected',
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin'], nextPath: `/pm/${pmProjectId}/commercial` });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: co } = await supabase
    .from('pm_change_orders')
    .select('*, pm_projects(cf_project_id)')
    .eq('id', coId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!co) return { ok: false, message: 'Pending change order not found.' };

  await supabase
    .from('pm_change_orders')
    .update({
      status: decision,
      approved_by: session.userId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', coId);

  if (decision === 'approved') {
    const cfProjectId = (co.pm_projects as unknown as { cf_project_id?: string } | null)?.cf_project_id;
    if (cfProjectId) {
      await supabase.from('project_change_orders').insert({
        project_id: cfProjectId,
        title: `${co.co_code}: ${co.title}`,
        contract_delta_cents: co.price_delta_cents,
        budget_delta_cents: co.budget_delta_cents,
        status: 'approved',
        approved_by: session.userId,
        approved_at: new Date().toISOString(),
        created_by: session.userId,
      });
    }
  }

  revalidatePath(`/pm/${pmProjectId}/commercial`);
  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message:
      decision === 'approved'
        ? 'Change order approved and applied to contract/budget.'
        : 'Change order rejected.',
  };
}

/** P13 & P14: Creates milestone or submits verified milestone to Cash Flow open_items ONCE (zero cash receipt!). */
export async function createPmMilestoneAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const code = String(formData.get('milestone_code') ?? '').trim().toUpperCase();
  const title = String(formData.get('title') ?? '').trim();
  const grossCents = parsePhpToCents(String(formData.get('gross_php') ?? '0'), false, false);
  const retCents = parsePhpToCents(String(formData.get('retention_php') ?? '0'), true, false) ?? 0;

  if (!code || title.length < 2 || !grossCents) {
    return { ok: false, message: 'Enter milestone code, title, and positive gross amount.' };
  }

  const { error } = await supabase.from('pm_milestones').insert({
    pm_project_id: pmProjectId,
    milestone_code: code,
    title,
    trigger_condition: String(formData.get('trigger_condition') ?? '').trim(),
    gross_amount_cents: grossCents,
    retention_cents: Math.min(grossCents, retCents),
    due_date: String(formData.get('due_date') ?? '').trim() || getManilaTodayIso(),
    evidence_note: String(formData.get('evidence_note') ?? '').trim(),
    status: 'ready_for_review',
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}/commercial`);
  return { ok: true, message: `Milestone ${code} added.` };
}

export async function submitMilestoneToFinanceAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const milestoneId = String(formData.get('milestone_id') ?? '');

  const { data: ms } = await supabase
    .from('pm_milestones')
    .select('*, pm_projects(cf_project_id)')
    .eq('id', milestoneId)
    .maybeSingle();

  if (!ms) return { ok: false, message: 'Milestone not found.' };

  // P13 idempotency: retry returns existing linked finance billing without creating duplicate or cash receipt!
  if (ms.finance_open_item_id) {
    return {
      ok: true,
      message: 'This milestone is already linked to a Cash Flow billing record (no duplicate billing or automatic receipt created).',
    };
  }

  const cfProjectId = (ms.pm_projects as unknown as { cf_project_id?: string } | null)?.cf_project_id;
  if (!cfProjectId) return { ok: false, message: 'Linked Cash Flow project not found.' };

  const { data: openItem, error: oiErr } = await supabase
    .from('open_items')
    .insert({
      project_id: cfProjectId,
      direction: 'receivable',
      item_kind: 'billing',
      title: `${ms.milestone_code} · ${ms.title}`,
      reference_no: ms.milestone_code,
      gross_amount_cents: ms.gross_amount_cents,
      retention_withheld_cents: ms.retention_cents,
      due_date: ms.due_date || getManilaTodayIso(),
      notes: ms.evidence_note || 'Verified via Project Management milestone handoff',
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (oiErr || !openItem) {
    return { ok: false, message: `Could not create Cash Flow billing: ${oiErr?.message ?? 'Unknown error'}` };
  }

  await supabase
    .from('pm_milestones')
    .update({
      status: 'billed',
      finance_open_item_id: openItem.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', milestoneId);

  revalidatePath(`/pm/${pmProjectId}/commercial`);
  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message: 'Linked billing created in Cash Flow Open Items. Finance records actual payment when cleared.',
  };
}

export async function createPmPunchItemAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const desc = String(formData.get('description') ?? '').trim();
  if (desc.length < 2) return { ok: false, message: 'Describe the punch list, closeout, or warranty item.' };

  const { error } = await supabase.from('pm_punch_items').insert({
    pm_project_id: pmProjectId,
    item_kind: String(formData.get('item_kind') ?? 'punch'),
    location_zone: String(formData.get('location_zone') ?? '').trim(),
    description: desc,
    trade: String(formData.get('trade') ?? '').trim(),
    owner_name: String(formData.get('owner_name') ?? '').trim(),
    due_date: String(formData.get('due_date') ?? '').trim() || null,
    blocks_handover: formData.get('blocks_handover') === 'true',
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}/turnover`);
  revalidatePath('/pm');
  return { ok: true, message: 'Turnover / punch item added.' };
}

export async function updatePunchItemStatusAction(
  pmProjectId: string,
  itemId: string,
  status: 'open' | 'corrected' | 'verified_closed',
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: `/pm/${pmProjectId}/turnover` });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase
    .from('pm_punch_items')
    .update({
      status,
      verified_by: status === 'verified_closed' ? session.userId : null,
      verified_at: status === 'verified_closed' ? new Date().toISOString() : null,
    })
    .eq('id', itemId);

  revalidatePath(`/pm/${pmProjectId}/turnover`);
  revalidatePath('/pm');
  return { ok: true, message: `Item marked ${status.replace('_', ' ')}.` };
}

/** P17: Blocks completing handover while unresolved blocking punch/closeout items remain! */
export async function completeHandoverAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  await requireCashflowSession({ roles: ['admin'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const { data: items } = await supabase
    .from('pm_punch_items')
    .select('blocks_handover, status, description')
    .eq('pm_project_id', pmProjectId);

  const check = checkTurnoverReadiness((items ?? []) as Array<{ blocks_handover: boolean; status: 'open' | 'corrected' | 'verified_closed'; description: string }>);
  if (!check.readyForHandover) {
    return {
      ok: false,
      message: `Cannot complete handover: ${check.openBlockers} blocking punch/closeout item${check.openBlockers === 1 ? ' is' : 's are'} still unresolved.`,
    };
  }

  await supabase
    .from('pm_projects')
    .update({
      operational_stage: 'handed_over',
      handover_date: getManilaTodayIso(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', pmProjectId);

  revalidatePath(`/pm/${pmProjectId}`, 'layout');
  revalidatePath('/pm');
  return {
    ok: true,
    message: 'Handover recorded! Finance records, collections, and warranty tracking remain accessible.',
  };
}

export async function saveClientUpdateAction(
  _prev: PmActionResult,
  formData: FormData,
): Promise<PmActionResult> {
  const session = await requireCashflowSession({ roles: ['admin', 'encoder'], nextPath: '/pm' });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const pmProjectId = String(formData.get('pm_project_id') ?? '');
  const summary = String(formData.get('summary_text') ?? '').trim();
  const recipient = String(formData.get('recipient') ?? '').trim();
  const channel = String(formData.get('channel') ?? 'messenger').trim();
  const markDelivered = formData.get('mark_delivered') === 'true';

  if (summary.length < 10) return { ok: false, message: 'Enter weekly update text.' };

  const { error } = await supabase.from('pm_client_updates').insert({
    pm_project_id: pmProjectId,
    cutoff_date: getManilaTodayIso(),
    audience: 'client',
    summary_text: summary,
    verified_pct: Number(formData.get('verified_pct') ?? 0),
    planned_pct: Number(formData.get('planned_pct') ?? 0),
    forecast_finish: String(formData.get('forecast_finish') ?? '').trim() || null,
    status: markDelivered ? 'delivered' : 'approved',
    recipient,
    channel,
    delivered_at: markDelivered ? new Date().toISOString() : null,
    created_by: session.userId,
  });

  if (error) return { ok: false, message: error.message };
  revalidatePath(`/pm/${pmProjectId}/reports`);
  return {
    ok: true,
    message: markDelivered
      ? `Client weekly update logged as delivered to ${recipient || 'client'}.`
      : 'Client weekly update approved & saved (not marked delivered yet).',
  };
}
