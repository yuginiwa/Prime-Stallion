'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useMemo, useState, useTransition } from 'react';
import { addDaysIso, formatPhp, parsePhpToCents, type UserRole } from '@/domain/cashflow';
import { parseDecimalToHundredths } from '@/domain/estimates';
import {
  PARTICIPATION_LABELS,
  PRICE_BASIS_LABELS,
  QUOTATION_PROJECT_TYPES,
  TAX_MODE_LABELS,
  buildSilangResidenceDemoFixture,
  evaluateQuotation,
  type LineParticipation,
  type LinePriceBasis,
  type MilestoneInput,
  type PaymentScheduleMode,
  type QuotationLineInput,
  type QuotationProjectType,
  type QuotationTaxMode,
  type QuotationTemplateRow,
  type QuotationUnit,
} from '@/domain/quotations';
import type { ImportableEstimateOption } from '@/lib/quotations/dal';
import {
  importEstimateToQuotationAction,
  saveQuotationAction,
  type QuotationActionResult,
} from '../actions';
import styles from '@/app/estimates/estimates.module.css';

type DraftLine = {
  id: string;
  lineCode: string;
  parentLineCode: string;
  replacesLineCode: string;
  scopeGroup: string;
  description: string;
  participation: LineParticipation;
  isSelected: boolean;
  priceBasis: LinePriceBasis;
  qtyText: string;
  unit: QuotationUnit;
  deductionText: string;
  ratePhp: string;
  measurementRef: string;
  suppliedBy: string;
  internalNote: string;
};

type DraftMilestone = {
  id: string;
  name: string;
  triggerEvent: string;
  evidence: string;
  sharePctText: string;
  fixedPhpText: string;
};

function makeBlankLine(idx: number): DraftLine {
  return {
    id: crypto.randomUUID(),
    lineCode: `LN-${String(idx + 1).padStart(2, '0')}`,
    parentLineCode: '',
    replacesLineCode: '',
    scopeGroup: 'House construction',
    description: '',
    participation: 'base',
    isSelected: true,
    priceBasis: 'measured',
    qtyText: '1',
    unit: 'sqm',
    deductionText: '0',
    ratePhp: '',
    measurementRef: '',
    suppliedBy: '',
    internalNote: '',
  };
}

function lineInputToDraft(l: QuotationLineInput): DraftLine {
  return {
    id: l.id || crypto.randomUUID(),
    lineCode: l.lineCode,
    parentLineCode: l.parentLineCode ?? '',
    replacesLineCode: l.replacesLineCode ?? '',
    scopeGroup: l.scopeGroup,
    description: l.description,
    participation: l.participation,
    isSelected: l.isSelected,
    priceBasis: l.priceBasis,
    qtyText: (l.quantityHundredths / 100).toString(),
    unit: l.unit,
    deductionText: ((l.deductionHundredths ?? 0) / 100).toString(),
    ratePhp: l.rateCents !== null ? (l.rateCents / 100).toString() : '',
    measurementRef: l.measurementRef ?? '',
    suppliedBy: l.suppliedBy ?? '',
    internalNote: l.internalNote ?? '',
  };
}

function msInputToDraft(m: MilestoneInput): DraftMilestone {
  return {
    id: m.id || crypto.randomUUID(),
    name: m.name,
    triggerEvent: m.triggerEvent,
    evidence: m.evidence,
    sharePctText: m.shareBasisPoints != null ? (m.shareBasisPoints / 100).toString() : '0',
    fixedPhpText: m.fixedAmountCents != null ? (m.fixedAmountCents / 100).toString() : '0',
  };
}

const initialActionResult: QuotationActionResult = { ok: false, message: '' };

export function QuotationEditorClient({
  role,
  templates,
  importableEstimates,
  todayIso,
  loadSilangDemo = false,
  preselectedEstimateId = '',
  existingQuotation,
}: {
  role: UserRole;
  templates: QuotationTemplateRow[];
  importableEstimates: ImportableEstimateOption[];
  todayIso: string;
  loadSilangDemo?: boolean;
  preselectedEstimateId?: string;
  existingQuotation?: {
    quotationId: string;
    revisionId: string;
    versionLock: number;
    revisionStatus: string;
    clientName: string;
    clientContact: string;
    clientEmail: string;
    projectName: string;
    projectType: QuotationProjectType;
    municipality: string;
    province: string;
    isRestricted: boolean;
    finishLabel: string;
    scopeHeadline: string;
    drawingRefs: string;
    measurementNotes: string;
    exclusionsText: string;
    itemsToConfirm: string;
    decisionsList: string[];
    durationText: string;
    validUntil: string;
    taxMode: QuotationTaxMode;
    taxWording: string;
    paymentMode: PaymentScheduleMode;
    retentionPct: number;
    discountCents: number;
    discountApproved: boolean;
    discountReason: string;
    adjustmentCents: number;
    adjustmentReason: string;
    internalNotes: string;
    lines: QuotationLineInput[];
    milestones: MilestoneInput[];
  };
}) {
  const router = useRouter();
  const canEdit = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const defaultTpl = templates[0];
  const silangDemo = loadSilangDemo ? buildSilangResidenceDemoFixture() : null;

  // Step 1: Client & Site
  const [clientName, setClientName] = useState(
    existingQuotation?.clientName ?? silangDemo?.clientName ?? '',
  );
  const [clientContact, setClientContact] = useState(existingQuotation?.clientContact ?? '');
  const [clientEmail, setClientEmail] = useState(existingQuotation?.clientEmail ?? '');
  const [projectName, setProjectName] = useState(
    existingQuotation?.projectName ?? silangDemo?.projectName ?? '',
  );
  const [projectType, setProjectType] = useState<QuotationProjectType>(
    existingQuotation?.projectType ?? 'residential_new',
  );
  const [municipality, setMunicipality] = useState(
    existingQuotation?.municipality ?? silangDemo?.municipality ?? 'Silang',
  );
  const [province, setProvince] = useState(
    existingQuotation?.province ?? silangDemo?.province ?? 'Cavite',
  );
  const [isRestricted, setIsRestricted] = useState(existingQuotation?.isRestricted ?? false);

  // Step 2: Design Basis & Scope Metadata
  const [finishLabel, setFinishLabel] = useState(
    existingQuotation?.finishLabel ?? silangDemo?.finishLabel ?? 'Two-storey new build / Standard finish',
  );
  const [scopeHeadline, setScopeHeadline] = useState(
    existingQuotation?.scopeHeadline ?? silangDemo?.scopeHeadline ?? 'House construction',
  );
  const [drawingRefs, setDrawingRefs] = useState(
    existingQuotation?.drawingRefs ?? silangDemo?.drawingRefs ?? '',
  );
  const [measurementNotes, setMeasurementNotes] = useState(
    existingQuotation?.measurementNotes ?? silangDemo?.measurementNotes ?? '',
  );
  const [exclusionsText, setExclusionsText] = useState(
    existingQuotation?.exclusionsText ??
      silangDemo?.exclusionsText ??
      defaultTpl?.default_exclusions ??
      '',
  );
  const [itemsToConfirm, setItemsToConfirm] = useState(
    existingQuotation?.itemsToConfirm ??
      silangDemo?.itemsToConfirm ??
      defaultTpl?.default_items_to_confirm ??
      '',
  );
  const [decisionsText, setDecisionsText] = useState(
    (
      existingQuotation?.decisionsList ??
      silangDemo?.decisionsList ??
      defaultTpl?.default_decisions ??
      []
    ).join('\n'),
  );

  // Step 3: Lines & Options
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (existingQuotation) return existingQuotation.lines.map(lineInputToDraft);
    if (silangDemo) return silangDemo.lines.map(lineInputToDraft);
    return [makeBlankLine(0)];
  });

  // Step 4: Terms, Tax, Discounts & Payment Milestones
  const [taxMode, setTaxMode] = useState<QuotationTaxMode>(
    existingQuotation?.taxMode ?? defaultTpl?.default_tax_mode ?? 'included',
  );
  const [taxWording, setTaxWording] = useState(
    existingQuotation?.taxWording ?? defaultTpl?.default_tax_wording ?? '',
  );
  const [validUntil, setValidUntil] = useState(
    existingQuotation?.validUntil ||
      addDaysIso(todayIso, defaultTpl?.default_validity_days ?? 15),
  );
  const [durationText, setDurationText] = useState(
    existingQuotation?.durationText ?? defaultTpl?.default_duration_text ?? '',
  );
  const [paymentMode, setPaymentMode] = useState<PaymentScheduleMode>(
    existingQuotation?.paymentMode ?? 'percentage',
  );
  const [retentionPctText, setRetentionPctText] = useState(
    String(existingQuotation?.retentionPct ?? 0),
  );
  const [discountPhp, setDiscountPhp] = useState(
    existingQuotation?.discountCents ? (existingQuotation.discountCents / 100).toString() : '0',
  );
  const [discountApproved, setDiscountApproved] = useState(
    existingQuotation?.discountApproved ?? false,
  );
  const [discountReason, setDiscountReason] = useState(existingQuotation?.discountReason ?? '');
  const [adjustmentPhp, setAdjustmentPhp] = useState(
    existingQuotation?.adjustmentCents ? (existingQuotation.adjustmentCents / 100).toString() : '0',
  );
  const [adjustmentReason, setAdjustmentReason] = useState(
    existingQuotation?.adjustmentReason ?? '',
  );
  const [internalNotes, setInternalNotes] = useState(existingQuotation?.internalNotes ?? '');
  const [changeReason, setChangeReason] = useState('');

  const [milestones, setMilestones] = useState<DraftMilestone[]>(() => {
    if (existingQuotation) return existingQuotation.milestones.map(msInputToDraft);
    if (silangDemo) return silangDemo.milestones.map(msInputToDraft);
    return (defaultTpl?.default_milestones ?? []).map((m, i) => ({
      id: `ms-${i}`,
      name: m.name,
      triggerEvent: m.trigger_event,
      evidence: m.evidence,
      sharePctText: String(m.share_pct),
      fixedPhpText: '0',
    }));
  });

  // Estimate Import & Save state
  const [selectedImportEstId, setSelectedImportEstId] = useState(
    preselectedEstimateId || importableEstimates[0]?.estimateId || '',
  );
  const [importKey] = useState(() => `imp-${crypto.randomUUID()}`);
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [isSaving, startSave] = useTransition();
  const [importState, importAction, importPending] = useActionState(
    importEstimateToQuotationAction,
    initialActionResult,
  );

  // Convert draft state into pure domain inputs for live calculation
  const lineInputs: QuotationLineInput[] = useMemo(
    () =>
      lines.map((l) => ({
        id: l.id,
        lineCode: l.lineCode,
        parentLineCode: l.parentLineCode,
        replacesLineCode: l.replacesLineCode,
        scopeGroup: l.scopeGroup,
        description: l.description,
        participation: l.participation,
        isSelected: l.isSelected,
        priceBasis: l.priceBasis,
        quantityHundredths: parseDecimalToHundredths(l.qtyText || '0', true) ?? 0,
        unit: l.unit,
        deductionHundredths: parseDecimalToHundredths(l.deductionText || '0', true) ?? 0,
        rateCents:
          l.priceBasis === 'awaiting_price'
            ? null
            : parsePhpToCents(l.ratePhp || '0', true, false),
        measurementRef: l.measurementRef,
        suppliedBy: l.suppliedBy,
        internalNote: l.internalNote,
      })),
    [lines],
  );

  const milestoneInputs: MilestoneInput[] = useMemo(
    () =>
      milestones.map((m) => ({
        id: m.id,
        name: m.name,
        triggerEvent: m.triggerEvent,
        evidence: m.evidence,
        shareBasisPoints: parseDecimalToHundredths(m.sharePctText || '0', true) ?? 0,
        fixedAmountCents: parsePhpToCents(m.fixedPhpText || '0', true, false) ?? 0,
      })),
    [milestones],
  );

  const discountCents = parsePhpToCents(discountPhp || '0', true, false) ?? 0;
  const adjustmentCents = parsePhpToCents(adjustmentPhp || '0', true, true) ?? 0;
  const retentionPct = Math.max(0, Math.min(50, Number.parseFloat(retentionPctText || '0') || 0));

  const evaluated = useMemo(
    () =>
      evaluateQuotation({
        lines: lineInputs,
        taxMode,
        discountCents,
        discountApproved: isAdmin ? discountApproved : false,
        adjustmentCents,
        paymentMode,
        retentionPct,
        milestones: milestoneInputs,
        measurementNotes,
      }),
    [
      lineInputs,
      taxMode,
      discountCents,
      isAdmin,
      discountApproved,
      adjustmentCents,
      paymentMode,
      retentionPct,
      milestoneInputs,
      measurementNotes,
    ],
  );

  const applySilangDemo = () => {
    const d = buildSilangResidenceDemoFixture();
    setClientName(d.clientName);
    setProjectName(d.projectName);
    setMunicipality(d.municipality);
    setProvince(d.province);
    setFinishLabel(d.finishLabel);
    setScopeHeadline(d.scopeHeadline);
    setDrawingRefs(d.drawingRefs);
    setMeasurementNotes(d.measurementNotes);
    setExclusionsText(d.exclusionsText);
    setItemsToConfirm(d.itemsToConfirm);
    setDecisionsText(d.decisionsList.join('\n'));
    setTaxMode('included');
    setPaymentMode('percentage');
    setRetentionPctText('0');
    setDiscountPhp('0');
    setAdjustmentPhp('0');
    setLines(d.lines.map(lineInputToDraft));
    setMilestones(d.milestones.map(msInputToDraft));
    setFeedback({
      ok: true,
      message: 'Loaded Silang Residence sample (₱8,135,650 base / ₱8,297,650 with optional gazebo).',
    });
  };

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setProjectType(tpl.project_type);
    setTaxMode(tpl.default_tax_mode);
    setTaxWording(tpl.default_tax_wording);
    setExclusionsText(tpl.default_exclusions);
    setItemsToConfirm(tpl.default_items_to_confirm);
    setDurationText(tpl.default_duration_text);
    setValidUntil(addDaysIso(todayIso, tpl.default_validity_days));
    setDecisionsText(tpl.default_decisions.join('\n'));
    setMilestones(
      tpl.default_milestones.map((m, i) => ({
        id: `tpl-ms-${i}-${Date.now()}`,
        name: m.name,
        triggerEvent: m.trigger_event,
        evidence: m.evidence,
        sharePctText: String(m.share_pct),
        fixedPhpText: '0',
      })),
    );
    setFeedback({ ok: true, message: `Applied template "${tpl.name}" (does not authorize prices).` });
  };

  const handleSave = (opts: { requestReview: boolean; createNewRevision?: boolean }) => {
    setFeedback(null);
    startSave(async () => {
      const res = await saveQuotationAction({
        existingQuotationId: existingQuotation?.quotationId ?? null,
        existingRevisionId: existingQuotation?.revisionId ?? null,
        expectedVersionLock: existingQuotation?.versionLock,
        createNewRevision: opts.createNewRevision,
        requestReview: opts.requestReview,
        submissionKey,
        clientName,
        clientContact,
        clientEmail,
        projectName: projectName || `${municipality || 'Residential'} Construction Proposal`,
        projectType,
        municipality,
        province,
        isRestricted,
        finishLabel,
        scopeHeadline,
        drawingRefs,
        measurementNotes,
        exclusionsText,
        itemsToConfirm,
        decisionsList: decisionsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        durationText,
        validUntil: validUntil || null,
        taxMode,
        taxWording,
        paymentMode,
        retentionPct,
        discountCents,
        discountApproved: isAdmin ? discountApproved : false,
        discountReason,
        adjustmentCents,
        adjustmentReason,
        internalNotes,
        changeReason,
        lines: lineInputs,
        milestones: milestoneInputs,
      });

      setFeedback({ ok: res.ok, message: res.message });
      if (res.ok && res.quotationId) {
        setSubmissionKey(crypto.randomUUID());
        router.push(`/quotations/${res.quotationId}`);
        router.refresh();
      }
    });
  };

  const isLockedRevision = Boolean(
    existingQuotation && !['draft', 'changes_requested'].includes(existingQuotation.revisionStatus),
  );

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/quotations" className={styles.kpiHint} style={{ textDecoration: 'underline' }}>
            ‹ Back to Quotations Dashboard
          </Link>
          <h1 style={{ marginTop: '4px' }}>
            {existingQuotation ? 'Edit Proposal Revision' : 'New Construction Quotation'}
          </h1>
          <p className={styles.pageSub}>
            Enter scope once — the exact saved centavo totals drive the summary, payment schedule,
            3-page PDF, and client message.
          </p>
        </div>

        <div className={styles.actions}>
          {!existingQuotation && (
            <button type="button" className={styles.btnOutline} onClick={applySilangDemo}>
              Load Silang Sample (₱8.13M)
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                className={styles.btnOutline}
                disabled={isSaving}
                onClick={() =>
                  handleSave({ requestReview: false, createNewRevision: isLockedRevision })
                }
              >
                {isSaving
                  ? 'Saving…'
                  : isLockedRevision
                    ? 'Save as New Revision (R02+)'
                    : 'Save Draft'}
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={isSaving || !evaluated.canApproveAndIssue}
                onClick={() =>
                  handleSave({ requestReview: true, createNewRevision: isLockedRevision })
                }
              >
                {isSaving ? 'Submitting…' : 'Save & Request Review'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Persistent Mobile Total Bar (Q18) */}
      <div className={styles.mobileSummaryBar} aria-live="polite">
        <div>
          <div style={{ fontSize: '0.72rem', color: '#dfbd77' }}>Selected Proposal Total</div>
          <strong style={{ fontSize: '1.15rem' }}>
            {formatPhp(evaluated.selectedTotalCents, { wholeOnly: true })}
          </strong>
        </div>
        <span style={{ fontSize: '0.76rem' }}>
          {evaluated.milestoneResult.isReconciled ? 'Milestones 100%' : 'Check milestones'}
        </span>
      </div>

      {feedback && (
        <div className={feedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {feedback.message}
        </div>
      )}
      {importState.message && (
        <div className={importState.ok ? styles.statusOk : styles.statusErr} role="status">
          {importState.message}{' '}
          {importState.ok && importState.quotationId && (
            <Link href={`/quotations/${importState.quotationId}`} style={{ fontWeight: 700, color: 'inherit' }}>
              Open imported draft ›
            </Link>
          )}
        </div>
      )}

      {/* Quick Entry Sources (Import from Estimator OR Apply Template) */}
      {!existingQuotation && (
        <section className={styles.panel} aria-label="Quotation starting sources">
          <div className={styles.fieldGrid}>
            <form action={importAction} style={{ display: 'grid', gap: '8px' }}>
              <input type="hidden" name="import_submission_key" value={importKey} />
              <label className={styles.field}>
                1. Import from Cost Estimator (Idempotent — Q01)
                <select
                  name="estimate_id"
                  value={selectedImportEstId}
                  onChange={(e) => setSelectedImportEstId(e.target.value)}
                >
                  <option value="">Select a saved estimate…</option>
                  {importableEstimates.map((est) => (
                    <option key={est.estimateId} value={est.estimateId}>
                      {est.estimateNo} R{String(est.revisionNo).padStart(2, '0')} · {est.clientName} (
                      {formatPhp(est.totalCents, { wholeOnly: true })})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className={`${styles.btnDark} ${styles.btnSmall}`}
                style={{ justifySelf: 'start' }}
                disabled={importPending || !selectedImportEstId}
              >
                {importPending ? 'Importing…' : 'Import Estimate into New Draft'}
              </button>
            </form>

            <div style={{ display: 'grid', gap: '8px', alignContent: 'start' }}>
              <label className={styles.field}>
                2. Apply Scope &amp; Terms Template
                <select defaultValue="" onChange={(e) => applyTemplate(e.target.value)}>
                  <option value="">Choose a reusable template…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <span className={styles.kpiHint}>
                Templates supply descriptions, exclusions &amp; milestone triggers only — never prices.
              </span>
            </div>
          </div>
        </section>
      )}

      <div className={styles.splitLayout}>
        {/* LEFT COLUMN: 5 Guided Editor Sections */}
        <div style={{ display: 'grid', gap: '18px' }}>
          {/* Section 1: Client & Site */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>1. Client, Site &amp; Design Basis</h2>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}>
                <input
                  type="checkbox"
                  checked={isRestricted}
                  onChange={(e) => setIsRestricted(e.target.checked)}
                />
                Restricted access (owner &amp; admin only)
              </label>
            </div>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Client Name
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Mr. & Mrs. Neri"
                />
              </label>
              <label className={styles.field}>
                Project Title (Shown on Page 1 Hero)
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Silang Residence"
                />
              </label>
              <label className={styles.field}>
                Municipality / City
                <input
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Province
                <input value={province} onChange={(e) => setProvince(e.target.value)} />
              </label>
              <label className={styles.field}>
                Subtitle / Finish Summary
                <input
                  value={finishLabel}
                  onChange={(e) => setFinishLabel(e.target.value)}
                  placeholder="Two-storey new build / Elegant finish"
                />
              </label>
              <label className={styles.field}>
                Selected Scope Headline
                <input
                  value={scopeHeadline}
                  onChange={(e) => setScopeHeadline(e.target.value)}
                  placeholder="House, fence and gates"
                />
              </label>
              <label className={styles.field}>
                Project Category
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value as QuotationProjectType)}
                >
                  {(Object.keys(QUOTATION_PROJECT_TYPES) as QuotationProjectType[]).map((k) => (
                    <option key={k} value={k}>
                      {QUOTATION_PROJECT_TYPES[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Drawing References
                <input
                  value={drawingRefs}
                  onChange={(e) => setDrawingRefs(e.target.value)}
                  placeholder="e.g. C-05 and L-03"
                />
              </label>
              <label className={styles.field}>
                Contact / Mobile
                <input value={clientContact} onChange={(e) => setClientContact(e.target.value)} />
              </label>
              <label className={styles.field}>
                Client Email
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                />
              </label>
            </div>
          </section>

          {/* Section 2: Scope, Optional Additions & Prices */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <div>
                <h2>2. Scope, Optional Additions &amp; Pricing</h2>
                <p className={styles.kpiHint}>
                  Separate base scope from optional additions and mark provisional items explicitly.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                onClick={() => setLines((prev) => [...prev, makeBlankLine(prev.length)])}
              >
                + Add work item
              </button>
            </div>

            <div style={{ display: 'grid', gap: '12px' }}>
              {lines.map((line, idx) => {
                const evalRow = evaluated.lines[idx];
                const hasIssue = Boolean(evalRow && evalRow.rowIssues.length > 0);
                return (
                  <div
                    key={line.id}
                    className={`${styles.rowCard} ${hasIssue ? styles.rowCardError : ''}`}
                  >
                    <div className={styles.panelHead}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong>{line.lineCode || `Line ${idx + 1}`}</strong>
                        {line.participation === 'optional' && (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', fontWeight: 700, color: '#7a4f01' }}>
                            <input
                              type="checkbox"
                              checked={line.isSelected}
                              onChange={(ev) =>
                                setLines((prev) =>
                                  prev.map((row) =>
                                    row.id === line.id ? { ...row, isSelected: ev.target.checked } : row,
                                  ),
                                )
                              }
                            />
                            Include this optional item in selected total
                          </label>
                        )}
                      </div>
                      <div className={styles.actions} style={{ gap: '8px' }}>
                        <strong>
                          {evalRow
                            ? formatPhp(evalRow.lineTotalCents, { wholeOnly: true })
                            : '₱0'}
                        </strong>
                        <button
                          type="button"
                          className={`${styles.btnDanger} ${styles.btnSmall}`}
                          onClick={() => setLines((prev) => prev.filter((row) => row.id !== line.id))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className={styles.fieldGrid3}>
                      <label className={styles.field}>
                        Line Code
                        <input
                          value={line.lineCode}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id ? { ...row, lineCode: ev.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Scope Group (Page 1 Summary)
                        <input
                          value={line.scopeGroup}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id ? { ...row, scopeGroup: ev.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Work Item Description
                        <input
                          value={line.description}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id ? { ...row, description: ev.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>

                    <div className={styles.fieldGrid3}>
                      <label className={styles.field}>
                        Participation
                        <select
                          value={line.participation}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? {
                                      ...row,
                                      participation: ev.target.value as LineParticipation,
                                      isSelected: ev.target.value !== 'optional',
                                    }
                                  : row,
                              ),
                            )
                          }
                        >
                          {(Object.keys(PARTICIPATION_LABELS) as LineParticipation[]).map((p) => (
                            <option key={p} value={p}>
                              {PARTICIPATION_LABELS[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Price Certainty
                        <select
                          value={line.priceBasis}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? { ...row, priceBasis: ev.target.value as LinePriceBasis }
                                  : row,
                              ),
                            )
                          }
                        >
                          {(Object.keys(PRICE_BASIS_LABELS) as LinePriceBasis[]).map((pb) => (
                            <option key={pb} value={pb}>
                              {PRICE_BASIS_LABELS[pb]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Unit
                        <select
                          value={line.unit}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? { ...row, unit: ev.target.value as QuotationUnit }
                                  : row,
                              ),
                            )
                          }
                        >
                          <option value="sqm">m² (sqm)</option>
                          <option value="lm">Linear metre (m)</option>
                          <option value="set">set</option>
                          <option value="pcs">pcs</option>
                          <option value="lot">lot</option>
                        </select>
                      </label>
                    </div>

                    <div className={styles.fieldGrid3}>
                      <label className={styles.field}>
                        Quantity
                        <input
                          inputMode="decimal"
                          value={line.qtyText}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id ? { ...row, qtyText: ev.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Rate / Amount (PHP)
                        <input
                          inputMode="decimal"
                          disabled={line.priceBasis === 'awaiting_price'}
                          value={line.ratePhp}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id ? { ...row, ratePhp: ev.target.value } : row,
                              ),
                            )
                          }
                          placeholder={line.priceBasis === 'awaiting_price' ? 'Awaiting price' : '0'}
                        />
                      </label>
                      <label className={styles.field}>
                        Replaces Line Code (Upgrade, optional)
                        <input
                          value={line.replacesLineCode}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? { ...row, replacesLineCode: ev.target.value }
                                  : row,
                              ),
                            )
                          }
                          placeholder="e.g. HS-01"
                        />
                      </label>
                    </div>

                    <div className={styles.fieldGrid}>
                      <label className={styles.field}>
                        Measurement / Specification Note (Client-visible)
                        <input
                          value={line.measurementRef}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? { ...row, measurementRef: ev.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Internal Note (Hidden from Client PDF)
                        <input
                          value={line.internalNote}
                          onChange={(ev) =>
                            setLines((prev) =>
                              prev.map((row) =>
                                row.id === line.id
                                  ? { ...row, internalNote: ev.target.value }
                                  : row,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>

                    {evalRow && evalRow.rowIssues.length > 0 && (
                      <div className={styles.negative} style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                        {evalRow.rowIssues.join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Measurement Basis, Exclusions & Decisions (Pages 2 & 3) */}
          <section className={styles.panel}>
            <h2>3. Measurements, Exclusions &amp; Next-Discussion Decisions</h2>
            <div className={styles.fieldGrid}>
              <label className={`${styles.field} ${styles.fieldFull}`}>
                Measurements Behind the Price (Page 2)
                <textarea
                  rows={3}
                  value={measurementNotes}
                  onChange={(e) => setMeasurementNotes(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Separate Costs / Exclusions (Page 2)
                <textarea
                  rows={3}
                  value={exclusionsText}
                  onChange={(e) => setExclusionsText(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Items to Confirm Callout (Page 2)
                <textarea
                  rows={3}
                  value={itemsToConfirm}
                  onChange={(e) => setItemsToConfirm(e.target.value)}
                />
              </label>
              <label className={`${styles.field} ${styles.fieldFull}`}>
                Decisions for the Next Discussion (One item per line — numbered 01, 02, 03 on Page 3)
                <textarea
                  rows={4}
                  value={decisionsText}
                  onChange={(e) => setDecisionsText(e.target.value)}
                />
              </label>
            </div>
          </section>

          {/* Section 4: Payment Milestones, Retention & Commercial Terms */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>4. Payment Milestones, Tax &amp; Commercial Terms</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() =>
                  setMilestones((prev) => [
                    ...prev,
                    {
                      id: crypto.randomUUID(),
                      name: `Milestone ${prev.length + 1}`,
                      triggerEvent: '',
                      evidence: '',
                      sharePctText: '0',
                      fixedPhpText: '0',
                    },
                  ])
                }
              >
                + Add milestone
              </button>
            </div>

            <div className={styles.fieldGrid3}>
              <label className={styles.field}>
                Tax Policy
                <select
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as QuotationTaxMode)}
                >
                  {(Object.keys(TAX_MODE_LABELS) as QuotationTaxMode[]).map((tm) => (
                    <option key={tm} value={tm}>
                      {TAX_MODE_LABELS[tm]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Payment Schedule Mode
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentScheduleMode)}
                >
                  <option value="percentage">Percentage (must equal 100%)</option>
                  <option value="fixed">Fixed PHP amounts</option>
                </select>
              </label>
              <label className={styles.field}>
                Retention % (0–50, optional)
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  value={retentionPctText}
                  onChange={(e) => setRetentionPctText(e.target.value)}
                />
              </label>
            </div>

            <div className={styles.fieldGrid3}>
              <label className={styles.field}>
                Validity Date
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Commercial Discount (PHP)
                <input
                  inputMode="decimal"
                  value={discountPhp}
                  onChange={(e) => setDiscountPhp(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Approved Adjustment (±PHP)
                <input
                  inputMode="decimal"
                  value={adjustmentPhp}
                  onChange={(e) => setAdjustmentPhp(e.target.value)}
                />
              </label>
            </div>

            {discountCents > 0 && (
              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Discount Reason
                  <input
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    placeholder="Reason for commercial discount"
                  />
                </label>
                {isAdmin && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', alignSelf: 'end', fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      checked={discountApproved}
                      onChange={(e) => setDiscountApproved(e.target.checked)}
                    />
                    <strong>Approve this commercial discount (Admin)</strong>
                  </label>
                )}
              </div>
            )}

            {adjustmentCents !== 0 && (
              <label className={styles.field}>
                Adjustment Reason
                <input
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  placeholder="Explain commercial adjustment"
                />
              </label>
            )}

            <div style={{ display: 'grid', gap: '8px' }}>
              {milestones.map((m, idx) => {
                const evMs = evaluated.milestoneResult.milestones[idx];
                return (
                  <div key={m.id} className={styles.rowCard}>
                    <div className={styles.fieldGrid3}>
                      <label className={styles.field}>
                        Milestone Name
                        <input
                          value={m.name}
                          onChange={(ev) =>
                            setMilestones((prev) =>
                              prev.map((row) =>
                                row.id === m.id ? { ...row, name: ev.target.value } : row,
                              ),
                            )
                          }
                        />
                      </label>
                      {paymentMode === 'percentage' ? (
                        <label className={styles.field}>
                          Share (%)
                          <input
                            inputMode="decimal"
                            value={m.sharePctText}
                            onChange={(ev) =>
                              setMilestones((prev) =>
                                prev.map((row) =>
                                  row.id === m.id ? { ...row, sharePctText: ev.target.value } : row,
                                ),
                              )
                            }
                          />
                        </label>
                      ) : (
                        <label className={styles.field}>
                          Fixed Amount (PHP)
                          <input
                            inputMode="decimal"
                            value={m.fixedPhpText}
                            onChange={(ev) =>
                              setMilestones((prev) =>
                                prev.map((row) =>
                                  row.id === m.id ? { ...row, fixedPhpText: ev.target.value } : row,
                                ),
                              )
                            }
                          />
                        </label>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'end' }}>
                        <div style={{ fontSize: '0.84rem' }}>
                          <strong>{formatPhp(evMs?.allocatedGrossCents ?? 0, { wholeOnly: true })}</strong>
                          {evMs && evMs.retentionWithheldCents > 0 && (
                            <div className={styles.kpiHint}>
                              Due: {formatPhp(evMs.netDueCents, { wholeOnly: true })} (Ret:{' '}
                              {formatPhp(evMs.retentionWithheldCents, { wholeOnly: true })})
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          className={`${styles.btnDanger} ${styles.btnSmall}`}
                          onClick={() =>
                            setMilestones((prev) => prev.filter((row) => row.id !== m.id))
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Tax &amp; Commercial Wording (Client-visible)
                <input value={taxWording} onChange={(e) => setTaxWording(e.target.value)} />
              </label>
              <label className={styles.field}>
                Duration Basis (Client-visible)
                <input value={durationText} onChange={(e) => setDurationText(e.target.value)} />
              </label>
              <label className={styles.field}>
                Internal Notes (Hidden from Client PDF)
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Revision Change Reason (Optional)
                <input
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="e.g. Client added optional gazebo GZ-01"
                />
              </label>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Running Proposal Summary */}
        <aside className={styles.stickyRail} aria-label="Running quotation summary">
          <section className={`${styles.panel} ${styles.panelDark}`}>
            <span className={styles.kpiLabel}>Selected Scope / {scopeHeadline}</span>
            <strong style={{ fontSize: '2.1rem', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
              {formatPhp(evaluated.selectedTotalCents, { wholeOnly: true })}
            </strong>
            {evaluated.provisionalIncludedCents > 0 && (
              <span style={{ fontSize: '0.84rem', color: '#dfbd77' }}>
                Of which provisional: {formatPhp(evaluated.provisionalIncludedCents, { wholeOnly: true })}{' '}
                (already included above)
              </span>
            )}

            <div style={{ display: 'grid', gap: '6px', borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '10px', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Base subtotal</span>
                <strong>{formatPhp(evaluated.baseSubtotalCents, { wholeOnly: true })}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Selected optional items</span>
                <strong>{formatPhp(evaluated.selectedOptionsCents, { wholeOnly: true })}</strong>
              </div>
              {evaluated.discountCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fca5a5' }}>
                  <span>Discount</span>
                  <strong>−{formatPhp(evaluated.discountCents, { wholeOnly: true })}</strong>
                </div>
              )}
              {evaluated.taxCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>VAT (12% added)</span>
                  <strong>{formatPhp(evaluated.taxCents, { wholeOnly: true })}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '8px' }}>
                <span>Milestones allocated</span>
                <strong>
                  {formatPhp(evaluated.milestoneResult.totalAllocatedGrossCents, { wholeOnly: true })}
                </strong>
              </div>
              {evaluated.milestoneResult.totalRetentionWithheldCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#dfbd77' }}>
                  <span>Retention held ({retentionPct}%)</span>
                  <strong>
                    {formatPhp(evaluated.milestoneResult.totalRetentionWithheldCents, {
                      wholeOnly: true,
                    })}
                  </strong>
                </div>
              )}
            </div>
          </section>

          {evaluated.unselectedOptions.length > 0 && (
            <section className={styles.panel}>
              <h3 style={{ margin: 0, fontSize: '0.94rem' }}>Unselected Optional Comparisons</h3>
              {evaluated.unselectedOptions.map((opt) => (
                <div key={opt.lineCode} className={styles.rowCard} style={{ gap: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{opt.description}</strong>
                    <strong>+{formatPhp(opt.amountCents, { wholeOnly: true })}</strong>
                  </div>
                  <div className={styles.kpiHint}>
                    Alternative total:{' '}
                    <strong>
                      {formatPhp(evaluated.selectedTotalCents + opt.amountCents, {
                        wholeOnly: true,
                      })}
                    </strong>
                  </div>
                </div>
              ))}
            </section>
          )}

          {(evaluated.blockingErrors.length > 0 || evaluated.warnings.length > 0) && (
            <section className={styles.panel}>
              <h3 style={{ margin: 0, fontSize: '0.94rem' }}>Approval &amp; Scope Checks</h3>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.82rem' }}>
                {evaluated.blockingErrors.map((err, i) => (
                  <li key={`b-${i}`} className={styles.negative}>
                    <strong>{err}</strong>
                  </li>
                ))}
                {evaluated.warnings.map((w, i) => (
                  <li key={`w-${i}`} className={styles.warn}>
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
