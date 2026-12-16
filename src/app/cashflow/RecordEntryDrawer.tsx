'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  findPotentialDuplicates,
  formatPhp,
  parsePhpToCents,
  type AccountBalance,
  type CategoryRow,
  type OpenItemSummary,
  type PaymentMethod,
  type ProjectAccountRow,
  type ProjectRow,
  type TransactionDraftRow,
  type TransactionRow,
  type TxnStatus,
  type TxnType,
} from '@/domain/cashflow';
import {
  DOC_TYPE_LABELS,
  buildAutomaticDocumentFilename,
  suggestDocTypeForMethod,
  validateDocumentUploadBytes,
  type CashflowDocType,
} from '@/domain/cashflow-documents';
import {
  createTransactionAction,
  deleteTransactionDraftAction,
  saveTransactionDraftAction,
  type ActionResult,
} from './actions';
import styles from './cashflow.module.css';
import docStyles from './documents.module.css';

type DrawerStagedDoc = {
  localId: string;
  submissionKey: string;
  file: File;
  docType: CashflowDocType;
  docReference: string;
  status: 'ready' | 'uploading' | 'saved' | 'error';
  errorMessage?: string;
};

export type EntryDrawerPreset = {
  txnType?: TxnType;
  projectId?: string;
  accountId?: string;
  openItemId?: string;
  amountPhp?: string;
  description?: string;
  counterparty?: string;
  startStep?: 1 | 2;
};

export function RecordEntryDrawer({
  open,
  onClose,
  accounts,
  projects,
  categories,
  projectAccounts,
  openItems,
  transactions,
  drafts,
  todayIso,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  accounts: AccountBalance[];
  projects: ProjectRow[];
  categories: CategoryRow[];
  projectAccounts: ProjectAccountRow[];
  openItems: OpenItemSummary[];
  transactions: TransactionRow[];
  drafts: TransactionDraftRow[];
  todayIso: string;
  preset?: EntryDrawerPreset;
}) {
  const router = useRouter();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.is_archived), [accounts]);
  const selectableProjects = useMemo(
    () => projects.filter((p) => !p.is_archived || p.id === preset?.projectId),
    [projects, preset?.projectId],
  );
  const openItemMap = useMemo(() => new Map(openItems.map((i) => [i.id, i])), [openItems]);

  const getDefaultAccountForProject = (projId: string, type: TxnType): string => {
    const links = projectAccounts.filter((pa) => pa.project_id === projId);
    if (type === 'inflow') {
      const def = links.find((l) => l.is_default_collection);
      if (def && activeAccounts.some((a) => a.id === def.account_id)) return def.account_id;
    } else if (type === 'outflow') {
      const def = links.find((l) => l.is_default_expense);
      if (def && activeAccounts.some((a) => a.id === def.account_id)) return def.account_id;
      const siteWallet = activeAccounts.find((a) => a.dedicated_project_id === projId);
      if (siteWallet) return siteWallet.id;
    }
    if (links[0] && activeAccounts.some((a) => a.id === links[0].account_id)) {
      return links[0].account_id;
    }
    return activeAccounts[0]?.id ?? '';
  };

  const initialType: TxnType = preset?.txnType ?? 'outflow';
  const initialProject = preset?.projectId ?? selectableProjects[0]?.id ?? '';
  const initialAccount =
    preset?.accountId || getDefaultAccountForProject(initialProject, initialType);
  const initialOpenItem = preset?.openItemId ? openItemMap.get(preset.openItemId) : undefined;

  const [step, setStep] = useState<1 | 2 | 3>(preset?.startStep ?? (preset?.openItemId ? 2 : 1));
  const [txnType, setTxnType] = useState<TxnType>(initialType);
  const [projectId, setProjectId] = useState<string>(initialProject);
  const [accountId, setAccountId] = useState<string>(initialAccount);
  const [counterpartAccountId, setCounterpartAccountId] = useState<string>(
    activeAccounts.find((a) => a.id !== initialAccount)?.id ?? '',
  );
  const [categoryId, setCategoryId] = useState<string>(() => {
    const first = categories.find((c) => c.kind === (initialType === 'inflow' ? 'inflow' : 'outflow'));
    return first?.id ?? '';
  });
  const [openItemId, setOpenItemId] = useState<string>(preset?.openItemId ?? '');
  const [amount, setAmount] = useState<string>(
    preset?.amountPhp ??
      (initialOpenItem ? (initialOpenItem.remainingCents / 100).toFixed(2) : ''),
  );
  const [status, setStatus] = useState<Exclude<TxnStatus, 'void'>>('cleared');
  const [txnDate, setTxnDate] = useState<string>(todayIso);
  const [dueDate, setDueDate] = useState<string>(initialOpenItem?.due_date ?? todayIso);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [counterparty, setCounterparty] = useState<string>(
    preset?.counterparty ?? initialOpenItem?.counterparty ?? '',
  );
  const [referenceNo, setReferenceNo] = useState<string>(initialOpenItem?.reference_no ?? '');
  const [description, setDescription] = useState<string>(
    preset?.description ?? initialOpenItem?.title ?? '',
  );
  const [draftId, setDraftId] = useState<string>('');
  const [submissionKey, setSubmissionKey] = useState<string>(() => crypto.randomUUID());

  const [showReceiptField, setShowReceiptField] = useState(false);
  const [showExtraFields, setShowExtraFields] = useState(Boolean(initialOpenItem));
  const [stagedDocs, setStagedDocs] = useState<DrawerStagedDoc[]>([]);
  const [stagedFileError, setStagedFileError] = useState('');
  const [savedTxnForRetry, setSavedTxnForRetry] = useState<{ id: string; ref: string } | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const visibleCategories = categories.filter(
    (c) => c.kind === (txnType === 'inflow' ? 'inflow' : 'outflow'),
  );
  const selectedCategory =
    visibleCategories.find((c) => c.id === categoryId) ?? visibleCategories[0];
  const effectiveCategoryId = selectedCategory?.id ?? '';

  const matchingOpenItems = openItems.filter(
    (item) =>
      item.remainingCents > 0 &&
      (!projectId || item.project_id === projectId) &&
      ((txnType === 'inflow' && item.direction === 'receivable') ||
        (txnType === 'outflow' && item.direction === 'payable')),
  );

  const selectedProject = projects.find((p) => p.id === projectId);
  const selectedAccount = activeAccounts.find((a) => a.id === accountId);
  const selectedDestAccount = activeAccounts.find((a) => a.id === counterpartAccountId);
  const parsedCents = parsePhpToCents(amount, false, false);

  const duplicates =
    parsedCents !== null && accountId
      ? findPotentialDuplicates(transactions, {
          txn_type: txnType,
          amount_cents: parsedCents,
          account_id: accountId,
          project_id: txnType === 'transfer' ? null : projectId || null,
          txn_date: txnDate,
        })
      : [];

  // Balance impact preview (Mockup Page 2, Step 3)
  const afterSrcCents =
    selectedAccount && parsedCents !== null
      ? status === 'pending'
        ? selectedAccount.balanceCents
        : txnType === 'inflow'
          ? selectedAccount.balanceCents + parsedCents
          : selectedAccount.balanceCents - parsedCents
      : null;

  const afterDstCents =
    txnType === 'transfer' && selectedDestAccount && parsedCents !== null
      ? status === 'pending'
        ? selectedDestAccount.balanceCents
        : selectedDestAccount.balanceCents + parsedCents
      : null;

  function applyProjectChange(nextProjId: string) {
    setProjectId(nextProjId);
    setOpenItemId('');
    const nextAcc = getDefaultAccountForProject(nextProjId, txnType);
    if (nextAcc) setAccountId(nextAcc);
  }

  function applyTypeChange(nextType: TxnType) {
    setTxnType(nextType);
    setOpenItemId('');
    const firstCat = categories.find(
      (c) => c.kind === (nextType === 'inflow' ? 'inflow' : 'outflow'),
    );
    if (firstCat) setCategoryId(firstCat.id);
    if (projectId) {
      const nextAcc = getDefaultAccountForProject(projectId, nextType);
      if (nextAcc) setAccountId(nextAcc);
    }
  }

  function applyShortcut(kind: 'materials' | 'payroll') {
    applyTypeChange('outflow');
    const targetCat = categories.find((c) =>
      kind === 'materials' ? /materials/i.test(c.name) : /labor|payroll/i.test(c.name),
    );
    if (targetCat) setCategoryId(targetCat.id);
    setDescription(kind === 'materials' ? 'Site materials purchase' : 'Weekly site payroll');
    setStep(2);
  }

  function loadDraft(draft: TransactionDraftRow) {
    const p = draft.payload;
    if (p.txn_type === 'inflow' || p.txn_type === 'outflow' || p.txn_type === 'transfer') {
      setTxnType(p.txn_type);
    }
    if (p.project_id) setProjectId(p.project_id);
    if (p.account_id) setAccountId(p.account_id);
    if (p.category_id) setCategoryId(p.category_id);
    if (p.amount) setAmount(p.amount);
    if (p.description) setDescription(p.description);
    if (p.counterparty) setCounterparty(p.counterparty);
    if (p.reference_no) setReferenceNo(p.reference_no);
    if (p.txn_date) setTxnDate(p.txn_date);
    setDraftId(draft.id);
    setSubmissionKey(crypto.randomUUID());
    setStep(2);
  }

  function stageSelectedFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setStagedFileError('');
    const errs: string[] = [];
    const added: DrawerStagedDoc[] = [];
    const suggested = suggestDocTypeForMethod(paymentMethod, txnType);

    for (const file of Array.from(list)) {
      const check = validateDocumentUploadBytes({ contentType: file.type, byteSize: file.size });
      if (!check.ok) {
        errs.push(`${file.name}: ${check.error}`);
        continue;
      }
      added.push({
        localId: crypto.randomUUID(),
        submissionKey: crypto.randomUUID(),
        file,
        docType: suggested,
        docReference: referenceNo,
        status: 'ready',
      });
    }
    if (errs.length > 0) setStagedFileError(errs.join(' '));
    if (added.length > 0) setStagedDocs((prev) => [...prev, ...added]);
  }

  async function uploadStagedDocsForTxn(
    txnId: string,
    txnRef: string,
    docsToUpload: DrawerStagedDoc[],
  ): Promise<{ savedCount: number; failedCount: number }> {
    let savedCount = 0;
    let failedCount = 0;

    for (const item of docsToUpload) {
      if (item.status === 'saved') {
        savedCount += 1;
        continue;
      }
      setStagedDocs((prev) =>
        prev.map((row) =>
          row.localId === item.localId
            ? { ...row, status: 'uploading', errorMessage: undefined }
            : row,
        ),
      );
      const fd = new FormData();
      fd.set('file', item.file);
      fd.set('doc_type', item.docType);
      fd.set('doc_reference', item.docReference);
      fd.set('doc_date', txnDate);
      fd.set('submission_key', item.submissionKey);

      try {
        const res = await fetch(`/api/cashflow/transactions/${txnId}/documents`, {
          method: 'POST',
          body: fd,
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          failedCount += 1;
          setStagedDocs((prev) =>
            prev.map((row) =>
              row.localId === item.localId
                ? { ...row, status: 'error', errorMessage: json.error ?? 'Upload failed' }
                : row,
            ),
          );
        } else {
          savedCount += 1;
          setStagedDocs((prev) =>
            prev.map((row) =>
              row.localId === item.localId ? { ...row, status: 'saved' } : row,
            ),
          );
        }
      } catch {
        failedCount += 1;
        setStagedDocs((prev) =>
          prev.map((row) =>
            row.localId === item.localId
              ? { ...row, status: 'error', errorMessage: 'Network error — retry this file.' }
              : row,
          ),
        );
      }
    }

    if (failedCount > 0) {
      setSavedTxnForRetry({ id: txnId, ref: txnRef });
      setResult({
        ok: false,
        createdId: txnId,
        reference: txnRef,
        message: `Payment saved (${txnRef}) · ${savedCount} of ${docsToUpload.length} documents attached · Click "Retry failed uploads" below without reposting the payment.`,
      });
    } else {
      setSavedTxnForRetry(null);
      setResult({
        ok: true,
        createdId: txnId,
        reference: txnRef,
        message: `Saved · ${txnRef} · ${savedCount} document${savedCount === 1 ? '' : 's'} attached.`,
      });
    }
    router.refresh();
    return { savedCount, failedCount };
  }

  function submitEntry(addAnother: boolean) {
    setResult(null);
    // D06: If payment already saved and only failed uploads remain, retry uploads ONLY on that saved transaction!
    if (savedTxnForRetry) {
      startTransition(async () => {
        const out = await uploadStagedDocsForTxn(
          savedTxnForRetry.id,
          savedTxnForRetry.ref,
          stagedDocs,
        );
        if (out.failedCount === 0 && addAnother) {
          setAmount('');
          setReferenceNo('');
          setDescription('');
          setOpenItemId('');
          setStagedDocs([]);
          setDraftId('');
          setSubmissionKey(crypto.randomUUID());
          setStep(2);
        }
      });
      return;
    }

    if (parsedCents === null) {
      setResult({ ok: false, message: 'Enter a valid positive PHP amount.' });
      setStep(2);
      return;
    }
    const effectiveDesc =
      description.trim() ||
      (txnType === 'transfer'
        ? `Transfer to ${selectedDestAccount?.name ?? 'account'}`
        : selectedCategory?.name || 'Cash flow entry');

    const fd = new FormData();
    fd.set('txn_type', txnType);
    fd.set('status', status);
    fd.set('amount', amount);
    fd.set('txn_date', txnDate);
    if (status === 'cleared') fd.set('cleared_date', txnDate);
    if (status === 'pending' && dueDate) fd.set('due_date', dueDate);
    fd.set('account_id', accountId);
    if (txnType === 'transfer') {
      fd.set('counterpart_account_id', counterpartAccountId);
    } else {
      fd.set('project_id', projectId);
      fd.set('category_id', effectiveCategoryId);
      if (openItemId) fd.set('open_item_id', openItemId);
    }
    fd.set('payment_method', paymentMethod);
    fd.set('counterparty', counterparty);
    fd.set('reference_no', referenceNo);
    fd.set('description', effectiveDesc);
    fd.set('submission_key', submissionKey);
    if (draftId) fd.set('draft_id', draftId);

    startTransition(async () => {
      const res = await createTransactionAction({ ok: false, message: '' }, fd);
      if (!res.ok || !res.createdId) {
        setResult(res);
        return;
      }

      const txnRef = res.reference || res.createdId.slice(0, 8).toUpperCase();
      if (stagedDocs.length > 0) {
        const out = await uploadStagedDocsForTxn(res.createdId, txnRef, stagedDocs);
        if (out.failedCount > 0) return;
      } else {
        setResult(res);
      }

      if (addAnother) {
        // Retain project and wallet; clear amount, ref, staged docs, and issue a fresh submission key
        setAmount('');
        setReferenceNo('');
        setDescription('');
        setOpenItemId('');
        setStagedDocs([]);
        setSavedTxnForRetry(null);
        setDraftId('');
        setSubmissionKey(crypto.randomUUID());
        setStep(2);
      }
    });
  }

  function handleSaveDraft() {
    startTransition(async () => {
      const label =
        description.trim() ||
        `${txnType === 'outflow' ? 'Expense' : txnType === 'inflow' ? 'Collection' : 'Transfer'} ${amount || ''}`.trim();
      const res = await saveTransactionDraftAction(label, {
        txn_type: txnType,
        project_id: projectId,
        account_id: accountId,
        category_id: effectiveCategoryId,
        amount,
        description,
        counterparty,
        reference_no: referenceNo,
        txn_date: txnDate,
      });
      setResult(res);
    });
  }

  const actionTitle =
    txnType === 'outflow'
      ? 'Pay an expense'
      : txnType === 'inflow'
        ? 'Receive money'
        : 'Transfer funds';

  const statusLabels =
    txnType === 'outflow'
      ? (['Paid', 'To pay'] as const)
      : txnType === 'inflow'
        ? (['Received', 'To collect'] as const)
        : (['Transferred', 'Scheduled'] as const);

  return (
    <div
      className={styles.drawerBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-entry-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.drawer}>
        <div className={styles.panelHead}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {step > 1 && (
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                ‹ Back
              </button>
            )}
            <span className={styles.kpiHint}>
              <strong>{step} of 3</strong>
            </span>
          </div>
          <button
            type="button"
            className={`${styles.btnOutline} ${styles.btnSmall}`}
            onClick={onClose}
          >
            Cancel
          </button>
        </div>

        {result && (
          <div className={result.ok ? styles.statusOk : styles.statusErr} role="status">
            <strong>{result.message}</strong>
            {result.ok && result.reference && (
              <div style={{ marginTop: '4px', fontSize: '0.82rem' }}>
                Ref: <strong>{result.reference}</strong> ·{' '}
                <Link href="/cashflow/transactions" className="under" onClick={onClose}>
                  View in ledger
                </Link>
              </div>
            )}
          </div>
        )}

        {activeAccounts.length === 0 ? (
          <div className={styles.statusErr}>
            Add at least one bank account or site wallet in{' '}
            <Link href="/cashflow/accounts" className="under" onClick={onClose}>
              Accounts
            </Link>{' '}
            before recording entries.
          </div>
        ) : step === 1 ? (
          <>
            <div>
              <h2 id="guided-entry-title">What happened?</h2>
              <p className={styles.kpiHint} style={{ marginTop: '4px' }}>
                Choose the type of cash movement to see only the fields you need.
              </p>
            </div>

            <div style={{ display: 'grid', gap: '10px' }}>
              <button
                type="button"
                className={`${styles.actionCard} ${txnType === 'outflow' ? styles.actionCardActive : ''}`}
                onClick={() => applyTypeChange('outflow')}
              >
                <span className={styles.actionGlyph} aria-hidden="true">−</span>
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block' }}>Pay an expense</strong>
                  <span className={styles.kpiHint}>Materials, labor or supplier bills</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>

              <button
                type="button"
                className={`${styles.actionCard} ${txnType === 'inflow' ? styles.actionCardActive : ''}`}
                onClick={() => applyTypeChange('inflow')}
              >
                <span className={styles.actionGlyph} aria-hidden="true">+</span>
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block' }}>Receive money</strong>
                  <span className={styles.kpiHint}>Client payment, billing or other cash in</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>

              <button
                type="button"
                className={`${styles.actionCard} ${txnType === 'transfer' ? styles.actionCardActive : ''}`}
                onClick={() => applyTypeChange('transfer')}
              >
                <span className={styles.actionGlyph} aria-hidden="true">⇄</span>
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block' }}>Transfer funds</strong>
                  <span className={styles.kpiHint}>Move cash between company bank &amp; site wallet</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
            </div>

            <div>
              <span className={styles.kpiLabel}>Recent shortcuts</span>
              <div className={styles.shortcutChips} style={{ marginTop: '8px' }}>
                <button
                  type="button"
                  className={styles.shortcutChip}
                  onClick={() => applyShortcut('materials')}
                >
                  Site materials
                </button>
                <button
                  type="button"
                  className={styles.shortcutChip}
                  onClick={() => applyShortcut('payroll')}
                >
                  Weekly payroll
                </button>
              </div>
            </div>

            {drafts.length > 0 && (
              <div>
                <span className={styles.kpiLabel}>Saved drafts ({drafts.length})</span>
                <ul className={styles.alertList} style={{ marginTop: '8px' }}>
                  {drafts.slice(0, 4).map((d) => (
                    <li key={d.id} className={styles.alertItem}>
                      <button
                        type="button"
                        style={{ textAlign: 'left', flex: 1, fontWeight: 700, fontSize: '0.86rem' }}
                        onClick={() => loadDraft(d)}
                      >
                        {d.title}
                      </button>
                      <button
                        type="button"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteTransactionDraftAction(d.id);
                          })
                        }
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedProject && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: '#edf6f0',
                  fontSize: '0.84rem',
                  color: '#0f5132',
                }}
              >
                <strong>Opened for {selectedProject.name}</strong>
                <div>Project and default wallet are prefilled for review.</div>
              </div>
            )}

            <button
              type="button"
              className={styles.btnPrimary}
              style={{ width: '100%' }}
              onClick={() => setStep(2)}
            >
              Continue ›
            </button>
          </>
        ) : step === 2 ? (
          <>
            <h2 id="guided-entry-title">{actionTitle}</h2>

            <label className={styles.field}>
              Amount (PHP)
              <input
                type="text"
                inputMode="decimal"
                placeholder="₱0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={styles.amountHero}
                autoFocus
              />
            </label>

            {txnType !== 'transfer' && (
              <label className={styles.field}>
                Project
                <select value={projectId} onChange={(e) => applyProjectChange(e.target.value)}>
                  <option value="">General / Unassigned</option>
                  {selectableProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {txnType !== 'transfer' && matchingOpenItems.length > 0 && (
              <label className={styles.field}>
                Apply to open {txnType === 'inflow' ? 'client billing' : 'supplier bill'} (Optional)
                <select
                  value={openItemId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setOpenItemId(id);
                    const item = openItemMap.get(id);
                    if (item) {
                      setAmount((item.remainingCents / 100).toFixed(2));
                      setDescription(item.title);
                      setCounterparty(item.counterparty);
                      setReferenceNo(item.reference_no);
                    }
                  }}
                >
                  <option value="">Standalone entry (not linked to a bill)</option>
                  {matchingOpenItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} · Still due {formatPhp(item.remainingCents)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className={styles.field}>
              {txnType === 'inflow' ? 'Receive into' : txnType === 'transfer' ? 'From account' : 'Pay from'}
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} · {formatPhp(acc.balanceCents, { wholeOnly: true })}
                  </option>
                ))}
              </select>
            </label>

            {txnType === 'transfer' ? (
              <label className={styles.field}>
                Transfer to
                <select
                  value={counterpartAccountId}
                  onChange={(e) => setCounterpartAccountId(e.target.value)}
                >
                  <option value="">Choose destination account</option>
                  {activeAccounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} · {formatPhp(acc.balanceCents, { wholeOnly: true })}
                      </option>
                    ))}
                </select>
              </label>
            ) : (
              <label className={styles.field}>
                Category
                <select value={effectiveCategoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  {visibleCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className={styles.field}>
              <span>Payment status</span>
              <div className={styles.statusSegment} role="group" aria-label="Payment status">
                <button
                  type="button"
                  className={`${styles.segmentBtn} ${status === 'cleared' ? styles.segmentBtnActive : ''}`}
                  onClick={() => setStatus('cleared')}
                >
                  {statusLabels[0]}
                </button>
                <button
                  type="button"
                  className={`${styles.segmentBtn} ${status === 'pending' ? styles.segmentBtnActive : ''}`}
                  onClick={() => setStatus('pending')}
                >
                  {statusLabels[1]}
                </button>
              </div>
            </div>

            {status === 'cleared' ? (
              <label className={styles.field}>
                {txnType === 'inflow' ? 'Received on' : txnType === 'transfer' ? 'Transferred on' : 'Paid on'} (Manila date)
                <input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} />
              </label>
            ) : (
              <div className={styles.fieldGrid}>
                <label className={styles.field}>
                  Entry date
                  <input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} />
                </label>
                <label className={styles.field}>
                  Due / PDC maturity date
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </label>
              </div>
            )}

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                style={{ textAlign: 'left', fontWeight: 700, fontSize: '0.88rem', color: '#111210' }}
                onClick={() => setShowReceiptField((v) => !v)}
              >
                {showReceiptField ? '− Hide supporting documents' : '+ Attach documents'}
                {stagedDocs.length > 0
                  ? ` (${stagedDocs.length} file${stagedDocs.length === 1 ? '' : 's'})`
                  : ''}
              </button>
              {showReceiptField && (
                <div style={{ display: 'grid', gap: '10px', padding: '12px', borderRadius: '10px', background: '#faf9f5', border: '1px solid #e2e0d7' }}>
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={(ev) => {
                      stageSelectedFiles(ev.target.files);
                      ev.target.value = '';
                    }}
                  />
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    hidden
                    onChange={(ev) => {
                      stageSelectedFiles(ev.target.files);
                      ev.target.value = '';
                    }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    hidden
                    onChange={(ev) => {
                      stageSelectedFiles(ev.target.files);
                      ev.target.value = '';
                    }}
                  />
                  <div className={docStyles.captureRow}>
                    <button
                      type="button"
                      className={docStyles.captureBtn}
                      onClick={() => cameraInputRef.current?.click()}
                    >
                      Take photo
                    </button>
                    <button
                      type="button"
                      className={docStyles.captureBtn}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      Choose photos
                    </button>
                    <button
                      type="button"
                      className={docStyles.captureBtn}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Choose files
                    </button>
                  </div>
                  <span className={styles.kpiHint}>
                    JPG, PNG, WebP or PDF · Up to 5 MB per file · Attach multiple files cleanly
                  </span>
                  {stagedFileError && (
                    <div className={styles.statusErr} role="alert">
                      {stagedFileError}
                    </div>
                  )}
                  {stagedDocs.map((item, idx) => (
                    <div key={item.localId} className={docStyles.stagedItem}>
                      <div className={docStyles.stagedTop}>
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: '0.84rem' }}>{item.file.name}</strong>
                          <div className={styles.kpiHint}>
                            {Math.max(1, Math.round(item.file.size / 1024))} KB · {item.status}
                          </div>
                        </div>
                        {item.status !== 'saved' && (
                          <button
                            type="button"
                            style={{ color: '#b42318', fontWeight: 700, fontSize: '0.78rem' }}
                            onClick={() =>
                              setStagedDocs((prev) =>
                                prev.filter((row) => row.localId !== item.localId),
                              )
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className={styles.fieldGrid}>
                        <label className={styles.field}>
                          Document type
                          <select
                            value={item.docType}
                            onChange={(ev) => {
                              const val = ev.target.value as CashflowDocType;
                              setStagedDocs((prev) =>
                                prev.map((row) =>
                                  row.localId === item.localId ? { ...row, docType: val } : row,
                                ),
                              );
                            }}
                          >
                            {(Object.keys(DOC_TYPE_LABELS) as CashflowDocType[]).map((dt) => (
                              <option key={dt} value={dt}>
                                {DOC_TYPE_LABELS[dt]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={styles.field}>
                          Doc ref (Optional)
                          <input
                            value={item.docReference}
                            onChange={(ev) => {
                              const val = ev.target.value;
                              setStagedDocs((prev) =>
                                prev.map((row) =>
                                  row.localId === item.localId ? { ...row, docReference: val } : row,
                                ),
                              );
                            }}
                            placeholder="OR-2481 / BNK-5082"
                          />
                        </label>
                      </div>
                      <div className={docStyles.autoNameBox}>
                        <span className={docStyles.autoNameLabel}>Proposed automatic filename</span>
                        <span className={docStyles.autoNameVal}>
                          {buildAutomaticDocumentFilename({
                            txnDateIso: txnDate,
                            projectCode: txnType === 'transfer' ? null : selectedProject?.code,
                            entryRef: 'TX-NEW',
                            docType: item.docType,
                            sequenceNo: idx + 1,
                            contentType: item.file.type,
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                style={{ textAlign: 'left', fontWeight: 700, fontSize: '0.88rem', color: '#111210' }}
                onClick={() => setShowExtraFields((v) => !v)}
              >
                {showExtraFields
                  ? '− Hide supplier, reference & note'
                  : '+ Supplier, reference or note'}
              </button>
              {showExtraFields && (
                <div className={styles.fieldGrid}>
                  <label className={styles.field}>
                    Payment method
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    >
                      {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={styles.field}>
                    OR # / Check # / Ref
                    <input
                      type="text"
                      maxLength={80}
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                      placeholder="e.g. SI-2041"
                    />
                  </label>
                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    Supplier / Client / Payee
                    <input
                      type="text"
                      maxLength={160}
                      value={counterparty}
                      onChange={(e) => setCounterparty(e.target.value)}
                      placeholder="e.g. Wilcon Depot, Client Name"
                    />
                  </label>
                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    Description / Note
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short note about this entry"
                    />
                  </label>
                </div>
              )}
            </div>

            {duplicates.length > 0 && (
              <div className={styles.calloutGold} role="status">
                <strong>Possible duplicate entry detected</strong>
                <span>
                  A similar {formatPhp(duplicates[0].amount_cents)} entry was already recorded on{' '}
                  {duplicates[0].txn_date} ({duplicates[0].description}). You can still continue if this is a deliberate repeat purchase.
                </span>
              </div>
            )}

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                className={styles.btnPrimary}
                style={{ width: '100%' }}
                disabled={parsedCents === null}
                onClick={() => setStep(3)}
              >
                Review {txnType === 'outflow' ? 'expense' : txnType === 'inflow' ? 'collection' : 'transfer'} ›
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                style={{ width: '100%' }}
                disabled={isPending}
                onClick={handleSaveDraft}
              >
                Save as draft
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.panelHead}>
              <h2 id="guided-entry-title">
                Review {txnType === 'outflow' ? 'expense' : txnType === 'inflow' ? 'collection' : 'transfer'}
              </h2>
              <span
                className={`${styles.badge} ${
                  status === 'cleared' ? styles.badgeInflow : styles.badgePending
                }`}
              >
                {status === 'cleared' ? statusLabels[0] : statusLabels[1]}
              </span>
            </div>

            <div style={{ font: '700 2rem/1.1 var(--font-space), Arial, sans-serif', fontVariantNumeric: 'tabular-nums' }}>
              {parsedCents !== null ? formatPhp(parsedCents) : '₱0.00'}
            </div>

            <div className={styles.breakdownList}>
              {txnType !== 'transfer' && (
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Project</span>
                  <strong>{selectedProject?.name ?? 'General'}</strong>
                </div>
              )}
              <div className={styles.breakdownRow}>
                <span className={styles.kpiHint}>
                  {txnType === 'transfer' ? 'From account' : 'Account'}
                </span>
                <strong>{selectedAccount?.name ?? '—'}</strong>
              </div>
              {txnType === 'transfer' && (
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>To account</span>
                  <strong>{selectedDestAccount?.name ?? '—'}</strong>
                </div>
              )}
              {txnType !== 'transfer' && (
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Category</span>
                  <strong>{selectedCategory?.name ?? '—'}</strong>
                </div>
              )}
              {openItemId && openItemMap.get(openItemId) && (
                <div className={styles.breakdownRow}>
                  <span className={styles.kpiHint}>Applied to open item</span>
                  <strong>{openItemMap.get(openItemId)?.title}</strong>
                </div>
              )}
              <div className={styles.breakdownRow}>
                <span className={styles.kpiHint}>
                  {status === 'cleared' ? 'Cleared date' : 'Due date'}
                </span>
                <strong>{status === 'cleared' ? txnDate : dueDate}</strong>
              </div>
              <div className={styles.breakdownRow}>
                <span className={styles.kpiHint}>Supporting documents</span>
                <strong>
                  {stagedDocs.length > 0
                    ? `${stagedDocs.length} file${stagedDocs.length === 1 ? '' : 's'} staged`
                    : 'None (can add proof later)'}
                </strong>
              </div>
            </div>

            {selectedAccount && afterSrcCents !== null && (
              <div
                className={`${styles.impactBox} ${afterSrcCents < 0 ? styles.impactBoxWarn : ''}`}
              >
                <span className={styles.kpiLabel} style={{ color: afterSrcCents < 0 ? '#912018' : '#0f5132' }}>
                  {status === 'pending'
                    ? `${selectedAccount.name} stays unchanged until cleared`
                    : `${selectedAccount.name} after saving`}
                </span>
                <div className={styles.impactNumbers}>
                  {formatPhp(selectedAccount.balanceCents, { wholeOnly: true })} →{' '}
                  {formatPhp(afterSrcCents, { wholeOnly: true })}
                </div>
                {txnType === 'transfer' && selectedDestAccount && afterDstCents !== null && (
                  <span className={styles.kpiHint}>
                    {selectedDestAccount.name}: {formatPhp(selectedDestAccount.balanceCents, { wholeOnly: true })} →{' '}
                    {formatPhp(afterDstCents, { wholeOnly: true })} · Company total cash unchanged
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'grid', gap: '8px' }}>
              <button
                type="button"
                style={{ fontWeight: 700, fontSize: '0.88rem', paddingBlock: '6px' }}
                onClick={() => setStep(2)}
              >
                Edit details
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                style={{ width: '100%' }}
                disabled={isPending}
                onClick={() => submitEntry(false)}
              >
                {isPending
                  ? 'Saving…'
                  : savedTxnForRetry
                    ? 'Retry failed uploads'
                    : `Save ${txnType === 'outflow' ? 'expense' : txnType === 'inflow' ? 'collection' : 'transfer'}`}
              </button>
              <button
                type="button"
                className={styles.btnOutline}
                style={{ width: '100%' }}
                disabled={isPending}
                onClick={() => submitEntry(true)}
              >
                Save &amp; add another
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
