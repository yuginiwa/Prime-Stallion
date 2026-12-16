'use server';

import { revalidatePath } from 'next/cache';
import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  parsePhpToCents,
} from '@/domain/cashflow';
import {
  canAccessEstimate,
  createRateVersionSchema,
  evaluateScenario,
  numberToHundredths,
  recordDeliverySchema,
  resolveApplicableRate,
  type AreaSource,
  type EstimatePackage,
  type EstimateProjectType,
  type EstimateRow,
  type EstimateStatus,
  type EstimationMode,
  type RateVersionRow,
  type RateVersionStatus,
  type ScenarioLineInput,
} from '@/domain/estimates';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type EstimateActionResult = {
  ok: boolean;
  message: string;
  estimateId?: string;
  revisionId?: string;
  estimateNo?: string;
  handoffRef?: string;
};

export type SaveScenarioPayload = {
  label: string;
  mode: EstimationMode;
  packageName: EstimatePackage;
  lines: ScenarioLineInput[];
  adjustmentsCents?: number;
  discountsCents?: number;
  taxCents?: number;
};

export type SaveEstimatePayload = {
  existingEstimateId?: string | null;
  submissionKey: string;
  requestReview?: boolean;
  leadRef?: string;
  clientName: string;
  clientContact?: string;
  clientEmail?: string;
  projectName: string;
  projectType: EstimateProjectType;
  municipality: string;
  province: string;
  isSampleCalc?: boolean;
  isRestricted?: boolean;
  lotAreaHundredths?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  targetStart?: string;
  siteNotes?: string;
  nextAction?: string;
  nextActionDue?: string | null;
  clientBudgetCents?: number | null;
  budgetIncludesExtras?: boolean;
  areaSource: AreaSource;
  declaredTotalHundredths?: number | null;
  assumptions?: string;
  internalNotes?: string;
  taxWording?: string;
  changeReason?: string;
  selectedScenarioIndex: number;
  scenarios: SaveScenarioPayload[];
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Saves a new estimate or creates a new revision with full server-side recomputation
 * and idempotent submission_key protection (E17). Never writes to /cashflow tables!
 */
export async function saveEstimateAction(
  payload: SaveEstimatePayload,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates/new',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  if (!payload.scenarios || payload.scenarios.length === 0) {
    return { ok: false, message: 'Add at least one estimation scenario before saving.' };
  }

  const todayIso = getManilaTodayIso();
  const submissionKey = payload.submissionKey.trim().slice(0, 120);

  // E17: Idempotent retry check — if this exact submission_key already succeeded, return original result!
  if (submissionKey) {
    const { data: existingRev } = await supabase
      .from('est_revisions')
      .select('id, estimate_id, est_estimates(estimate_no)')
      .eq('created_by', session.userId)
      .eq('submission_key', submissionKey)
      .maybeSingle();

    if (existingRev) {
      const estNo = (existingRev.est_estimates as unknown as { estimate_no?: string } | null)?.estimate_no;
      return {
        ok: true,
        estimateId: existingRev.estimate_id,
        revisionId: existingRev.id,
        estimateNo: estNo,
        message: 'Saved estimate already recorded (duplicate retry safely ignored).',
      };
    }
  }

  // Recompute every scenario on the server so preview and persisted totals match identically
  const evaluatedScenarios = payload.scenarios.map((scen) => ({
    input: scen,
    eval: evaluateScenario({
      mode: scen.mode,
      projectType: payload.projectType,
      lotAreaHundredths: payload.lotAreaHundredths,
      declaredTotalHundredths: payload.declaredTotalHundredths,
      clientBudgetCents: payload.clientBudgetCents,
      adjustmentsCents: scen.adjustmentsCents ?? 0,
      discountsCents: scen.discountsCents ?? 0,
      taxCents: scen.taxCents ?? 0,
      lines: scen.lines,
    }),
  }));

  const selectedIndex = Math.max(
    0,
    Math.min(payload.selectedScenarioIndex, evaluatedScenarios.length - 1),
  );
  const selectedEval = evaluatedScenarios[selectedIndex].eval;

  if (payload.requestReview && selectedEval.needsAreaOrBudget) {
    return {
      ok: false,
      message: 'Enter proposed floor areas or a target budget before submitting for review.',
    };
  }

  const initialStatus = payload.requestReview ? 'in_review' : 'draft';
  let estimateId = payload.existingEstimateId ?? null;
  let estimateNo = '';
  let nextRevisionNo = 1;
  let parentRevisionId: string | null = null;

  if (estimateId) {
    const { data: est, error: estErr } = await supabase
      .from('est_estimates')
      .select('id, estimate_no, owner_id, is_restricted, current_revision_no')
      .eq('id', estimateId)
      .maybeSingle();

    if (estErr || !est) {
      return { ok: false, message: 'Existing estimate not found.' };
    }
    if (!canAccessEstimate(session.profile.role, session.userId, est)) {
      return { ok: false, message: 'You do not have permission to update this estimate.' };
    }
    estimateNo = est.estimate_no;
    nextRevisionNo = est.current_revision_no + 1;

    const { data: prevRev } = await supabase
      .from('est_revisions')
      .select('id')
      .eq('estimate_id', estimateId)
      .eq('revision_no', est.current_revision_no)
      .maybeSingle();
    parentRevisionId = prevRev?.id ?? null;

    await supabase
      .from('est_estimates')
      .update({
        client_name: payload.clientName.trim(),
        client_contact: (payload.clientContact ?? '').trim(),
        client_email: (payload.clientEmail ?? '').trim(),
        project_name: payload.projectName.trim() || 'Untitled Estimate',
        project_type: payload.projectType,
        municipality: payload.municipality.trim(),
        province: payload.province.trim(),
        is_sample_calc: Boolean(payload.isSampleCalc || selectedEval.usesSampleRates),
        is_restricted: Boolean(payload.isRestricted),
        lot_area_sqm:
          payload.lotAreaHundredths != null ? payload.lotAreaHundredths / 100 : null,
        bedrooms: payload.bedrooms ?? null,
        bathrooms: payload.bathrooms ?? null,
        target_start: (payload.targetStart ?? '').trim(),
        site_notes: (payload.siteNotes ?? '').trim(),
        next_action: (payload.nextAction ?? '').trim(),
        next_action_due: payload.nextActionDue || null,
        current_revision_no: nextRevisionNo,
        latest_status: initialStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', estimateId);
  } else {
    const { data: insertedEst, error: insertEstErr } = await supabase
      .from('est_estimates')
      .insert({
        owner_id: session.userId,
        lead_ref: (payload.leadRef ?? '').trim(),
        client_name: payload.clientName.trim(),
        client_contact: (payload.clientContact ?? '').trim(),
        client_email: (payload.clientEmail ?? '').trim(),
        project_name: payload.projectName.trim() || 'Untitled Residential Estimate',
        project_type: payload.projectType,
        municipality: payload.municipality.trim(),
        province: payload.province.trim(),
        is_sample_calc: Boolean(payload.isSampleCalc || selectedEval.usesSampleRates),
        is_restricted: Boolean(payload.isRestricted),
        lot_area_sqm:
          payload.lotAreaHundredths != null ? payload.lotAreaHundredths / 100 : null,
        bedrooms: payload.bedrooms ?? null,
        bathrooms: payload.bathrooms ?? null,
        target_start: (payload.targetStart ?? '').trim(),
        site_notes: (payload.siteNotes ?? '').trim(),
        next_action:
          (payload.nextAction ?? '').trim() ||
          (payload.requestReview ? 'Await estimator review' : 'Complete scope and submit for review'),
        next_action_due: payload.nextActionDue || null,
        current_revision_no: 1,
        latest_status: initialStatus,
      })
      .select('id, estimate_no')
      .single();

    if (insertEstErr || !insertedEst) {
      if (insertEstErr && /relation .*est_estimates.* does not exist/i.test(insertEstErr.message)) {
        return {
          ok: false,
          message:
            'Run supabase/migrations/004_estimates_schema.sql in Supabase SQL Editor first to enable saving estimates.',
        };
      }
      return {
        ok: false,
        message: `Could not create estimate: ${insertEstErr?.message ?? 'Unknown error'}`,
      };
    }

    estimateId = insertedEst.id;
    estimateNo = insertedEst.estimate_no;
  }

  const { data: revision, error: revErr } = await supabase
    .from('est_revisions')
    .insert({
      estimate_id: estimateId,
      revision_no: nextRevisionNo,
      parent_revision_id: parentRevisionId,
      status: initialStatus,
      submission_key: submissionKey || null,
      client_budget_cents: payload.clientBudgetCents ?? null,
      budget_includes_extras: Boolean(payload.budgetIncludesExtras),
      area_source: payload.areaSource,
      declared_total_sqm:
        payload.declaredTotalHundredths != null
          ? payload.declaredTotalHundredths / 100
          : null,
      assumptions: (payload.assumptions ?? '').trim(),
      internal_notes: (payload.internalNotes ?? '').trim(),
      tax_wording:
        (payload.taxWording ?? '').trim() ||
        'Preliminary selling estimate only. Confirm final tax treatment, plans, and site conditions before formal quotation.',
      change_reason:
        (payload.changeReason ?? '').trim() ||
        (nextRevisionNo === 1 ? 'Initial preliminary estimate' : `Revision R${String(nextRevisionNo).padStart(2, '0')}`),
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (revErr || !revision) {
    return {
      ok: false,
      message: `Could not save revision: ${revErr?.message ?? 'Unknown error'}`,
    };
  }

  let selectedScenarioId: string | null = null;

  for (let i = 0; i < evaluatedScenarios.length; i++) {
    const { input, eval: ev } = evaluatedScenarios[i];
    const { data: scenRow, error: scenErr } = await supabase
      .from('est_scenarios')
      .insert({
        revision_id: revision.id,
        label: input.label.trim() || `Scenario ${i + 1}`,
        mode: input.mode,
        package_name: input.packageName,
        pricing_date: todayIso,
        total_area_sqm: ev.totalAreaHundredths / 100,
        footprint_sqm: ev.footprintHundredths > 0 ? ev.footprintHundredths / 100 : null,
        building_subtotal_cents: ev.buildingSubtotalCents,
        extras_subtotal_cents: ev.extrasSubtotalCents,
        allowances_subtotal_cents: ev.allowancesSubtotalCents,
        adjustments_cents: ev.adjustmentsCents,
        discounts_cents: ev.discountsCents,
        tax_cents: ev.taxCents,
        preliminary_total_cents: ev.preliminaryTotalCents,
        budget_diff_cents: ev.budgetDiffCents,
        is_complete: ev.isComplete,
        uses_sample_rates: ev.usesSampleRates,
        needs_rate_review: ev.needsRateReview,
        warnings: [...ev.warnings, ...ev.blockingErrors],
        sort_order: i,
      })
      .select('id')
      .single();

    if (scenErr || !scenRow) continue;
    if (i === selectedIndex) selectedScenarioId = scenRow.id;

    if (ev.lines.length > 0) {
      await supabase.from('est_scenario_lines').insert(
        ev.lines.map((line, idx) => ({
          scenario_id: scenRow.id,
          line_kind: line.lineKind,
          level_label: line.levelLabel.trim(),
          space_type: line.spaceType,
          description: line.description.trim() || 'Scope item',
          quantity: line.effectiveQtyHundredths / 100,
          unit: line.unit,
          length_m: line.lengthHundredths != null ? line.lengthHundredths / 100 : null,
          width_m: line.widthHundredths != null ? line.widthHundredths / 100 : null,
          unit_count: line.unitCount ?? null,
          deduction_qty: (line.deductionHundredths ?? 0) / 100,
          measurement_source: line.measurementSource,
          coverage_state: line.coverageState,
          parent_line_ref: line.coversFullFloor ? 'full_floor' : '',
          rate_version_id:
            line.rateVersionId && /^[0-9a-f-]{36}$/i.test(line.rateVersionId)
              ? line.rateVersionId
              : null,
          rate_snapshot_cents: line.rateCents,
          rate_label_snapshot: line.rateLabel ?? '',
          line_total_cents: line.lineTotalCents,
          supplied_by: (line.suppliedBy ?? '').trim(),
          note: (line.note ?? '').trim(),
          sort_order: idx,
        })),
      );
    }
  }

  if (selectedScenarioId) {
    await supabase
      .from('est_revisions')
      .update({ selected_scenario_id: selectedScenarioId })
      .eq('id', revision.id);
  }

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    revision_id: revision.id,
    action: payload.requestReview
      ? 'submit_review'
      : nextRevisionNo === 1
        ? 'create'
        : 'new_revision',
    actor_id: session.userId,
    reason: payload.changeReason || '',
    metadata: {
      revision_no: nextRevisionNo,
      preliminary_total_cents: selectedEval.preliminaryTotalCents,
      total_area_sqm: selectedEval.totalAreaHundredths / 100,
    },
  });

  revalidatePath('/estimates', 'layout');
  revalidatePath('/portal');

  return {
    ok: true,
    estimateId: estimateId ?? undefined,
    revisionId: revision.id,
    estimateNo,
    message: payload.requestReview
      ? `Saved ${estimateNo} R${String(nextRevisionNo).padStart(2, '0')} and submitted for review.`
      : `Saved ${estimateNo} R${String(nextRevisionNo).padStart(2, '0')} as draft.`,
  };
}

/**
 * E12: Reprice an existing estimate as a fresh revision using current approved rates
 * without modifying the original saved revision snapshot!
 */
export async function repriceAsNewRevisionAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const sourceRevisionId = String(formData.get('source_revision_id') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(estimateId) || !/^[0-9a-f-]{36}$/i.test(sourceRevisionId)) {
    return { ok: false, message: 'Invalid estimate or revision reference.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const [estRes, revRes, scenRes, ratesRes] = await Promise.all([
    supabase.from('est_estimates').select('*').eq('id', estimateId).maybeSingle<EstimateRow>(),
    supabase.from('est_revisions').select('*').eq('id', sourceRevisionId).maybeSingle(),
    supabase
      .from('est_scenarios')
      .select('*, est_scenario_lines(*)')
      .eq('revision_id', sourceRevisionId)
      .order('sort_order', { ascending: true }),
    supabase.from('est_rate_versions').select('*'),
  ]);

  if (!estRes.data || !revRes.data || !scenRes.data || scenRes.data.length === 0) {
    return { ok: false, message: 'Source revision could not be loaded.' };
  }

  const est = estRes.data;
  if (!canAccessEstimate(session.profile.role, session.userId, est)) {
    return { ok: false, message: 'Access denied.' };
  }

  const rates = (ratesRes.data ?? []) as RateVersionRow[];
  const todayIso = getManilaTodayIso();

  const repricedScenarios: SaveScenarioPayload[] = scenRes.data.map((scen) => {
    const rawLines = (scen.est_scenario_lines ?? []) as Array<Record<string, unknown>>;
    const rebuiltLines: ScenarioLineInput[] = rawLines.map((l, idx) => {
      const lineKind = String(l.line_kind) as ScenarioLineInput['lineKind'];
      const spaceType = String(l.space_type) as ScenarioLineInput['spaceType'];
      const unit = String(l.unit) as ScenarioLineInput['unit'];
      const coverageState = String(l.coverage_state) as ScenarioLineInput['coverageState'];
      let rateCents =
        l.rate_snapshot_cents !== null && l.rate_snapshot_cents !== undefined
          ? Number(l.rate_snapshot_cents)
          : null;
      let rateVersionId = l.rate_version_id ? String(l.rate_version_id) : null;
      let rateLabel = String(l.rate_label_snapshot ?? '');
      let rateIsSample = false;
      let rateHasConflict = false;

      if (lineKind === 'area' && coverageState === 'priced_extra') {
        const res = resolveApplicableRate({
          rates,
          projectType: est.project_type,
          packageName: scen.package_name as EstimatePackage,
          spaceType,
          unit,
          province: est.province,
          municipality: est.municipality,
          pricingDate: todayIso,
          allowSampleFallback: true,
        });
        if (res.status === 'matched') {
          rateCents = res.rate.rate_cents;
          rateVersionId = res.rate.id;
          rateLabel = `${res.rate.code} · ${res.rate.display_name}`;
          rateIsSample = res.isSampleRate;
        } else if (res.status === 'conflict') {
          rateHasConflict = true;
          rateCents = null;
        }
      }

      return {
        id: `reprice-${idx}`,
        lineKind,
        levelLabel: String(l.level_label ?? ''),
        spaceType,
        description: String(l.description ?? 'Line item'),
        quantityHundredths: numberToHundredths(Number(l.quantity ?? 0)),
        unit,
        lengthHundredths: l.length_m != null ? numberToHundredths(Number(l.length_m)) : null,
        widthHundredths: l.width_m != null ? numberToHundredths(Number(l.width_m)) : null,
        unitCount: l.unit_count != null ? Number(l.unit_count) : null,
        deductionHundredths: numberToHundredths(Number(l.deduction_qty ?? 0)),
        measurementSource: String(l.measurement_source ?? 'client_statement') as AreaSource,
        coverageState,
        coversFullFloor: l.parent_line_ref === 'full_floor',
        rateVersionId,
        rateCents,
        rateLabel,
        rateIsSample,
        rateHasConflict,
        suppliedBy: String(l.supplied_by ?? ''),
        note: String(l.note ?? ''),
      };
    });

    return {
      label: String(scen.label ?? 'Repriced Option'),
      mode: scen.mode as EstimationMode,
      packageName: scen.package_name as EstimatePackage,
      lines: rebuiltLines,
      adjustmentsCents: Number(scen.adjustments_cents ?? 0),
      discountsCents: Number(scen.discounts_cents ?? 0),
      taxCents: Number(scen.tax_cents ?? 0),
    };
  });

  const selectedIndex = Math.max(
    0,
    scenRes.data.findIndex((s) => s.id === revRes.data.selected_scenario_id),
  );

  return saveEstimateAction({
    existingEstimateId: est.id,
    submissionKey: `reprice-${sourceRevisionId}-${Date.now()}`,
    requestReview: false,
    clientName: est.client_name,
    clientContact: est.client_contact,
    clientEmail: est.client_email,
    projectName: est.project_name,
    projectType: est.project_type,
    municipality: est.municipality,
    province: est.province,
    isRestricted: est.is_restricted,
    lotAreaHundredths: est.lot_area_sqm != null ? numberToHundredths(est.lot_area_sqm) : null,
    bedrooms: est.bedrooms,
    bathrooms: est.bathrooms,
    targetStart: est.target_start,
    siteNotes: est.site_notes,
    nextAction: 'Review repriced revision before issuing',
    nextActionDue: est.next_action_due,
    clientBudgetCents:
      revRes.data.client_budget_cents != null ? Number(revRes.data.client_budget_cents) : null,
    budgetIncludesExtras: Boolean(revRes.data.budget_includes_extras),
    areaSource: revRes.data.area_source as AreaSource,
    declaredTotalHundredths:
      revRes.data.declared_total_sqm != null
        ? numberToHundredths(Number(revRes.data.declared_total_sqm))
        : null,
    assumptions: String(revRes.data.assumptions ?? ''),
    internalNotes: String(revRes.data.internal_notes ?? ''),
    taxWording: String(revRes.data.tax_wording ?? ''),
    changeReason: `Repriced from R${String(revRes.data.revision_no).padStart(2, '0')} using rates effective ${todayIso}`,
    selectedScenarioIndex: selectedIndex,
    scenarios: repricedScenarios,
  });
}

export async function submitRevisionForReviewAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase
    .from('est_revisions')
    .update({ status: 'in_review', updated_at: new Date().toISOString() })
    .eq('id', revisionId)
    .eq('estimate_id', estimateId);

  if (error) return { ok: false, message: error.message || 'Could not submit for review.' };

  await supabase
    .from('est_estimates')
    .update({
      latest_status: 'in_review',
      next_action: 'Estimator / Approver review pending',
      updated_at: new Date().toISOString(),
    })
    .eq('id', estimateId);

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    revision_id: revisionId,
    action: 'submit_review',
    actor_id: session.userId,
  });

  revalidatePath('/estimates', 'layout');
  revalidatePath('/portal');
  return { ok: true, message: 'Revision submitted for review.' };
}

export async function reviewDecisionAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  const reviewNotes = String(formData.get('review_notes') ?? '').trim().slice(0, 2000);
  const validUntil = String(formData.get('valid_until') ?? '').trim() || null;
  const allowPartialRelease = formData.get('allow_partial_release') === 'true';

  if (!['approve', 'request_changes'].includes(decision)) {
    return { ok: false, message: 'Invalid review decision.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  // Server-side guard: block approving sample rates or unapproved partial scopes (E09, E13)
  if (decision === 'approve') {
    const { data: rev } = await supabase
      .from('est_revisions')
      .select('selected_scenario_id')
      .eq('id', revisionId)
      .maybeSingle();

    if (rev?.selected_scenario_id) {
      const { data: scen } = await supabase
        .from('est_scenarios')
        .select('is_complete, uses_sample_rates, needs_rate_review')
        .eq('id', rev.selected_scenario_id)
        .maybeSingle();

      if (scen?.uses_sample_rates) {
        return {
          ok: false,
          message:
            'Cannot approve for client issue while using inactive sample rates. Publish approved rates in Rate Library and reprice as a new revision.',
        };
      }
      if (scen?.needs_rate_review) {
        return {
          ok: false,
          message: 'Cannot approve while one or more rows require rate review.',
        };
      }
      if (scen && !scen.is_complete && !allowPartialRelease) {
        return {
          ok: false,
          message:
            'This revision has pending scope items (Partial estimate). Check "Approve partial-scope release" explicitly to issue a partial estimate.',
        };
      }
    }
  }

  const nowIso = new Date().toISOString();
  const nextStatus = decision === 'approve' ? 'approved' : 'changes_requested';

  const { error } = await supabase
    .from('est_revisions')
    .update({
      status: nextStatus,
      reviewer_id: session.userId,
      review_notes: reviewNotes,
      reviewed_at: nowIso,
      approved_by: decision === 'approve' ? session.userId : null,
      approved_at: decision === 'approve' ? nowIso : null,
      valid_until: decision === 'approve' ? validUntil : null,
      is_partial_release: decision === 'approve' && allowPartialRelease,
      partial_release_approved_by:
        decision === 'approve' && allowPartialRelease ? session.userId : null,
      updated_at: nowIso,
    })
    .eq('id', revisionId)
    .eq('estimate_id', estimateId);

  if (error) return { ok: false, message: error.message || 'Could not record review decision.' };

  await supabase
    .from('est_estimates')
    .update({
      latest_status: nextStatus,
      next_action:
        decision === 'approve'
          ? 'Ready to issue client PDF / Messenger reply'
          : 'Revise scope or areas per reviewer notes',
      updated_at: nowIso,
    })
    .eq('id', estimateId);

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    revision_id: revisionId,
    action:
      decision === 'approve' && allowPartialRelease
        ? 'partial_release_approved'
        : decision === 'approve'
          ? 'approve'
          : 'request_changes',
    actor_id: session.userId,
    reason: reviewNotes,
  });

  revalidatePath('/estimates', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    message:
      decision === 'approve'
        ? allowPartialRelease
          ? 'Approved as a Partial Estimate for client sharing.'
          : 'Revision approved and locked for client issue.'
        : 'Returned to sales with requested changes.',
  };
}

/** E14: Explicitly records actual client delivery (copying/downloading alone never marks sent!). */
export async function recordDeliveryAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const parsed = recordDeliverySchema.safeParse({
    estimate_id: String(formData.get('estimate_id') ?? ''),
    revision_id: String(formData.get('revision_id') ?? ''),
    channel: String(formData.get('channel') ?? 'messenger'),
    recipient: String(formData.get('recipient') ?? ''),
    next_action: String(formData.get('next_action') ?? 'Follow up on preliminary estimate'),
    next_action_due: String(formData.get('next_action_due') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check delivery details.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: rev } = await supabase
    .from('est_revisions')
    .select('id, status')
    .eq('id', parsed.data.revision_id)
    .eq('estimate_id', parsed.data.estimate_id)
    .maybeSingle();

  if (!rev || !['approved', 'issued'].includes(rev.status)) {
    return {
      ok: false,
      message: 'Only an Approved revision can be marked as issued to a client.',
    };
  }

  // Mark any previously issued revisions as superseded
  await supabase
    .from('est_revisions')
    .update({ status: 'superseded' })
    .eq('estimate_id', parsed.data.estimate_id)
    .eq('status', 'issued')
    .neq('id', parsed.data.revision_id);

  await supabase
    .from('est_revisions')
    .update({ status: 'issued', updated_at: new Date().toISOString() })
    .eq('id', parsed.data.revision_id);

  await supabase
    .from('est_estimates')
    .update({
      latest_status: 'issued',
      next_action: parsed.data.next_action,
      next_action_due: parsed.data.next_action_due,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.estimate_id);

  await supabase.from('est_events').insert({
    estimate_id: parsed.data.estimate_id,
    revision_id: parsed.data.revision_id,
    action: 'delivery_recorded',
    actor_id: session.userId,
    channel: parsed.data.channel,
    recipient: parsed.data.recipient,
    reason: parsed.data.next_action,
  });

  revalidatePath('/estimates', 'layout');
  return {
    ok: true,
    message: `Delivery recorded to ${parsed.data.recipient} via ${parsed.data.channel}.`,
  };
}

/** E16: Idempotent formal quotation draft handoff — zero cash movement or project creation! */
export async function createQuotationHandoffAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: est } = await supabase
    .from('est_estimates')
    .select('id, estimate_no, quotation_handoff_ref, latest_status')
    .eq('id', estimateId)
    .maybeSingle();

  if (!est) return { ok: false, message: 'Estimate not found.' };
  if (!['approved', 'issued'].includes(est.latest_status)) {
    return { ok: false, message: 'Approve or issue the estimate before creating a quotation draft.' };
  }

  // E16 idempotency: second click returns the exact same draft quotation reference!
  if (est.quotation_handoff_ref) {
    return {
      ok: true,
      handoffRef: est.quotation_handoff_ref,
      message: `Draft quotation ${est.quotation_handoff_ref} already linked (no duplicate created, zero cash ledger impact).`,
    };
  }

  const ref = est.estimate_no.replace('PS-EST-', 'PS-QT-');
  const { error } = await supabase
    .from('est_estimates')
    .update({
      quotation_handoff_ref: ref,
      quotation_handoff_at: new Date().toISOString(),
      next_action: `Prepare formal quotation ${ref}`,
      updated_at: new Date().toISOString(),
    })
    .eq('id', estimateId)
    .is('quotation_handoff_ref', null);

  if (error) return { ok: false, message: error.message || 'Could not create quotation handoff.' };

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    revision_id: revisionId || null,
    action: 'quotation_handoff',
    actor_id: session.userId,
    reason: `Created linked formal quotation draft ${ref} (no cash flow entry created)`,
    metadata: { quotation_ref: ref },
  });

  revalidatePath('/estimates', 'layout');
  return {
    ok: true,
    handoffRef: ref,
    message: `Formal quotation draft ${ref} prepared. Cash Flow ledger remains completely untouched.`,
  };
}

export async function requestOcularVisitAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const questions = String(formData.get('site_questions') ?? '').trim().slice(0, 500);
  const dueDate = String(formData.get('due_date') ?? '').trim() || null;

  if (questions.length < 3) {
    return { ok: false, message: 'Describe what needs to be checked during the ocular visit.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase
    .from('est_estimates')
    .update({
      next_action: `Ocular visit requested: ${questions.slice(0, 140)}`,
      next_action_due: dueDate,
      updated_at: new Date().toISOString(),
    })
    .eq('id', estimateId);

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    action: 'ocular_requested',
    actor_id: session.userId,
    reason: questions,
    metadata: { target_date: dueDate },
  });

  revalidatePath('/estimates', 'layout');
  return { ok: true, message: 'Ocular site visit task logged.' };
}

export async function updateEstimateDispositionAction(
  estimateId: string,
  status: Extract<EstimateStatus, 'closed_won' | 'closed_lost' | 'on_hold'>,
  reason: string,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: `/estimates/${estimateId}`,
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase
    .from('est_estimates')
    .update({
      latest_status: status,
      next_action: reason.trim().slice(0, 200) || status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', estimateId);

  if (error) return { ok: false, message: 'Could not update estimate status.' };

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    action: 'status_change',
    actor_id: session.userId,
    reason: reason.trim().slice(0, 300),
    metadata: { status },
  });

  revalidatePath('/estimates', 'layout');
  return { ok: true, message: 'Estimate stage updated.' };
}

export async function uploadEstimateFileAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/estimates',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '') || null;
  const file = formData.get('file');

  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: 'Choose a floor plan or reference photo to upload.' };
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return { ok: false, message: 'File exceeds the 5 MB size limit.' };
  }
  if (!ALLOWED_RECEIPT_MIMES.includes(file.type as (typeof ALLOWED_RECEIPT_MIMES)[number])) {
    return { ok: false, message: 'File must be JPEG, PNG, WebP, or PDF.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const ext = MIME_TO_EXT[file.type] ?? 'bin';
  const objectKey = `${estimateId}/${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from('estimate-files')
    .upload(objectKey, buffer, { contentType: file.type, upsert: false });

  if (uploadErr) {
    return { ok: false, message: `Upload failed: ${uploadErr.message}` };
  }

  const { error: dbErr } = await supabase.from('est_files').insert({
    estimate_id: estimateId,
    revision_id: revisionId,
    file_name: file.name.slice(0, 200),
    storage_path: objectKey,
    mime_type: file.type,
    size_bytes: file.size,
    uploaded_by: session.userId,
  });

  if (dbErr) {
    await supabase.storage.from('estimate-files').remove([objectKey]);
    return { ok: false, message: `Could not record file: ${dbErr.message}` };
  }

  await supabase.from('est_events').insert({
    estimate_id: estimateId,
    revision_id: revisionId,
    action: 'file_upload',
    actor_id: session.userId,
    reason: file.name.slice(0, 200),
  });

  revalidatePath(`/estimates/${estimateId}`);
  return { ok: true, message: `Uploaded "${file.name}".` };
}

// ============================================================================
// PRICING ADMIN ACTIONS (/estimates/settings/rates)
// ============================================================================

export async function createRateVersionAction(
  _prev: EstimateActionResult,
  formData: FormData,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/estimates/settings/rates',
  });

  const parsed = createRateVersionSchema.safeParse({
    code: String(formData.get('code') ?? ''),
    package_name: String(formData.get('package_name') ?? 'standard'),
    display_name: String(formData.get('display_name') ?? ''),
    project_type: String(formData.get('project_type') ?? 'residential_new'),
    space_type: String(formData.get('space_type') ?? 'enclosed'),
    unit: String(formData.get('unit') ?? 'sqm'),
    province: String(formData.get('province') ?? 'Cavite'),
    municipality: String(formData.get('municipality') ?? ''),
    rate_php: String(formData.get('rate_php') ?? ''),
    effective_from: String(formData.get('effective_from') ?? getManilaTodayIso()),
    status: String(formData.get('status') ?? 'approved'),
    tax_policy_note: String(formData.get('tax_policy_note') ?? ''),
    notes: String(formData.get('notes') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check rate fields.' };
  }

  const rateCents = parsePhpToCents(parsed.data.rate_php, false, false);
  if (rateCents === null) {
    return { ok: false, message: 'Enter a valid positive PHP selling rate.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('est_rate_versions').insert({
    code: parsed.data.code.toUpperCase(),
    package_name: parsed.data.package_name,
    display_name: parsed.data.display_name,
    project_type: parsed.data.project_type,
    space_type: parsed.data.space_type,
    unit: parsed.data.unit,
    province: parsed.data.province,
    municipality: parsed.data.municipality,
    rate_cents: rateCents,
    effective_from: parsed.data.effective_from,
    status: parsed.data.status,
    tax_policy_note:
      parsed.data.tax_policy_note ||
      'Approved selling rate on preliminary inclusive basis; confirm final tax policy on formal quotation.',
    notes: parsed.data.notes,
    approved_by: parsed.data.status === 'approved' ? session.userId : null,
    approved_at: parsed.data.status === 'approved' ? nowIso : null,
    created_by: session.userId,
  });

  if (error) {
    if (/relation .*est_rate_versions.* does not exist/i.test(error.message)) {
      return {
        ok: false,
        message: 'Run supabase/migrations/004_estimates_schema.sql in Supabase SQL Editor first.',
      };
    }
    return { ok: false, message: `Could not create rate: ${error.message}` };
  }

  revalidatePath('/estimates', 'layout');
  return { ok: true, message: `Rate "${parsed.data.code.toUpperCase()}" saved.` };
}

export async function updateRateStatusAction(
  rateId: string,
  nextStatus: RateVersionStatus,
): Promise<EstimateActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/estimates/settings/rates',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from('est_rate_versions')
    .update({
      status: nextStatus,
      approved_by: nextStatus === 'approved' ? session.userId : undefined,
      approved_at: nextStatus === 'approved' ? nowIso : undefined,
      updated_at: nowIso,
    })
    .eq('id', rateId);

  if (error) return { ok: false, message: error.message || 'Could not update rate status.' };

  revalidatePath('/estimates', 'layout');
  return {
    ok: true,
    message:
      nextStatus === 'approved'
        ? 'Rate published as Approved for new calculations.'
        : nextStatus === 'retired'
          ? 'Rate retired (existing saved revisions keep their original rate snapshot).'
          : 'Rate moved to Inactive Example.',
  };
}
