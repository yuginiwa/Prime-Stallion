'use server';

import { revalidatePath } from 'next/cache';
import { addDaysIso, parsePhpToCents } from '@/domain/cashflow';
import { numberToHundredths } from '@/domain/estimates';
import {
  DEFAULT_TEMPLATES,
  canAccessQuotation,
  canConfirmRevision,
  convertContractSchema,
  evaluateQuotation,
  type MilestoneInput,
  type PaymentScheduleMode,
  type QuotationLineInput,
  type QuotationProjectType,
  type QuotationRevisionRow,
  type QuotationRow,
  type QuotationStatus,
  type QuotationTaxMode,
} from '@/domain/quotations';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type QuotationActionResult = {
  ok: boolean;
  message: string;
  quotationId?: string;
  revisionId?: string;
  quotationNo?: string;
  linkedProjectId?: string;
  conflict?: boolean;
};

export type SaveQuotationPayload = {
  existingQuotationId?: string | null;
  existingRevisionId?: string | null;
  expectedVersionLock?: number;
  createNewRevision?: boolean;
  requestReview?: boolean;
  submissionKey: string;
  leadRef?: string;
  sourceEstimateId?: string | null;
  sourceRevisionId?: string | null;
  sourceScenarioId?: string | null;
  importSubmissionKey?: string | null;
  clientName: string;
  clientContact?: string;
  clientEmail?: string;
  projectName: string;
  projectType: QuotationProjectType;
  municipality: string;
  province: string;
  isRestricted?: boolean;
  finishLabel: string;
  scopeHeadline: string;
  drawingRefs?: string;
  measurementNotes?: string;
  exclusionsText?: string;
  itemsToConfirm?: string;
  decisionsList: string[];
  durationText?: string;
  validUntil?: string | null;
  taxMode: QuotationTaxMode;
  taxWording?: string;
  paymentMode: PaymentScheduleMode;
  retentionPct: number;
  discountCents?: number;
  discountApproved?: boolean;
  discountReason?: string;
  adjustmentCents?: number;
  adjustmentReason?: string;
  internalNotes?: string;
  clientBudgetCents?: number | null;
  nextAction?: string;
  nextActionDue?: string | null;
  changeReason?: string;
  lines: QuotationLineInput[];
  milestones: MilestoneInput[];
};

/**
 * Q01, Q11, Q15, Q18: Server-recomputed save with optimistic concurrency (version_lock),
 * idempotent submission_key, and immutable revision creation. Never writes to cash ledger!
 */
export async function saveQuotationAction(
  payload: SaveQuotationPayload,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/quotations/new',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  // Q01: Idempotent estimate import check
  if (!payload.existingQuotationId && payload.importSubmissionKey) {
    const { data: existingImport } = await supabase
      .from('qtn_quotations')
      .select('id, quotation_no')
      .eq('owner_id', session.userId)
      .eq('import_submission_key', payload.importSubmissionKey)
      .maybeSingle();

    if (existingImport) {
      return {
        ok: true,
        quotationId: existingImport.id,
        quotationNo: existingImport.quotation_no,
        message: `Quotation ${existingImport.quotation_no} already imported (duplicate retry prevented).`,
      };
    }
  }

  // Q18: Idempotent revision submission retry check
  const submissionKey = payload.submissionKey.trim().slice(0, 120);
  if (submissionKey && !payload.existingRevisionId) {
    const { data: existingRev } = await supabase
      .from('qtn_revisions')
      .select('id, quotation_id, qtn_quotations(quotation_no)')
      .eq('created_by', session.userId)
      .eq('submission_key', submissionKey)
      .maybeSingle();

    if (existingRev) {
      const qNo = (existingRev.qtn_quotations as unknown as { quotation_no?: string } | null)
        ?.quotation_no;
      return {
        ok: true,
        quotationId: existingRev.quotation_id,
        revisionId: existingRev.id,
        quotationNo: qNo,
        message: 'Saved revision already recorded (retry safely ignored).',
      };
    }
  }

  // Server-side recalculation so preview, DB, and PDF agree to the exact centavo
  const discountApproved =
    session.profile.role === 'admin' ? Boolean(payload.discountApproved) : false;

  const evaluated = evaluateQuotation({
    lines: payload.lines,
    taxMode: payload.taxMode,
    discountCents: payload.discountCents ?? 0,
    discountApproved,
    adjustmentCents: payload.adjustmentCents ?? 0,
    paymentMode: payload.paymentMode,
    retentionPct: payload.retentionPct,
    milestones: payload.milestones,
    measurementNotes: payload.measurementNotes,
  });

  if (payload.requestReview && !evaluated.canApproveAndIssue) {
    return {
      ok: false,
      message:
        evaluated.blockingErrors[0] ??
        'Resolve blocking scope, tax, or payment reconciliation items before submitting for review.',
    };
  }

  const nextStatus = payload.requestReview ? 'in_review' : 'draft';
  const nowIso = new Date().toISOString();

  // Case A: Updating an existing working draft revision in place (with Q15 version_lock guard!)
  if (
    payload.existingQuotationId &&
    payload.existingRevisionId &&
    !payload.createNewRevision
  ) {
    const { data: revCheck } = await supabase
      .from('qtn_revisions')
      .select('id, quotation_id, status, version_lock')
      .eq('id', payload.existingRevisionId)
      .eq('quotation_id', payload.existingQuotationId)
      .maybeSingle();

    if (!revCheck) return { ok: false, message: 'Working revision not found.' };

    // Q11: Approved or Issued revisions are immutable — must create a new revision instead!
    if (!['draft', 'changes_requested'].includes(revCheck.status)) {
      return {
        ok: false,
        message:
          'This revision is locked after approval/issue. Create a new revision (R02+) to modify scope, options, or terms.',
      };
    }

    // Q15: Optimistic concurrency check prevents stale overwrite
    if (
      payload.expectedVersionLock !== undefined &&
      revCheck.version_lock !== payload.expectedVersionLock
    ) {
      return {
        ok: false,
        conflict: true,
        message:
          'Another team member saved a newer version of this draft while you were editing. Reload to reconcile without overwriting their changes.',
      };
    }

    const { data: updatedRev, error: updErr } = await supabase
      .from('qtn_revisions')
      .update({
        version_lock: revCheck.version_lock + 1,
        status: nextStatus,
        finish_label: payload.finishLabel.trim(),
        scope_headline: payload.scopeHeadline.trim(),
        drawing_refs: (payload.drawingRefs ?? '').trim(),
        measurement_notes: (payload.measurementNotes ?? '').trim(),
        exclusions_text: (payload.exclusionsText ?? '').trim(),
        items_to_confirm: (payload.itemsToConfirm ?? '').trim(),
        decisions_list: payload.decisionsList.filter((d) => d.trim().length > 0),
        duration_text: (payload.durationText ?? '').trim(),
        valid_until: payload.validUntil || null,
        tax_mode: payload.taxMode,
        tax_wording: (payload.taxWording ?? '').trim(),
        payment_mode: payload.paymentMode,
        retention_pct: payload.retentionPct,
        discount_cents: evaluated.discountCents,
        discount_approved: discountApproved,
        discount_reason: (payload.discountReason ?? '').trim(),
        adjustment_cents: evaluated.adjustmentCents,
        adjustment_reason: (payload.adjustmentReason ?? '').trim(),
        base_subtotal_cents: evaluated.baseSubtotalCents,
        selected_options_cents: evaluated.selectedOptionsCents,
        provisional_included_cents: evaluated.provisionalIncludedCents,
        tax_cents: evaluated.taxCents,
        selected_total_cents: evaluated.selectedTotalCents,
        internal_notes: (payload.internalNotes ?? '').trim(),
        client_budget_cents: payload.clientBudgetCents ?? null,
        content_hash: evaluated.contentHash,
        updated_at: nowIso,
      })
      .eq('id', revCheck.id)
      .eq('version_lock', revCheck.version_lock)
      .select('id')
      .maybeSingle();

    if (updErr || !updatedRev) {
      return {
        ok: false,
        conflict: true,
        message: 'Save conflict detected — reload the page to review the latest draft.',
      };
    }

    await supabase
      .from('qtn_quotations')
      .update({
        client_name: payload.clientName.trim(),
        client_contact: (payload.clientContact ?? '').trim(),
        client_email: (payload.clientEmail ?? '').trim(),
        project_name: payload.projectName.trim() || 'Untitled Proposal',
        project_type: payload.projectType,
        municipality: payload.municipality.trim(),
        province: payload.province.trim(),
        is_restricted: Boolean(payload.isRestricted),
        latest_status: nextStatus,
        next_action: (payload.nextAction ?? '').trim(),
        next_action_due: payload.nextActionDue || null,
        updated_at: nowIso,
      })
      .eq('id', payload.existingQuotationId);

    // Replace lines & milestones cleanly for the working draft
    await Promise.all([
      supabase.from('qtn_lines').delete().eq('revision_id', revCheck.id),
      supabase.from('qtn_milestones').delete().eq('revision_id', revCheck.id),
    ]);

    if (evaluated.lines.length > 0) {
      await supabase.from('qtn_lines').insert(
        evaluated.lines.map((l, idx) => ({
          revision_id: revCheck.id,
          line_code: l.lineCode.trim() || `LN-${String(idx + 1).padStart(2, '0')}`,
          parent_line_code: (l.parentLineCode ?? '').trim(),
          replaces_line_code: (l.replacesLineCode ?? '').trim(),
          scope_group: l.scopeGroup.trim() || 'Scope',
          description: l.description.trim() || 'Work item',
          participation: l.participation,
          is_selected: l.isSelected,
          option_group: l.optionGroup || null,
          price_basis: l.priceBasis,
          quantity: l.quantityHundredths / 100,
          unit: l.unit,
          deduction_qty: (l.deductionHundredths ?? 0) / 100,
          rate_cents: l.rateCents,
          line_total_cents: l.lineTotalCents,
          visibility: l.visibility ?? 'unit_price',
          measurement_ref: (l.measurementRef ?? '').trim(),
          supplied_by: (l.suppliedBy ?? '').trim(),
          override_note: (l.overrideNote ?? '').trim(),
          internal_note: (l.internalNote ?? '').trim(),
          sort_order: idx,
        })),
      );
    }

    if (evaluated.milestoneResult.milestones.length > 0) {
      await supabase.from('qtn_milestones').insert(
        evaluated.milestoneResult.milestones.map((m, idx) => ({
          revision_id: revCheck.id,
          name: m.name.trim() || `Milestone ${idx + 1}`,
          trigger_event: m.triggerEvent.trim(),
          evidence: m.evidence.trim(),
          share_pct:
            payload.paymentMode === 'percentage' && m.shareBasisPoints != null
              ? m.shareBasisPoints / 100
              : null,
          fixed_amount_cents:
            payload.paymentMode === 'fixed' ? m.fixedAmountCents ?? 0 : null,
          allocated_gross_cents: m.allocatedGrossCents,
          retention_withheld_cents: m.retentionWithheldCents,
          net_due_cents: m.netDueCents,
          payment_window: m.paymentWindow || 'Within 5 banking days of verified milestone',
          sort_order: idx,
        })),
      );
    }

    await supabase.from('qtn_events').insert({
      quotation_id: payload.existingQuotationId,
      revision_id: revCheck.id,
      action: payload.requestReview ? 'submit_review' : 'save_draft',
      actor_id: session.userId,
      metadata: {
        selected_total_cents: evaluated.selectedTotalCents,
        content_hash: evaluated.contentHash,
      },
    });

    revalidatePath('/quotations', 'layout');
    revalidatePath('/portal');
    return {
      ok: true,
      quotationId: payload.existingQuotationId,
      revisionId: revCheck.id,
      message: payload.requestReview
        ? 'Draft submitted for review and frozen.'
        : 'Draft saved.',
    };
  }

  // Case B: New Quotation OR New Revision (R02+) on an existing Quotation
  let quotationId = payload.existingQuotationId ?? null;
  let quotationNo = '';
  let nextRevNo = 1;
  const parentRevisionId: string | null = payload.existingRevisionId ?? null;

  if (quotationId) {
    const { data: q } = await supabase
      .from('qtn_quotations')
      .select('id, quotation_no, owner_id, preparer_id, is_restricted, current_draft_rev_no')
      .eq('id', quotationId)
      .maybeSingle();

    if (!q || !canAccessQuotation(session.profile.role, session.userId, q)) {
      return { ok: false, message: 'Quotation not found or access denied.' };
    }
    quotationNo = q.quotation_no;
    nextRevNo = q.current_draft_rev_no + 1;

    await supabase
      .from('qtn_quotations')
      .update({
        client_name: payload.clientName.trim(),
        client_contact: (payload.clientContact ?? '').trim(),
        client_email: (payload.clientEmail ?? '').trim(),
        project_name: payload.projectName.trim() || 'Untitled Proposal',
        project_type: payload.projectType,
        municipality: payload.municipality.trim(),
        province: payload.province.trim(),
        is_restricted: Boolean(payload.isRestricted),
        current_draft_rev_no: nextRevNo,
        latest_status: nextStatus,
        next_action: (payload.nextAction ?? '').trim(),
        next_action_due: payload.nextActionDue || null,
        updated_at: nowIso,
      })
      .eq('id', quotationId);
  } else {
    const { data: inserted, error: insErr } = await supabase
      .from('qtn_quotations')
      .insert({
        owner_id: session.userId,
        preparer_id: session.userId,
        lead_ref: (payload.leadRef ?? '').trim(),
        source_estimate_id: payload.sourceEstimateId || null,
        source_revision_id: payload.sourceRevisionId || null,
        source_scenario_id: payload.sourceScenarioId || null,
        import_submission_key: payload.importSubmissionKey || null,
        client_name: payload.clientName.trim(),
        client_contact: (payload.clientContact ?? '').trim(),
        client_email: (payload.clientEmail ?? '').trim(),
        project_name: payload.projectName.trim() || 'Untitled Construction Proposal',
        project_type: payload.projectType,
        municipality: payload.municipality.trim(),
        province: payload.province.trim(),
        is_restricted: Boolean(payload.isRestricted),
        current_draft_rev_no: 1,
        latest_status: nextStatus,
        next_action:
          (payload.nextAction ?? '').trim() ||
          (payload.requestReview ? 'Await review & approval' : 'Complete scope & payment schedule'),
        next_action_due: payload.nextActionDue || null,
      })
      .select('id, quotation_no')
      .single();

    if (insErr || !inserted) {
      if (insErr && /relation .*qtn_quotations.* does not exist/i.test(insErr.message)) {
        return {
          ok: false,
          message:
            'Run supabase/migrations/005_quotations_schema.sql in Supabase SQL Editor first to save quotations.',
        };
      }
      return {
        ok: false,
        message: `Could not create quotation: ${insErr?.message ?? 'Unknown error'}`,
      };
    }
    quotationId = inserted.id;
    quotationNo = inserted.quotation_no;
  }

  const { data: newRev, error: revErr } = await supabase
    .from('qtn_revisions')
    .insert({
      quotation_id: quotationId,
      revision_no: nextRevNo,
      parent_revision_id: parentRevisionId,
      status: nextStatus,
      submission_key: submissionKey || null,
      finish_label: payload.finishLabel.trim(),
      scope_headline: payload.scopeHeadline.trim(),
      drawing_refs: (payload.drawingRefs ?? '').trim(),
      measurement_notes: (payload.measurementNotes ?? '').trim(),
      exclusions_text: (payload.exclusionsText ?? '').trim(),
      items_to_confirm: (payload.itemsToConfirm ?? '').trim(),
      decisions_list: payload.decisionsList.filter((d) => d.trim().length > 0),
      duration_text: (payload.durationText ?? '').trim(),
      valid_until: payload.validUntil || addDaysIso(getManilaTodayIso(), 15),
      tax_mode: payload.taxMode,
      tax_wording: (payload.taxWording ?? '').trim(),
      payment_mode: payload.paymentMode,
      retention_pct: payload.retentionPct,
      discount_cents: evaluated.discountCents,
      discount_approved: discountApproved,
      discount_reason: (payload.discountReason ?? '').trim(),
      adjustment_cents: evaluated.adjustmentCents,
      adjustment_reason: (payload.adjustmentReason ?? '').trim(),
      base_subtotal_cents: evaluated.baseSubtotalCents,
      selected_options_cents: evaluated.selectedOptionsCents,
      provisional_included_cents: evaluated.provisionalIncludedCents,
      tax_cents: evaluated.taxCents,
      selected_total_cents: evaluated.selectedTotalCents,
      internal_notes: (payload.internalNotes ?? '').trim(),
      client_budget_cents: payload.clientBudgetCents ?? null,
      content_hash: evaluated.contentHash,
      change_reason:
        (payload.changeReason ?? '').trim() ||
        (nextRevNo === 1 ? 'Initial quotation draft' : `Revision R${String(nextRevNo).padStart(2, '0')}`),
      created_by: session.userId,
    })
    .select('id')
    .single();

  if (revErr || !newRev) {
    return {
      ok: false,
      message: `Could not create revision: ${revErr?.message ?? 'Unknown error'}`,
    };
  }

  if (evaluated.lines.length > 0) {
    await supabase.from('qtn_lines').insert(
      evaluated.lines.map((l, idx) => ({
        revision_id: newRev.id,
        line_code: l.lineCode.trim() || `LN-${String(idx + 1).padStart(2, '0')}`,
        parent_line_code: (l.parentLineCode ?? '').trim(),
        replaces_line_code: (l.replacesLineCode ?? '').trim(),
        scope_group: l.scopeGroup.trim() || 'Scope',
        description: l.description.trim() || 'Work item',
        participation: l.participation,
        is_selected: l.isSelected,
        option_group: l.optionGroup || null,
        price_basis: l.priceBasis,
        quantity: l.quantityHundredths / 100,
        unit: l.unit,
        deduction_qty: (l.deductionHundredths ?? 0) / 100,
        rate_cents: l.rateCents,
        line_total_cents: l.lineTotalCents,
        visibility: l.visibility ?? 'unit_price',
        measurement_ref: (l.measurementRef ?? '').trim(),
        supplied_by: (l.suppliedBy ?? '').trim(),
        override_note: (l.overrideNote ?? '').trim(),
        internal_note: (l.internalNote ?? '').trim(),
        sort_order: idx,
      })),
    );
  }

  if (evaluated.milestoneResult.milestones.length > 0) {
    await supabase.from('qtn_milestones').insert(
      evaluated.milestoneResult.milestones.map((m, idx) => ({
        revision_id: newRev.id,
        name: m.name.trim() || `Milestone ${idx + 1}`,
        trigger_event: m.triggerEvent.trim(),
        evidence: m.evidence.trim(),
        share_pct:
          payload.paymentMode === 'percentage' && m.shareBasisPoints != null
            ? m.shareBasisPoints / 100
            : null,
        fixed_amount_cents:
          payload.paymentMode === 'fixed' ? m.fixedAmountCents ?? 0 : null,
        allocated_gross_cents: m.allocatedGrossCents,
        retention_withheld_cents: m.retentionWithheldCents,
        net_due_cents: m.netDueCents,
        payment_window: m.paymentWindow || 'Within 5 banking days of verified milestone',
        sort_order: idx,
      })),
    );
  }

  await supabase.from('qtn_events').insert({
    quotation_id: quotationId,
    revision_id: newRev.id,
    action: payload.sourceEstimateId
      ? 'import_estimate'
      : nextRevNo === 1
        ? 'create'
        : 'new_revision',
    actor_id: session.userId,
    reason: payload.changeReason || '',
    metadata: {
      revision_no: nextRevNo,
      selected_total_cents: evaluated.selectedTotalCents,
      content_hash: evaluated.contentHash,
    },
  });

  revalidatePath('/quotations', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    quotationId: quotationId ?? undefined,
    revisionId: newRev.id,
    quotationNo,
    message: `Saved ${quotationNo} R${String(nextRevNo).padStart(2, '0')}.`,
  };
}

/** Q01: Imports an approved Estimator scenario into a single idempotent Quotation draft. */
export async function importEstimateToQuotationAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/quotations/new',
  });

  const estimateId = String(formData.get('estimate_id') ?? '');
  const importKey = String(formData.get('import_submission_key') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(estimateId)) {
    return { ok: false, message: 'Select a valid estimate to import.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: est } = await supabase
    .from('est_estimates')
    .select('*')
    .eq('id', estimateId)
    .maybeSingle();

  if (!est) return { ok: false, message: 'Estimate not found or access denied.' };

  const { data: rev } = await supabase
    .from('est_revisions')
    .select('*')
    .eq('estimate_id', est.id)
    .eq('revision_no', est.current_revision_no)
    .maybeSingle();

  if (!rev) return { ok: false, message: 'Estimate revision not found.' };

  const { data: scens } = await supabase
    .from('est_scenarios')
    .select('*')
    .eq('revision_id', rev.id)
    .order('sort_order', { ascending: true });

  const scen = (scens ?? []).find((s) => s.id === rev.selected_scenario_id) ?? scens?.[0];
  if (!scen) return { ok: false, message: 'Estimate scenario not found.' };

  const { data: estLines } = await supabase
    .from('est_scenario_lines')
    .select('*')
    .eq('scenario_id', scen.id)
    .order('sort_order', { ascending: true });

  const mappedLines: QuotationLineInput[] = ((estLines ?? []) as Array<Record<string, unknown>>).map(
    (l, idx) => {
      const cov = String(l.coverage_state ?? 'priced_extra');
      const unitRaw = String(l.unit ?? 'sqm');
      const mappedUnit =
        unitRaw === 'lm'
          ? 'lm'
          : unitRaw === 'lot'
            ? 'lot'
            : unitRaw === 'unit'
              ? 'set'
              : 'sqm';
      return {
        id: `imp-${idx}`,
        lineCode: `${l.line_kind === 'area' ? 'HS' : 'EX'}-${String(idx + 1).padStart(2, '0')}`,
        scopeGroup: l.line_kind === 'area' ? 'House construction' : 'Additional works & allowances',
        description: String(l.description ?? 'Imported scope item'),
        participation:
          cov === 'excluded'
            ? 'excluded'
            : cov === 'included'
              ? 'included_in_parent'
              : 'base',
        isSelected: true,
        priceBasis:
          cov === 'needs_pricing'
            ? 'awaiting_price'
            : cov === 'provisional_allowance'
              ? 'provisional'
              : 'measured',
        quantityHundredths: numberToHundredths(Number(l.quantity ?? 1)),
        unit: mappedUnit,
        deductionHundredths: numberToHundredths(Number(l.deduction_qty ?? 0)),
        rateCents:
          l.rate_snapshot_cents !== null && l.rate_snapshot_cents !== undefined
            ? Number(l.rate_snapshot_cents)
            : null,
        measurementRef: `Imported from ${est.estimate_no} R${String(rev.revision_no).padStart(2, '0')}`,
      };
    },
  );

  const tpl = DEFAULT_TEMPLATES[0];
  return saveQuotationAction({
    submissionKey: importKey || `import-${est.id}-${rev.id}-${session.userId}`,
    importSubmissionKey: importKey || `import-${est.id}-${rev.id}`,
    sourceEstimateId: est.id,
    sourceRevisionId: rev.id,
    sourceScenarioId: scen.id,
    leadRef: est.lead_ref || '',
    clientName: est.client_name || 'Valued Client',
    clientContact: est.client_contact || '',
    clientEmail: est.client_email || '',
    projectName: est.project_name,
    projectType:
      est.project_type === 'external_works' || est.project_type === 'fence_gates'
        ? 'external_works'
        : est.project_type === 'apartment'
          ? 'apartment'
          : est.project_type === 'renovation'
            ? 'renovation'
            : est.project_type === 'commercial_fitout'
              ? 'commercial_fitout'
              : 'residential_new',
    municipality: est.municipality || '',
    province: est.province || '',
    isRestricted: Boolean(est.is_restricted),
    finishLabel: scen.label,
    scopeHeadline: 'House construction',
    measurementNotes: String(rev.assumptions ?? ''),
    exclusionsText: tpl.default_exclusions,
    itemsToConfirm: tpl.default_items_to_confirm,
    decisionsList: tpl.default_decisions,
    durationText: tpl.default_duration_text,
    validUntil: addDaysIso(getManilaTodayIso(), tpl.default_validity_days),
    taxMode: 'included',
    taxWording: tpl.default_tax_wording,
    paymentMode: 'percentage',
    retentionPct: 0,
    internalNotes: String(rev.internal_notes ?? ''),
    clientBudgetCents: rev.client_budget_cents != null ? Number(rev.client_budget_cents) : null,
    lines: mappedLines,
    milestones: tpl.default_milestones.map((m, i) => ({
      id: `ms-${i}`,
      name: m.name,
      triggerEvent: m.trigger_event,
      evidence: m.evidence,
      shareBasisPoints: Math.round(m.share_pct * 100),
    })),
  });
}

export async function reviewQuotationDecisionAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/quotations',
  });

  const quotationId = String(formData.get('quotation_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  const reviewNotes = String(formData.get('review_notes') ?? '').trim().slice(0, 2000);
  const validUntil = String(formData.get('valid_until') ?? '').trim() || null;
  const expectedHash = String(formData.get('expected_content_hash') ?? '').trim();

  if (!['approve', 'request_changes'].includes(decision)) {
    return { ok: false, message: 'Invalid review decision.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: rev } = await supabase
    .from('qtn_revisions')
    .select('*')
    .eq('id', revisionId)
    .eq('quotation_id', quotationId)
    .maybeSingle<QuotationRevisionRow>();

  if (!rev) return { ok: false, message: 'Revision not found.' };

  // Q11: Reject stale approval if content changed since reviewer opened preview!
  if (decision === 'approve' && expectedHash && rev.content_hash !== expectedHash) {
    return {
      ok: false,
      message: 'Revision content changed after this preview loaded. Reload to verify the exact updated version before approving.',
    };
  }

  const nowIso = new Date().toISOString();
  const nextStatus = decision === 'approve' ? 'approved' : 'changes_requested';

  const { error } = await supabase
    .from('qtn_revisions')
    .update({
      status: nextStatus,
      reviewer_id: session.userId,
      review_notes: reviewNotes,
      reviewed_at: nowIso,
      approved_by: decision === 'approve' ? session.userId : null,
      approved_at: decision === 'approve' ? nowIso : null,
      valid_until: decision === 'approve' ? validUntil ?? rev.valid_until : rev.valid_until,
      pdf_checksum: decision === 'approve' ? rev.content_hash : '',
      updated_at: nowIso,
    })
    .eq('id', revisionId);

  if (error) return { ok: false, message: error.message || 'Could not record review decision.' };

  await supabase
    .from('qtn_quotations')
    .update({
      latest_status: nextStatus,
      next_action:
        decision === 'approve'
          ? 'Ready to send approved PDF to client'
          : 'Revise proposal per reviewer notes',
      updated_at: nowIso,
    })
    .eq('id', quotationId);

  await supabase.from('qtn_events').insert({
    quotation_id: quotationId,
    revision_id: revisionId,
    action: decision === 'approve' ? 'approve' : 'request_changes',
    actor_id: session.userId,
    reason: reviewNotes,
    metadata: { content_hash: rev.content_hash },
  });

  revalidatePath('/quotations', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    message:
      decision === 'approve'
        ? 'Quotation revision approved and locked to its exact content hash.'
        : 'Returned quotation revision for requested changes.',
  };
}

/** Q12: Records confirmed delivery (or failed attempt without false delivery!). */
export async function recordQuotationDeliveryAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/quotations',
  });

  const quotationId = String(formData.get('quotation_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const channel = String(formData.get('channel') ?? 'messenger');
  const recipient = String(formData.get('recipient') ?? '').trim();
  const outcome = String(formData.get('outcome') ?? 'delivered'); // 'delivered' | 'failed'
  const nextDue = String(formData.get('next_action_due') ?? '').trim() || null;

  if (recipient.length < 2) {
    return { ok: false, message: 'Enter the recipient name.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: rev } = await supabase
    .from('qtn_revisions')
    .select('id, revision_no, status, valid_until')
    .eq('id', revisionId)
    .eq('quotation_id', quotationId)
    .maybeSingle();

  if (!rev || !['approved', 'issued'].includes(rev.status)) {
    return {
      ok: false,
      message: 'Only an Approved quotation revision can be issued to a client.',
    };
  }

  const todayIso = getManilaTodayIso();
  if (rev.valid_until && rev.valid_until < todayIso) {
    return {
      ok: false,
      message: `Cannot issue — this revision expired on ${rev.valid_until}. Create a fresh revision first.`,
    };
  }

  // Q12: Failed send logs attempt WITHOUT marking issued or superseding earlier copy!
  if (outcome === 'failed') {
    await supabase.from('qtn_events').insert({
      quotation_id: quotationId,
      revision_id: revisionId,
      action: 'delivery_failed',
      actor_id: session.userId,
      channel,
      recipient,
      reason: 'Delivery attempt failed — quotation not marked as issued',
    });
    revalidatePath(`/quotations/${quotationId}`);
    return {
      ok: true,
      message: 'Failed send attempt logged. Quotation remains unissued until confirmed sent.',
    };
  }

  // Mark prior issued revision superseded ONLY upon successful replacement delivery
  await supabase
    .from('qtn_revisions')
    .update({ status: 'superseded' })
    .eq('quotation_id', quotationId)
    .eq('status', 'issued')
    .neq('id', revisionId);

  await supabase
    .from('qtn_revisions')
    .update({ status: 'issued', updated_at: new Date().toISOString() })
    .eq('id', revisionId);

  await supabase
    .from('qtn_quotations')
    .update({
      current_issued_rev_no: rev.revision_no,
      latest_status: 'issued',
      next_action: `Follow up with ${recipient} on R${String(rev.revision_no).padStart(2, '0')}`,
      next_action_due: nextDue,
      updated_at: new Date().toISOString(),
    })
    .eq('id', quotationId);

  await supabase.from('qtn_events').insert({
    quotation_id: quotationId,
    revision_id: revisionId,
    action: 'delivery_recorded',
    actor_id: session.userId,
    channel,
    recipient,
    reason: `Confirmed client delivery of R${String(rev.revision_no).padStart(2, '0')}`,
  });

  revalidatePath('/quotations', 'layout');
  return {
    ok: true,
    message: `Delivery of R${String(rev.revision_no).padStart(2, '0')} to ${recipient} recorded.`,
  };
}

/** Q13 & Q17: Confirms client acceptance on an active issued revision only (creates ZERO projects/cash!). */
export async function recordClientConfirmationAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/quotations',
  });

  const quotationId = String(formData.get('quotation_id') ?? '');
  const revisionId = String(formData.get('revision_id') ?? '');
  const evidence = String(formData.get('evidence') ?? '').trim().slice(0, 500);

  if (evidence.length < 3) {
    return { ok: false, message: 'Record confirmation evidence (e.g. signed email/Messenger confirmation date).' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: rev } = await supabase
    .from('qtn_revisions')
    .select('id, status, valid_until, revision_no')
    .eq('id', revisionId)
    .eq('quotation_id', quotationId)
    .maybeSingle();

  if (!rev) return { ok: false, message: 'Revision not found.' };

  const guard = canConfirmRevision(rev as Pick<QuotationRevisionRow, 'status' | 'valid_until'>, getManilaTodayIso());
  if (!guard.allowed) {
    return { ok: false, message: guard.reason ?? 'This revision cannot be confirmed.' };
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from('qtn_revisions')
    .update({
      status: 'client_confirmed',
      client_decision: 'confirmed',
      client_decision_at: nowIso,
      client_decision_evidence: evidence,
      updated_at: nowIso,
    })
    .eq('id', revisionId);

  await supabase
    .from('qtn_quotations')
    .update({
      latest_status: 'client_confirmed',
      next_action: 'Prepare construction contract for signature',
      updated_at: nowIso,
    })
    .eq('id', quotationId);

  await supabase.from('qtn_events').insert({
    quotation_id: quotationId,
    revision_id: revisionId,
    action: 'client_confirmed',
    actor_id: session.userId,
    reason: evidence,
  });

  revalidatePath('/quotations', 'layout');
  return {
    ok: true,
    message:
      'Client confirmation recorded. No Cash Flow project or ledger entry is created until the signed contract is verified.',
  };
}

/**
 * Q17: Authorized signed-contract handoff to /cashflow/projects.
 * Uses unique contract_ref so retries create at most ONE project, and NEVER posts cash or changes wallets!
 */
export async function convertSignedQuotationToProjectAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/quotations',
  });

  const parsed = convertContractSchema.safeParse({
    quotation_id: String(formData.get('quotation_id') ?? ''),
    contract_ref: String(formData.get('contract_ref') ?? ''),
    project_code: String(formData.get('project_code') ?? ''),
    approved_internal_budget_php: String(formData.get('approved_internal_budget_php') ?? '0'),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check signed contract fields.' };
  }

  const budgetCents = parsePhpToCents(parsed.data.approved_internal_budget_php, true, false);
  if (budgetCents === null) {
    return { ok: false, message: 'Enter a valid non-negative internal cost budget.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: q } = await supabase
    .from('qtn_quotations')
    .select('*')
    .eq('id', parsed.data.quotation_id)
    .maybeSingle<QuotationRow>();

  if (!q) return { ok: false, message: 'Quotation not found.' };

  // Q17 idempotency: already converted -> return existing linked project without duplicating!
  if (q.linked_project_id) {
    return {
      ok: true,
      linkedProjectId: q.linked_project_id,
      message: `Contract ${q.contract_ref ?? parsed.data.contract_ref} is already linked to a Cash Flow project (no duplicate created, zero cash posted).`,
    };
  }

  if (!['client_confirmed', 'issued', 'contract_signed'].includes(q.latest_status)) {
    return {
      ok: false,
      message: 'Confirm client acceptance on an issued revision before creating a signed project.',
    };
  }

  const targetRevNo = q.current_issued_rev_no ?? q.current_draft_rev_no;
  const { data: rev } = await supabase
    .from('qtn_revisions')
    .select('id, selected_total_cents, retention_pct')
    .eq('quotation_id', q.id)
    .eq('revision_no', targetRevNo)
    .maybeSingle();

  if (!rev) return { ok: false, message: 'Approved revision not found.' };

  const cfProjectType =
    q.project_type === 'renovation'
      ? 'renovate'
      : q.project_type === 'commercial_fitout'
        ? 'commercial'
        : q.project_type === 'external_works'
          ? 'landscape'
          : 'build';

  const { data: proj, error: projErr } = await supabase
    .from('cf_projects')
    .insert({
      code: parsed.data.project_code.toUpperCase(),
      name: q.project_name,
      client_name: q.client_name,
      location: [q.municipality, q.province].filter(Boolean).join(', '),
      project_type: cfProjectType,
      status: 'active',
      contract_amount_cents: Number(rev.selected_total_cents ?? 0),
      budget_cents: budgetCents,
      retention_pct: Number(rev.retention_pct ?? 0),
      start_date: getManilaTodayIso(),
      created_by: session.userId,
    })
    .select('id, code, name')
    .single();

  if (projErr || !proj) {
    return {
      ok: false,
      message: `Could not create Cash Flow project: ${projErr?.message ?? 'Unknown error'}`,
    };
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from('qtn_revisions')
    .update({ status: 'contract_signed', updated_at: nowIso })
    .eq('id', rev.id);

  await supabase
    .from('qtn_quotations')
    .update({
      latest_status: 'contract_signed',
      contract_ref: parsed.data.contract_ref.toUpperCase(),
      linked_project_id: proj.id,
      next_action: `Project ${proj.code} active in Cash Flow`,
      updated_at: nowIso,
    })
    .eq('id', q.id);

  await supabase.from('qtn_events').insert({
    quotation_id: q.id,
    revision_id: rev.id,
    action: 'project_handoff',
    actor_id: session.userId,
    reason: `Contract ${parsed.data.contract_ref.toUpperCase()} linked to Cash Flow project ${proj.code} (zero cash/wallet movement)`,
    metadata: { contract_ref: parsed.data.contract_ref.toUpperCase(), project_id: proj.id },
  });

  revalidatePath('/quotations', 'layout');
  revalidatePath('/cashflow', 'layout');
  revalidatePath('/portal');
  return {
    ok: true,
    linkedProjectId: proj.id,
    message: `Signed contract ${parsed.data.contract_ref.toUpperCase()} converted to Cash Flow project ${proj.code}. Wallet balances remain untouched.`,
  };
}

export async function updateQuotationDispositionAction(
  quotationId: string,
  status: Extract<QuotationStatus, 'declined' | 'withdrawn' | 'on_hold'>,
  reason: string,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: `/quotations/${quotationId}`,
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase
    .from('qtn_quotations')
    .update({
      latest_status: status,
      next_action: reason.trim().slice(0, 200) || status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', quotationId);

  await supabase.from('qtn_events').insert({
    quotation_id: quotationId,
    action: status,
    actor_id: session.userId,
    reason: reason.trim().slice(0, 300),
  });

  revalidatePath('/quotations', 'layout');
  return { ok: true, message: `Quotation marked ${status}.` };
}

export async function createQuotationTemplateAction(
  _prev: QuotationActionResult,
  formData: FormData,
): Promise<QuotationActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/quotations/settings',
  });

  const code = String(formData.get('code') ?? '').trim().toUpperCase();
  const name = String(formData.get('name') ?? '').trim();
  const projectType = String(formData.get('project_type') ?? 'residential_new');
  const taxMode = String(formData.get('default_tax_mode') ?? 'included');
  const validityDays = Math.max(1, Math.min(180, Number(formData.get('default_validity_days') ?? 15)));
  const exclusions = String(formData.get('default_exclusions') ?? '').trim();
  const itemsToConfirm = String(formData.get('default_items_to_confirm') ?? '').trim();

  if (code.length < 2 || name.length < 2) {
    return { ok: false, message: 'Enter both template code and name.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase.from('qtn_templates').insert({
    code,
    name,
    project_type: projectType,
    default_tax_mode: taxMode,
    default_validity_days: validityDays,
    default_exclusions: exclusions,
    default_items_to_confirm: itemsToConfirm,
    default_milestones: DEFAULT_TEMPLATES[0].default_milestones,
    default_decisions: DEFAULT_TEMPLATES[0].default_decisions,
    created_by: session.userId,
  });

  if (error) {
    if (/relation .*qtn_templates.* does not exist/i.test(error.message)) {
      return {
        ok: false,
        message: 'Run supabase/migrations/005_quotations_schema.sql in Supabase SQL Editor first.',
      };
    }
    return { ok: false, message: `Could not create template: ${error.message}` };
  }

  revalidatePath('/quotations', 'layout');
  return { ok: true, message: `Template "${name}" saved (templates never authorize prices).` };
}
