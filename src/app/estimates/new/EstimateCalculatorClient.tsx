'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { formatPhp, parsePhpToCents, type UserRole } from '@/domain/cashflow';
import {
  AREA_SOURCE_LABELS,
  COVERAGE_STATE_LABELS,
  PACKAGE_LABELS,
  PROJECT_TYPE_META,
  SCOPE_PROMPT_CHECKLIST,
  SPACE_TYPE_LABELS,
  compareResidentialFinishes,
  computeBudgetMaxArea,
  evaluateScenario,
  formatAreaSqm,
  generateMessengerReply,
  multiplyHundredthsHalfUp,
  parseDecimalToHundredths,
  resolveApplicableRate,
  type AreaSource,
  type CoverageState,
  type EstimatePackage,
  type EstimateProjectType,
  type EstimateSpaceType,
  type EstimateUnit,
  type EstimationMode,
  type RateVersionRow,
  type ScenarioLineInput,
} from '@/domain/estimates';
import { saveEstimateAction } from '../actions';
import styles from '../estimates.module.css';

type DraftAreaRow = {
  id: string;
  levelLabel: string;
  spaceType: EstimateSpaceType;
  description: string;
  inputMode: 'area' | 'rect';
  areaText: string;
  lengthText: string;
  widthText: string;
  unitCountText: string;
  deductionText: string;
  unit: EstimateUnit;
  coverageState: CoverageState;
  measurementSource: AreaSource;
  coversFullFloor: boolean;
  customRatePhp: string;
  note: string;
};

type DraftExtraRow = {
  id: string;
  description: string;
  coverageState: CoverageState;
  qtyText: string;
  deductionText: string;
  unit: EstimateUnit;
  unitPricePhp: string;
  suppliedBy: string;
  note: string;
};

type DraftScenarioState = {
  id: string;
  label: string;
  mode: EstimationMode;
  packageName: EstimatePackage;
  areaRows: DraftAreaRow[];
  extraRows: DraftExtraRow[];
};

function makeAreaRow(partial?: Partial<DraftAreaRow>): DraftAreaRow {
  return {
    id: crypto.randomUUID(),
    levelLabel: 'Ground Floor',
    spaceType: 'enclosed',
    description: 'Ground floor enclosed area',
    inputMode: 'area',
    areaText: '70',
    lengthText: '',
    widthText: '',
    unitCountText: '1',
    deductionText: '0',
    unit: 'sqm',
    coverageState: 'priced_extra',
    measurementSource: 'client_statement',
    coversFullFloor: false,
    customRatePhp: '',
    note: '',
    ...partial,
  };
}

function makeExtraRow(partial?: Partial<DraftExtraRow>): DraftExtraRow {
  return {
    id: crypto.randomUUID(),
    description: 'Perimeter fence & gate',
    coverageState: 'needs_pricing',
    qtyText: '1',
    deductionText: '0',
    unit: 'lot',
    unitPricePhp: '',
    suppliedBy: 'Client / Separate arrangement',
    note: '',
    ...partial,
  };
}

function initialScenario(initialMode: EstimationMode): DraftScenarioState {
  return {
    id: 'scen-1',
    label: initialMode === 'budget_first' ? 'Budget-Fit Option' : 'Standard Proposal',
    mode: initialMode,
    packageName: 'standard',
    areaRows:
      initialMode === 'lot_only'
        ? []
        : [
            makeAreaRow({
              id: 'row-gf',
              levelLabel: 'Ground Floor',
              description: 'Ground floor',
              areaText: '70',
            }),
            makeAreaRow({
              id: 'row-2f',
              levelLabel: 'Second Floor',
              description: 'Second floor',
              areaText: '70',
            }),
          ],
    extraRows: [],
  };
}

export function EstimateCalculatorClient({
  role,
  rates,
  todayIso,
  initialMode = 'known_area',
  existingEstimateId = null,
}: {
  role: UserRole;
  rates: RateVersionRow[];
  todayIso: string;
  initialMode?: EstimationMode;
  existingEstimateId?: string | null;
}) {
  const router = useRouter();
  const canEdit = role === 'admin' || role === 'encoder';
  const hasApprovedRates = useMemo(() => rates.some((r) => r.status === 'approved'), [rates]);

  // Estimate metadata
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [leadRef, setLeadRef] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectType, setProjectType] = useState<EstimateProjectType>('residential_new');
  const [municipality, setMunicipality] = useState('Silang');
  const [province, setProvince] = useState('Cavite');
  const [lotAreaText, setLotAreaText] = useState('100');
  const [declaredTotalText, setDeclaredTotalText] = useState('');
  const [clientBudgetText, setClientBudgetText] = useState('3500000');
  const [budgetIncludesExtras, setBudgetIncludesExtras] = useState(false);
  const [areaSource, setAreaSource] = useState<AreaSource>('client_statement');
  const [bedroomsText, setBedroomsText] = useState('3');
  const [bathroomsText, setBathroomsText] = useState('2');
  const [isRestricted, setIsRestricted] = useState(false);
  const [allowSampleRates, setAllowSampleRates] = useState(!hasApprovedRates);
  const [assumptions, setAssumptions] = useState(
    'Preliminary layout subject to confirmed architectural plans, lot survey, and site ocular inspection.',
  );
  const [internalNotes, setInternalNotes] = useState('');
  const [nextAction, setNextAction] = useState('Send preliminary estimate & confirm fence/permit scope');
  const [nextActionDue, setNextActionDue] = useState('');

  // Scenarios (supports cloning alternatives without overwriting!)
  const [scenarios, setScenarios] = useState<DraftScenarioState[]>(() => [
    initialScenario(initialMode),
  ]);
  const [activeScenIdx, setActiveScenIdx] = useState(0);
  const [showSpecs, setShowSpecs] = useState(false);
  const [includeBudgetInMsg, setIncludeBudgetInMsg] = useState(true);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Submission state (E17 idempotent key preserved across retries!)
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID());
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const activeScenario = scenarios[activeScenIdx] ?? scenarios[0];

  const updateActiveScenario = (updater: (prev: DraftScenarioState) => DraftScenarioState) => {
    setScenarios((prev) => prev.map((s, i) => (i === activeScenIdx ? updater(s) : s)));
  };

  const lotAreaHundredths = parseDecimalToHundredths(lotAreaText, true);
  const declaredTotalHundredths = parseDecimalToHundredths(declaredTotalText, false);
  const clientBudgetCents = parsePhpToCents(clientBudgetText, false, false);

  // Convert a DraftScenarioState into ScenarioLineInput[] resolved against the Rate Library
  const buildScenarioInputs = (scen: DraftScenarioState): ScenarioLineInput[] => {
    const areaInputs: ScenarioLineInput[] = scen.areaRows.map((row) => {
      const lenH = row.inputMode === 'rect' ? parseDecimalToHundredths(row.lengthText, false) : null;
      const widH = row.inputMode === 'rect' ? parseDecimalToHundredths(row.widthText, false) : null;
      const qtyH =
        row.inputMode === 'rect' && lenH && widH
          ? multiplyHundredthsHalfUp(lenH, widH)
          : parseDecimalToHundredths(row.areaText, true) ?? 0;
      const unitCount = Math.max(1, Number.parseInt(row.unitCountText || '1', 10) || 1);
      const deductionH = parseDecimalToHundredths(row.deductionText || '0', true) ?? 0;

      let rateCents: number | null = null;
      let rateVersionId: string | null = null;
      let rateLabel = '';
      let rateIsSample = false;
      let rateHasConflict = false;

      if (row.customRatePhp.trim()) {
        rateCents = parsePhpToCents(row.customRatePhp, false, false);
        rateLabel = 'Custom manual rate';
      } else if (row.coverageState !== 'included' && row.coverageState !== 'excluded' && row.coverageState !== 'needs_pricing') {
        const res = resolveApplicableRate({
          rates,
          projectType,
          packageName: scen.packageName,
          spaceType: row.spaceType,
          unit: row.unit,
          province,
          municipality,
          pricingDate: todayIso,
          allowSampleFallback: allowSampleRates,
        });
        if (res.status === 'matched') {
          rateCents = res.rate.rate_cents;
          rateVersionId = res.rate.id;
          rateLabel = `${res.rate.code} · ${res.rate.display_name}`;
          rateIsSample = res.isSampleRate;
        } else if (res.status === 'conflict') {
          rateHasConflict = true;
        }
      }

      return {
        id: row.id,
        lineKind: 'area',
        levelLabel: row.levelLabel,
        spaceType: row.spaceType,
        description: row.description || row.levelLabel || 'Floor area',
        quantityHundredths: qtyH,
        unit: row.unit,
        lengthHundredths: lenH,
        widthHundredths: widH,
        unitCount,
        deductionHundredths: deductionH,
        measurementSource: row.measurementSource,
        coverageState: row.coverageState,
        coversFullFloor: row.coversFullFloor,
        rateVersionId,
        rateCents,
        rateLabel,
        rateIsSample,
        rateHasConflict,
        note: row.note,
      };
    });

    const extraInputs: ScenarioLineInput[] = scen.extraRows.map((ex) => {
      const qtyH = parseDecimalToHundredths(ex.qtyText || '1', true) ?? 100;
      const deductionH = parseDecimalToHundredths(ex.deductionText || '0', true) ?? 0;
      const priceCents =
        ex.coverageState === 'priced_extra' || ex.coverageState === 'provisional_allowance'
          ? parsePhpToCents(ex.unitPricePhp, false, false)
          : null;

      return {
        id: ex.id,
        lineKind: ex.coverageState === 'provisional_allowance' ? 'allowance' : 'extra',
        levelLabel: 'Additional Work',
        spaceType: ex.unit === 'lm' ? 'fence_run' : 'other',
        description: ex.description || 'Additional scope item',
        quantityHundredths: qtyH,
        unit: ex.unit,
        deductionHundredths: deductionH,
        measurementSource: areaSource,
        coverageState: ex.coverageState,
        rateCents: priceCents,
        rateLabel: ex.coverageState === 'provisional_allowance' ? 'Provisional allowance' : 'Unit / Lot extra',
        suppliedBy: ex.suppliedBy,
        note: ex.note,
      };
    });

    return [...areaInputs, ...extraInputs];
  };

  const activeLineInputs = useMemo(
    () => buildScenarioInputs(activeScenario),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeScenario, rates, projectType, province, municipality, todayIso, allowSampleRates, areaSource],
  );

  const evaluation = useMemo(
    () =>
      evaluateScenario({
        mode: activeScenario.mode,
        projectType,
        lotAreaHundredths,
        declaredTotalHundredths,
        clientBudgetCents,
        lines: activeLineInputs,
      }),
    [activeScenario.mode, projectType, lotAreaHundredths, declaredTotalHundredths, clientBudgetCents, activeLineInputs],
  );

  const activePrimaryRate = useMemo(() => {
    const res = resolveApplicableRate({
      rates,
      projectType: 'residential_new',
      packageName: activeScenario.packageName,
      spaceType: 'enclosed',
      unit: 'sqm',
      province,
      municipality,
      pricingDate: todayIso,
      allowSampleFallback: allowSampleRates,
    });
    return res.status === 'matched' ? res : null;
  }, [rates, activeScenario.packageName, province, municipality, todayIso, allowSampleRates]);

  const fixedExtrasAndAllowancesCents =
    evaluation.extrasSubtotalCents + evaluation.allowancesSubtotalCents;

  const budgetFitResult = useMemo(() => {
    if (!clientBudgetCents || !activePrimaryRate) return null;
    return computeBudgetMaxArea({
      budgetCents: clientBudgetCents,
      fixedExtrasCents: fixedExtrasAndAllowancesCents,
      rateCents: activePrimaryRate.rate.rate_cents,
    });
  }, [clientBudgetCents, fixedExtrasAndAllowancesCents, activePrimaryRate]);

  const finishComparisons = useMemo(
    () =>
      compareResidentialFinishes({
        rates,
        totalAreaHundredths: evaluation.totalAreaHundredths,
        fixedExtrasCents: fixedExtrasAndAllowancesCents,
        clientBudgetCents,
        province,
        municipality,
        pricingDate: todayIso,
        allowSampleFallback: allowSampleRates,
      }),
    [
      rates,
      evaluation.totalAreaHundredths,
      fixedExtrasAndAllowancesCents,
      clientBudgetCents,
      province,
      municipality,
      todayIso,
      allowSampleRates,
    ],
  );

  const messengerPreview = useMemo(() => {
    const floorDesc = activeScenario.areaRows
      .filter((r) => r.coverageState !== 'excluded' && r.coverageState !== 'included')
      .map((r) => `${r.areaText || '0'} sqm na ${r.levelLabel.toLowerCase()}`);

    const pendingLabels = activeScenario.extraRows
      .filter((e) => e.coverageState === 'needs_pricing')
      .map((e) => e.description.toLowerCase());

    return generateMessengerReply({
      clientName,
      floorDescriptions: floorDesc,
      totalAreaHundredths: evaluation.totalAreaHundredths,
      packageLabel: PACKAGE_LABELS[activeScenario.packageName].replace(' Finish', ''),
      rateCents: activePrimaryRate?.rate.rate_cents ?? null,
      usesSampleRates: evaluation.usesSampleRates,
      preliminaryTotalCents: evaluation.preliminaryTotalCents,
      clientBudgetCents,
      includeBudget: includeBudgetInMsg,
      budgetFitAreaHundredths: budgetFitResult?.maxAreaHundredths ?? null,
      pendingItemLabels: pendingLabels,
    });
  }, [
    activeScenario,
    clientName,
    evaluation,
    activePrimaryRate,
    clientBudgetCents,
    includeBudgetInMsg,
    budgetFitResult,
  ]);

  const loadSilangSample = () => {
    setClientName('Silang Sample Inquiry');
    setProjectName('Two-Storey Residence — Silang');
    setProjectType('residential_new');
    setMunicipality('Silang');
    setProvince('Cavite');
    setLotAreaText('100');
    setDeclaredTotalText('');
    setClientBudgetText('3500000');
    setAllowSampleRates(true);
    setScenarios([
      {
        id: 'scen-silang',
        label: 'Standard 140 m² (2-Storey)',
        mode: 'known_area',
        packageName: 'standard',
        areaRows: [
          makeAreaRow({
            id: 's-gf',
            levelLabel: 'Ground Floor',
            description: 'Ground floor enclosed area',
            areaText: '70',
          }),
          makeAreaRow({
            id: 's-2f',
            levelLabel: 'Second Floor',
            description: 'Second floor enclosed area',
            areaText: '70',
          }),
        ],
        extraRows: [
          makeExtraRow({
            id: 's-fence',
            description: 'Perimeter fence & vehicular gate',
            coverageState: 'needs_pricing',
            qtyText: '1',
            unit: 'lot',
            note: 'Confirm if included in client ₱3.5M budget',
          }),
          makeExtraRow({
            id: 's-permits',
            description: 'Building permit & HOA clearances',
            coverageState: 'excluded',
            qtyText: '1',
            unit: 'lot',
            suppliedBy: 'Client / Separate billing',
          }),
        ],
      },
    ]);
    setActiveScenIdx(0);
    setFeedback(null);
  };

  const applyBudgetFitToTwoFloors = () => {
    if (!budgetFitResult || budgetFitResult.maxAreaHundredths <= 0) return;
    const half = Math.floor(budgetFitResult.maxAreaHundredths / 2);
    const rem = budgetFitResult.maxAreaHundredths - half;
    const fmt = (h: number) => (h % 100 === 0 ? String(h / 100) : (h / 100).toFixed(2));
    updateActiveScenario((s) => ({
      ...s,
      label: `${PACKAGE_LABELS[s.packageName].replace(' Finish', '')} ${formatAreaSqm(budgetFitResult.maxAreaHundredths)}`,
      areaRows: [
        makeAreaRow({
          levelLabel: 'Ground Floor',
          description: 'Ground floor (budget-fit layout)',
          areaText: fmt(half),
          measurementSource: 'assumed_discussion',
        }),
        makeAreaRow({
          levelLabel: 'Second Floor',
          description: 'Second floor (budget-fit layout)',
          areaText: fmt(rem),
          measurementSource: 'assumed_discussion',
        }),
      ],
    }));
  };

  const cloneAlternativeScenario = () => {
    const copy: DraftScenarioState = {
      ...activeScenario,
      id: crypto.randomUUID(),
      label: `${activeScenario.label} (Alt)`,
      mode: 'alternative',
      areaRows: activeScenario.areaRows.map((r) => ({ ...r, id: crypto.randomUUID() })),
      extraRows: activeScenario.extraRows.map((e) => ({ ...e, id: crypto.randomUUID() })),
    };
    setScenarios((prev) => [...prev, copy]);
    setActiveScenIdx(scenarios.length);
  };

  const handleSave = (requestReview: boolean) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await saveEstimateAction({
        existingEstimateId,
        submissionKey,
        requestReview,
        leadRef,
        clientName,
        clientContact,
        clientEmail,
        projectName: projectName || `${municipality || 'Residential'} Preliminary Estimate`,
        projectType,
        municipality,
        province,
        isSampleCalc: evaluation.usesSampleRates,
        isRestricted,
        lotAreaHundredths,
        bedrooms: bedroomsText ? Number.parseInt(bedroomsText, 10) || null : null,
        bathrooms: bathroomsText ? Number.parseInt(bathroomsText, 10) || null : null,
        nextAction,
        nextActionDue: nextActionDue || null,
        clientBudgetCents,
        budgetIncludesExtras,
        areaSource,
        declaredTotalHundredths,
        assumptions,
        internalNotes,
        selectedScenarioIndex: activeScenIdx,
        scenarios: scenarios.map((s) => ({
          label: s.label,
          mode: s.mode,
          packageName: s.packageName,
          lines: buildScenarioInputs(s),
        })),
      });

      setFeedback({ ok: res.ok, message: res.message });
      if (res.ok && res.estimateId) {
        setSubmissionKey(crypto.randomUUID());
        router.push(`/estimates/${res.estimateId}`);
      }
    });
  };

  return (
    <>
      <div className={styles.pageHead}>
        <div>
          <Link href="/estimates" className={styles.kpiHint} style={{ textDecoration: 'underline' }}>
            ‹ Back to Estimator Dashboard
          </Link>
          <h1 style={{ marginTop: '4px' }}>Construction Cost Calculator</h1>
          <p className={styles.pageSub}>
            Enter only what is known. Preliminary selling estimates never alter Cash Flow balances.
          </p>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.btnOutline} onClick={loadSilangSample}>
            Load Silang 140 m² / ₱3.5M sample
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                className={styles.btnOutline}
                disabled={isPending}
                onClick={() => handleSave(false)}
              >
                {isPending ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={isPending || evaluation.needsAreaOrBudget}
                onClick={() => handleSave(true)}
              >
                {isPending ? 'Submitting…' : 'Save & Request Review'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Persistent Mobile Running Summary Bar (E18) */}
      <div className={styles.mobileSummaryBar} aria-live="polite">
        <div>
          <div style={{ fontSize: '0.72rem', color: '#dfbd77' }}>
            {formatAreaSqm(evaluation.totalAreaHundredths)} · {PACKAGE_LABELS[activeScenario.packageName]}
          </div>
          <strong style={{ fontSize: '1.15rem' }}>
            {evaluation.needsAreaOrBudget
              ? 'Needs area / budget'
              : formatPhp(evaluation.preliminaryTotalCents, { wholeOnly: true })}
          </strong>
        </div>
        {evaluation.budgetDiffCents !== null && (
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: evaluation.budgetDiffCents >= 0 ? '#86efac' : '#fca5a5' }}>
            {evaluation.budgetDiffCents >= 0
              ? `${formatPhp(evaluation.budgetDiffCents, { wholeOnly: true })} left`
              : `${formatPhp(Math.abs(evaluation.budgetDiffCents), { wholeOnly: true })} over`}
          </span>
        )}
      </div>

      {feedback && (
        <div className={feedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {feedback.message}
        </div>
      )}

      <div className={styles.splitLayout}>
        {/* LEFT COLUMN: Editable Guided Calculator */}
        <div style={{ display: 'grid', gap: '18px' }}>
          {/* Step 1: Inquiry & Location */}
          <section className={styles.panel} aria-labelledby="step1-heading">
            <div className={styles.panelHead}>
              <h2 id="step1-heading">1. Client Inquiry &amp; Location</h2>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}>
                <input
                  type="checkbox"
                  checked={isRestricted}
                  onChange={(e) => setIsRestricted(e.target.checked)}
                />
                Restricted lead (owner &amp; admin only)
              </label>
            </div>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Client Name (Optional for quick calc)
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. Mr. & Mrs. Reyes"
                />
              </label>
              <label className={styles.field}>
                Contact / Messenger / Mobile
                <input
                  value={clientContact}
                  onChange={(e) => setClientContact(e.target.value)}
                  placeholder="0917-xxx-xxxx or Messenger name"
                />
              </label>
              <label className={styles.field}>
                Project Name
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="e.g. Two-Storey Residence — Silang"
                />
              </label>
              <label className={styles.field}>
                Project Type
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value as EstimateProjectType)}
                >
                  {(Object.keys(PROJECT_TYPE_META) as EstimateProjectType[]).map((k) => (
                    <option key={k} value={k}>
                      {PROJECT_TYPE_META[k].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                City / Municipality
                <input
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  placeholder="e.g. Silang, Dasmariñas, Sta. Rosa"
                />
              </label>
              <label className={styles.field}>
                Province
                <input
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="e.g. Cavite, Laguna"
                />
              </label>
              <label className={styles.field}>
                Lot Area (m²) — Separate from floor area!
                <input
                  inputMode="decimal"
                  value={lotAreaText}
                  onChange={(e) => setLotAreaText(e.target.value)}
                  placeholder="e.g. 100"
                />
              </label>
              <label className={styles.field}>
                Client Target Budget (PHP, Optional)
                <input
                  inputMode="decimal"
                  value={clientBudgetText}
                  onChange={(e) => setClientBudgetText(e.target.value)}
                  placeholder="e.g. 3,500,000"
                />
              </label>
            </div>
            <div className={styles.fieldGrid3}>
              <label className={styles.field}>
                Area Basis / Source
                <select
                  value={areaSource}
                  onChange={(e) => setAreaSource(e.target.value as AreaSource)}
                >
                  {(Object.keys(AREA_SOURCE_LABELS) as AreaSource[]).map((k) => (
                    <option key={k} value={k}>
                      {AREA_SOURCE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                Bedrooms (Optional)
                <input
                  type="number"
                  min={0}
                  value={bedroomsText}
                  onChange={(e) => setBedroomsText(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Bathrooms (Optional)
                <input
                  type="number"
                  min={0}
                  value={bathroomsText}
                  onChange={(e) => setBathroomsText(e.target.value)}
                />
              </label>
            </div>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Linked CRM Lead Ref (Optional)
                <input
                  value={leadRef}
                  onChange={(e) => setLeadRef(e.target.value)}
                  placeholder="e.g. LEAD-2026-042"
                />
              </label>
              <label className={styles.field}>
                Client Email (Optional)
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@email.com"
                />
              </label>
            </div>
          </section>

          {/* Step 2: Scenarios & Starting Point */}
          <section className={styles.panel} aria-labelledby="step2-heading">
            <div className={styles.panelHead}>
              <h2 id="step2-heading">2. Estimation Mode &amp; Scenarios</h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={cloneAlternativeScenario}
              >
                + Clone as alternative scenario
              </button>
            </div>

            {scenarios.length > 1 && (
              <div className={styles.scenarioTabs}>
                {scenarios.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`${styles.scenarioTab} ${
                      idx === activeScenIdx ? styles.scenarioTabActive : ''
                    }`}
                    onClick={() => setActiveScenIdx(idx)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Scenario Label
                <input
                  value={activeScenario.label}
                  onChange={(e) =>
                    updateActiveScenario((s) => ({ ...s, label: e.target.value }))
                  }
                  placeholder="e.g. Standard 140 m²"
                />
              </label>
              <label className={styles.field}>
                Finish Package
                <select
                  value={activeScenario.packageName}
                  onChange={(e) =>
                    updateActiveScenario((s) => ({
                      ...s,
                      packageName: e.target.value as EstimatePackage,
                    }))
                  }
                >
                  {(Object.keys(PACKAGE_LABELS) as EstimatePackage[]).map((pkg) => (
                    <option key={pkg} value={pkg}>
                      {PACKAGE_LABELS[pkg]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={styles.modeTabs} role="group" aria-label="Starting point">
              {(
                [
                  { id: 'known_area', title: 'Known floor area', desc: 'Multiply levels × rate' },
                  { id: 'budget_first', title: 'Budget first', desc: 'Solve max m² from PHP' },
                  { id: 'lot_only', title: 'Lot size only', desc: 'Discuss footprint first' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.modeTab} ${
                    activeScenario.mode === m.id ? styles.modeTabActive : ''
                  }`}
                  onClick={() =>
                    updateActiveScenario((s) => ({
                      ...s,
                      mode: m.id,
                      areaRows: m.id === 'lot_only' ? [] : s.areaRows,
                    }))
                  }
                >
                  <strong>{m.title}</strong>
                  <span style={{ fontSize: '0.76rem' }}>{m.desc}</span>
                </button>
              ))}
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={allowSampleRates}
                onChange={(e) => setAllowSampleRates(e.target.checked)}
              />
              Allow inactive sample reference rates for quick discussion (blocked from client issue)
            </label>

            {budgetFitResult && activeScenario.mode === 'budget_first' && (
              <div className={budgetFitResult.extrasExceedBudget ? styles.statusErr : styles.statusOk}>
                {budgetFitResult.extrasExceedBudget ? (
                  <div>
                    <strong>Fixed extras exceed target budget by {formatPhp(Math.abs(budgetFitResult.remainingBudgetCents), { wholeOnly: true })}.</strong>{' '}
                    Available floor area is <strong>0 m²</strong> — adjust extras or review scope.
                  </div>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div>
                      At <strong>{formatPhp(activePrimaryRate?.rate.rate_cents ?? 0, { wholeOnly: true })}/m²</strong>
                      {fixedExtrasAndAllowancesCents > 0
                        ? ` after deducting ${formatPhp(fixedExtrasAndAllowancesCents, { wholeOnly: true })} fixed extras`
                        : ''}
                      , budget covers up to{' '}
                      <strong>{formatAreaSqm(budgetFitResult.maxAreaHundredths)}</strong>{' '}
                      (forward total: {formatPhp(budgetFitResult.forwardTotalCents)}).
                    </div>
                    <button
                      type="button"
                      className={`${styles.btnDark} ${styles.btnSmall}`}
                      onClick={applyBudgetFitToTwoFloors}
                    >
                      Apply to 2 floors
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Step 3: Building Levels & Spaces */}
          <section className={styles.panel} aria-labelledby="step3-heading">
            <div className={styles.panelHead}>
              <div>
                <h2 id="step3-heading">3. Building Levels &amp; Spaces</h2>
                <p className={styles.kpiHint}>
                  Never substitute lot area for floor area. Keep balconies, terraces, carports, and
                  roof decks explicit.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.btnPrimary} ${styles.btnSmall}`}
                onClick={() =>
                  updateActiveScenario((s) => ({
                    ...s,
                    areaRows: [
                      ...s.areaRows,
                      makeAreaRow({
                        levelLabel: `Level ${s.areaRows.length + 1}`,
                        description: `Floor ${s.areaRows.length + 1}`,
                        areaText: '50',
                      }),
                    ],
                  }))
                }
              >
                + Add floor / space
              </button>
            </div>

            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Optional Declared Total Cross-Check (m²)
                <input
                  inputMode="decimal"
                  value={declaredTotalText}
                  onChange={(e) => setDeclaredTotalText(e.target.value)}
                  placeholder="Leave blank, or enter client stated total (e.g. 140)"
                />
              </label>
              <div style={{ alignSelf: 'end', fontSize: '0.82rem', color: '#5b5a52' }}>
                {evaluation.outsideFootprintHundredths !== null && (
                  <div>
                    Lot minus ground footprint:{' '}
                    <strong>{formatAreaSqm(evaluation.outsideFootprintHundredths)}</strong>{' '}
                    <em>(arithmetic only — design team checks setbacks &amp; parking)</em>
                  </div>
                )}
              </div>
            </div>

            {activeScenario.areaRows.length === 0 ? (
              <div className={styles.statusWarn}>
                No floor areas added yet. Click <strong>+ Add floor / space</strong> (or apply a
                budget-fit layout above) to compute a construction estimate.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                {activeScenario.areaRows.map((row, idx) => {
                  const evalRow = evaluation.lines[idx];
                  const hasErr = Boolean(evalRow && evalRow.rowIssues.length > 0);
                  return (
                    <div
                      key={row.id}
                      className={`${styles.rowCard} ${hasErr ? styles.rowCardError : ''}`}
                    >
                      <div className={styles.panelHead}>
                        <strong>
                          Row {idx + 1}: {row.levelLabel || 'Floor'}{' '}
                          {evalRow && (
                            <span className={styles.kpiHint}>
                              — {formatAreaSqm(evalRow.effectiveQtyHundredths)} ·{' '}
                              {formatPhp(evalRow.lineTotalCents, { wholeOnly: true })}
                            </span>
                          )}
                        </strong>
                        <div className={styles.actions} style={{ gap: '6px' }}>
                          <button
                            type="button"
                            className={`${styles.btnOutline} ${styles.btnSmall}`}
                            onClick={() =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: [
                                  ...s.areaRows.slice(0, idx + 1),
                                  {
                                    ...row,
                                    id: crypto.randomUUID(),
                                    levelLabel: `${row.levelLabel} (Copy)`,
                                  },
                                  ...s.areaRows.slice(idx + 1),
                                ],
                              }))
                            }
                          >
                            Duplicate floor
                          </button>
                          <button
                            type="button"
                            className={`${styles.btnDanger} ${styles.btnSmall}`}
                            onClick={() =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.filter((r) => r.id !== row.id),
                              }))
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <div className={styles.fieldGrid3}>
                        <label className={styles.field}>
                          Level / Label
                          <input
                            value={row.levelLabel}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id ? { ...r, levelLabel: e.target.value } : r,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label className={styles.field}>
                          Space Type
                          <select
                            value={row.spaceType}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id
                                    ? { ...r, spaceType: e.target.value as EstimateSpaceType }
                                    : r,
                                ),
                              }))
                            }
                          >
                            {(Object.keys(SPACE_TYPE_LABELS) as EstimateSpaceType[]).map((st) => (
                              <option key={st} value={st}>
                                {SPACE_TYPE_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={styles.field}>
                          Pricing Treatment
                          <select
                            value={row.coverageState}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id
                                    ? { ...r, coverageState: e.target.value as CoverageState }
                                    : r,
                                ),
                              }))
                            }
                          >
                            <option value="priced_extra">Price separately</option>
                            <option value="included">Included in parent area (₱0 / 0 m²)</option>
                            <option value="excluded">Excluded</option>
                            <option value="needs_pricing">Needs pricing</option>
                          </select>
                        </label>
                      </div>

                      <div className={styles.fieldGrid3}>
                        <label className={styles.field}>
                          Entry Mode
                          <select
                            value={row.inputMode}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id
                                    ? { ...r, inputMode: e.target.value as 'area' | 'rect' }
                                    : r,
                                ),
                              }))
                            }
                          >
                            <option value="area">Measured Area (m²)</option>
                            <option value="rect">Rectangle (Length × Width)</option>
                          </select>
                        </label>

                        {row.inputMode === 'rect' ? (
                          <>
                            <label className={styles.field}>
                              Length (m)
                              <input
                                inputMode="decimal"
                                value={row.lengthText}
                                onChange={(e) =>
                                  updateActiveScenario((s) => ({
                                    ...s,
                                    areaRows: s.areaRows.map((r) =>
                                      r.id === row.id ? { ...r, lengthText: e.target.value } : r,
                                    ),
                                  }))
                                }
                                placeholder="e.g. 10"
                              />
                            </label>
                            <label className={styles.field}>
                              Width (m)
                              <input
                                inputMode="decimal"
                                value={row.widthText}
                                onChange={(e) =>
                                  updateActiveScenario((s) => ({
                                    ...s,
                                    areaRows: s.areaRows.map((r) =>
                                      r.id === row.id ? { ...r, widthText: e.target.value } : r,
                                    ),
                                  }))
                                }
                                placeholder="e.g. 7"
                              />
                            </label>
                          </>
                        ) : (
                          <>
                            <label className={styles.field}>
                              Area per Unit (m²)
                              <input
                                inputMode="decimal"
                                value={row.areaText}
                                onChange={(e) =>
                                  updateActiveScenario((s) => ({
                                    ...s,
                                    areaRows: s.areaRows.map((r) =>
                                      r.id === row.id ? { ...r, areaText: e.target.value } : r,
                                    ),
                                  }))
                                }
                                placeholder="e.g. 70"
                              />
                            </label>
                            <label className={styles.field}>
                              Units (e.g. 8 apartment units)
                              <input
                                type="number"
                                min={1}
                                value={row.unitCountText}
                                onChange={(e) =>
                                  updateActiveScenario((s) => ({
                                    ...s,
                                    areaRows: s.areaRows.map((r) =>
                                      r.id === row.id ? { ...r, unitCountText: e.target.value } : r,
                                    ),
                                  }))
                                }
                              />
                            </label>
                          </>
                        )}
                      </div>

                      <div className={styles.fieldGrid}>
                        <label className={styles.field}>
                          Description
                          <input
                            value={row.description}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id ? { ...r, description: e.target.value } : r,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label className={styles.field}>
                          Custom Rate Override (PHP/m², optional)
                          <input
                            inputMode="decimal"
                            value={row.customRatePhp}
                            onChange={(e) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                areaRows: s.areaRows.map((r) =>
                                  r.id === row.id ? { ...r, customRatePhp: e.target.value } : r,
                                ),
                              }))
                            }
                            placeholder="Leave blank to use Rate Library"
                          />
                        </label>
                      </div>

                      {evalRow && evalRow.rowIssues.length > 0 && (
                        <div className={styles.negative} style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                          {evalRow.rowIssues.join(' · ')}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Step 4: Scope, Extras, Allowances & Exclusions */}
          <section className={styles.panel} aria-labelledby="step4-heading">
            <div className={styles.panelHead}>
              <div>
                <h2 id="step4-heading">4. Additional Work, Allowances &amp; Exclusions</h2>
                <p className={styles.kpiHint}>
                  Click any estimator prompt below to classify it as Included, Priced extra,
                  Provisional allowance, Excluded, or Needs pricing.
                </p>
              </div>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() =>
                  updateActiveScenario((s) => ({
                    ...s,
                    extraRows: [...s.extraRows, makeExtraRow()],
                  }))
                }
              >
                + Custom scope item
              </button>
            </div>

            <div className={styles.chipRow}>
              {SCOPE_PROMPT_CHECKLIST.map((prompt) => (
                <button
                  key={prompt.key}
                  type="button"
                  className={styles.chip}
                  onClick={() =>
                    updateActiveScenario((s) => ({
                      ...s,
                      extraRows: [
                        ...s.extraRows,
                        makeExtraRow({
                          description: prompt.label,
                          coverageState: prompt.defaultState,
                          unit: prompt.defaultUnit,
                          qtyText: '1',
                        }),
                      ],
                    }))
                  }
                >
                  + {prompt.label}
                </button>
              ))}
            </div>

            {activeScenario.extraRows.length > 0 && (
              <div style={{ display: 'grid', gap: '10px' }}>
                {activeScenario.extraRows.map((ex) => (
                  <div key={ex.id} className={styles.rowCard}>
                    <div className={styles.panelHead}>
                      <strong>{ex.description || 'Scope item'}</strong>
                      <button
                        type="button"
                        className={`${styles.btnDanger} ${styles.btnSmall}`}
                        onClick={() =>
                          updateActiveScenario((s) => ({
                            ...s,
                            extraRows: s.extraRows.filter((e) => e.id !== ex.id),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                    <div className={styles.fieldGrid3}>
                      <label className={styles.field}>
                        Scope Item
                        <input
                          value={ex.description}
                          onChange={(ev) =>
                            updateActiveScenario((s) => ({
                              ...s,
                              extraRows: s.extraRows.map((row) =>
                                row.id === ex.id ? { ...row, description: ev.target.value } : row,
                              ),
                            }))
                          }
                        />
                      </label>
                      <label className={styles.field}>
                        Coverage State
                        <select
                          value={ex.coverageState}
                          onChange={(ev) =>
                            updateActiveScenario((s) => ({
                              ...s,
                              extraRows: s.extraRows.map((row) =>
                                row.id === ex.id
                                  ? { ...row, coverageState: ev.target.value as CoverageState }
                                  : row,
                              ),
                            }))
                          }
                        >
                          {(Object.keys(COVERAGE_STATE_LABELS) as CoverageState[]).map((cs) => (
                            <option key={cs} value={cs}>
                              {COVERAGE_STATE_LABELS[cs]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.field}>
                        Unit
                        <select
                          value={ex.unit}
                          onChange={(ev) =>
                            updateActiveScenario((s) => ({
                              ...s,
                              extraRows: s.extraRows.map((row) =>
                                row.id === ex.id ? { ...row, unit: ev.target.value as EstimateUnit } : row,
                              ),
                            }))
                          }
                        >
                          <option value="lot">Lot</option>
                          <option value="lm">Linear metre (m)</option>
                          <option value="sqm">Square metre (m²)</option>
                          <option value="unit">Unit</option>
                        </select>
                      </label>
                    </div>
                    {(ex.coverageState === 'priced_extra' ||
                      ex.coverageState === 'provisional_allowance') && (
                      <div className={styles.fieldGrid3}>
                        <label className={styles.field}>
                          Measured Qty
                          <input
                            inputMode="decimal"
                            value={ex.qtyText}
                            onChange={(ev) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                extraRows: s.extraRows.map((row) =>
                                  row.id === ex.id ? { ...row, qtyText: ev.target.value } : row,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label className={styles.field}>
                          Deduction (e.g. gate opening m)
                          <input
                            inputMode="decimal"
                            value={ex.deductionText}
                            onChange={(ev) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                extraRows: s.extraRows.map((row) =>
                                  row.id === ex.id ? { ...row, deductionText: ev.target.value } : row,
                                ),
                              }))
                            }
                          />
                        </label>
                        <label className={styles.field}>
                          Unit Price / Allowance (PHP)
                          <input
                            inputMode="decimal"
                            value={ex.unitPricePhp}
                            onChange={(ev) =>
                              updateActiveScenario((s) => ({
                                ...s,
                                extraRows: s.extraRows.map((row) =>
                                  row.id === ex.id ? { ...row, unitPricePhp: ev.target.value } : row,
                                ),
                              }))
                            }
                            placeholder="e.g. 140000"
                          />
                        </label>
                      </div>
                    )}
                    {ex.coverageState === 'excluded' && (
                      <label className={styles.field}>
                        Supplied / Arranged By
                        <input
                          value={ex.suppliedBy}
                          onChange={(ev) =>
                            updateActiveScenario((s) => ({
                              ...s,
                              extraRows: s.extraRows.map((row) =>
                                row.id === ex.id ? { ...row, suppliedBy: ev.target.value } : row,
                              ),
                            }))
                          }
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Step 5: Notes & Follow-Up */}
          <section className={styles.panel} aria-labelledby="step5-heading">
            <h2 id="step5-heading">5. Assumptions, Follow-Up &amp; Internal Notes</h2>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                Client-Visible Assumptions
                <textarea
                  rows={3}
                  value={assumptions}
                  onChange={(e) => setAssumptions(e.target.value)}
                />
              </label>
              <label className={styles.field}>
                Internal Notes (Hidden from Client PDF &amp; Messenger!)
                <textarea
                  rows={3}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Margin notes, site constraints, or internal questions for reviewer"
                />
              </label>
              <label className={styles.field}>
                Next Follow-Up Action
                <input value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
              </label>
              <label className={styles.field}>
                Follow-Up Due Date
                <input
                  type="date"
                  value={nextActionDue}
                  onChange={(e) => setNextActionDue(e.target.value)}
                />
              </label>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={budgetIncludesExtras}
                onChange={(e) => setBudgetIncludesExtras(e.target.checked)}
              />
              Client confirmed target budget must also include permits, fence, or gates
            </label>
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Running Estimate, Finish Comparison & Messenger Copy */}
        <aside className={styles.stickyRail} aria-label="Running estimate summary">
          <section className={`${styles.panel} ${styles.panelDark}`}>
            <div className={styles.panelHead}>
              <span className={styles.kpiLabel}>
                {evaluation.isComplete ? 'Preliminary Estimate' : 'Partial Preliminary Estimate'}
              </span>
              {evaluation.usesSampleRates && (
                <span className={`${styles.badge} ${styles.badgeAmber}`}>Sample rates</span>
              )}
            </div>

            {evaluation.needsAreaOrBudget ? (
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#dfbd77' }}>
                Enter proposed floor areas or target budget to calculate.
              </div>
            ) : (
              <>
                <strong style={{ fontSize: '2.1rem', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>
                  {formatPhp(evaluation.preliminaryTotalCents, { wholeOnly: true })}
                </strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '0.84rem', color: '#d8d6cc' }}>
                  <span>Area: <strong>{formatAreaSqm(evaluation.totalAreaHundredths)}</strong></span>
                  {evaluation.footprintHundredths > 0 && (
                    <span>Footprint: <strong>{formatAreaSqm(evaluation.footprintHundredths)}</strong></span>
                  )}
                </div>
                {evaluation.budgetStatusLabel && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: '6px',
                      background:
                        evaluation.budgetDiffCents !== null && evaluation.budgetDiffCents >= 0
                          ? 'rgba(20, 108, 67, 0.28)'
                          : 'rgba(180, 35, 24, 0.32)',
                      color:
                        evaluation.budgetDiffCents !== null && evaluation.budgetDiffCents >= 0
                          ? '#a7f3d0'
                          : '#fecaca',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  >
                    {evaluation.budgetStatusLabel}
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'grid', gap: '6px', borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '10px', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Building subtotal</span>
                <strong>{formatPhp(evaluation.buildingSubtotalCents, { wholeOnly: true })}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Priced extras</span>
                <strong>{formatPhp(evaluation.extrasSubtotalCents, { wholeOnly: true })}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Provisional allowances</span>
                <strong>{formatPhp(evaluation.allowancesSubtotalCents, { wholeOnly: true })}</strong>
              </div>
            </div>

            {budgetFitResult && !budgetFitResult.extrasExceedBudget && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '10px', fontSize: '0.82rem', color: '#dfbd77' }}>
                Max area for budget at current rate:{' '}
                <strong>{formatAreaSqm(budgetFitResult.maxAreaHundredths)}</strong>
              </div>
            )}
          </section>

          {(evaluation.warnings.length > 0 || evaluation.blockingErrors.length > 0) && (
            <section className={styles.panel}>
              <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Checks &amp; Scope Flags</h3>
              <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.82rem' }}>
                {evaluation.blockingErrors.map((err, i) => (
                  <li key={`err-${i}`} className={styles.negative}>
                    <strong>{err}</strong>
                  </li>
                ))}
                {evaluation.warnings.map((w, i) => (
                  <li key={`warn-${i}`} className={styles.warn}>
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Finish Comparison Table (Bare / Standard / Elegant — E03) */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Finish Comparison</h3>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setShowSpecs((v) => !v)}
              >
                {showSpecs ? 'Hide specs' : 'Compare specs'}
              </button>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table} style={{ minWidth: '300px' }}>
                <thead>
                  <tr>
                    <th>Finish</th>
                    <th className={styles.num}>Rate/m²</th>
                    <th className={styles.num}>Base</th>
                    <th className={styles.num}>vs Budget</th>
                  </tr>
                </thead>
                <tbody>
                  {finishComparisons.map((fc) => (
                    <tr
                      key={fc.packageName}
                      style={{
                        background:
                          fc.packageName === activeScenario.packageName ? '#faf6ea' : undefined,
                      }}
                    >
                      <td>
                        <button
                          type="button"
                          style={{ fontWeight: 700, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit' }}
                          onClick={() =>
                            updateActiveScenario((s) => ({ ...s, packageName: fc.packageName }))
                          }
                        >
                          {fc.label.replace(' Finish', '')}
                        </button>
                        {fc.isSampleRate && <div className={styles.kpiHint}>Sample</div>}
                      </td>
                      <td className={styles.num}>
                        {fc.rateCents ? formatPhp(fc.rateCents, { wholeOnly: true }) : 'Review'}
                      </td>
                      <td className={styles.num}>
                        {fc.rateCents ? (
                          <strong>{formatPhp(fc.baseBuildingCents, { wholeOnly: true })}</strong>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className={`${styles.num} ${
                          fc.budgetDiffCents === null
                            ? ''
                            : fc.budgetDiffCents >= 0
                              ? styles.positive
                              : styles.negative
                        }`}
                      >
                        {fc.budgetDiffCents === null
                          ? '—'
                          : fc.budgetDiffCents >= 0
                            ? `${formatPhp(fc.budgetDiffCents, { wholeOnly: true })} left`
                            : `${formatPhp(Math.abs(fc.budgetDiffCents), { wholeOnly: true })} over`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {showSpecs && (
              <div style={{ display: 'grid', gap: '10px', borderTop: '1px solid #eceae2', paddingTop: '10px' }}>
                {finishComparisons
                  .filter((fc) => fc.packageName === activeScenario.packageName && fc.specRows.length > 0)
                  .map((fc) => (
                    <div key={fc.packageName} style={{ display: 'grid', gap: '4px', fontSize: '0.8rem' }}>
                      <strong>{fc.label} Specification Summary</strong>
                      {fc.specRows.map((r) => (
                        <div key={r.trade}>
                          <strong>{r.trade}:</strong> {r.spec}
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
            )}
          </section>

          {/* Taglish Messenger Draft Builder (E14) */}
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Messenger Reply Draft</h3>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={async () => {
                  await navigator.clipboard.writeText(messengerPreview);
                  setCopiedMsg(true);
                  setTimeout(() => setCopiedMsg(false), 2500);
                }}
              >
                {copiedMsg ? 'Copied!' : 'Copy message'}
              </button>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
              <input
                type="checkbox"
                checked={includeBudgetInMsg}
                onChange={(e) => setIncludeBudgetInMsg(e.target.checked)}
              />
              Mention client target budget in message
            </label>
            <div className={styles.msgBox}>{messengerPreview}</div>
            <span className={styles.kpiHint}>
              Copying text never marks the estimate as sent and excludes all internal notes.
            </span>
          </section>
        </aside>
      </div>
    </>
  );
}
