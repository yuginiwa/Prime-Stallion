'use client';

import Link from 'next/link';
import { useActionState, useMemo, useState, useTransition } from 'react';
import {
  formatPhp,
  formatShortDate,
  type AccountRow,
  type CategoryRow,
  type ProjectRow,
  type TransactionRow,
  type UserRole,
} from '@/domain/cashflow';
import {
  DOC_TYPE_LABELS,
  canUserExportPacks,
  classifyTransactionProofState,
  searchTransactionsWithDocuments,
  type CashflowDocType,
  type DocStorageProvider,
  type DocumentPermissions,
  type TransactionDocumentRow,
  type TransactionProofExceptionRow,
  type TransactionProofQueueState,
} from '@/domain/cashflow-documents';
import { AttachDocumentsModal } from '../AttachDocumentsModal';
import {
  approveProofExceptionAction,
  reviewTransactionDocumentAction,
  type DocActionResult,
} from '../document-actions';
import styles from '../cashflow.module.css';
import docStyles from '../documents.module.css';

const initialDocResult: DocActionResult = { ok: false, message: '' };

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

function extPill(contentType: string): { label: string; className: string } {
  if (contentType === 'application/pdf') return { label: 'PDF', className: docStyles.extPdf };
  if (contentType === 'image/png') return { label: 'PNG', className: docStyles.extPng };
  if (contentType === 'image/webp') return { label: 'WEBP', className: docStyles.extPng };
  return { label: 'JPG', className: docStyles.extJpg };
}

export function ReceiptsClient({
  role,
  permissions,
  transactions,
  documents,
  proofExceptions,
  projects,
  accounts,
  categories,
  documentsSchemaReady,
  activeStorageProvider,
  initialQuery = '',
  initialMonth = 'all',
  initialDocType = 'all',
  initialQueue = 'all',
  initialProjectId = 'all',
}: {
  role: UserRole;
  permissions: DocumentPermissions;
  transactions: TransactionRow[];
  documents: TransactionDocumentRow[];
  proofExceptions: TransactionProofExceptionRow[];
  projects: ProjectRow[];
  accounts: AccountRow[];
  categories: CategoryRow[];
  documentsSchemaReady: boolean;
  activeStorageProvider: DocStorageProvider;
  initialQuery?: string;
  initialMonth?: string;
  initialDocType?: CashflowDocType | 'all';
  initialQueue?: TransactionProofQueueState | 'all';
  initialProjectId?: string;
}) {
  const canWrite = role === 'admin' || role === 'encoder';
  const isAdmin = role === 'admin';
  const canExport = canUserExportPacks(role, permissions);

  const [queryInput, setQueryInput] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [monthFilter, setMonthFilter] = useState(initialMonth);
  const [docTypeFilter, setDocTypeFilter] = useState<CashflowDocType | 'all'>(initialDocType);
  const [queueFilter, setQueueFilter] = useState<TransactionProofQueueState | 'all'>(initialQueue);
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [includeVoided, setIncludeVoided] = useState(false);

  const [attachState, setAttachState] = useState<{
    txn: TransactionRow;
    replaceDoc?: TransactionDocumentRow | null;
  } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<TransactionDocumentRow | null>(null);
  const [exceptionTxn, setExceptionTxn] = useState<TransactionRow | null>(null);
  const [actionBanner, setActionBanner] = useState('');
  const [reviewPending, startReviewTransition] = useTransition();

  const [excState, excAction, excPending] = useActionState(
    approveProofExceptionAction,
    initialDocResult,
  );

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of transactions) {
      if (t.txn_date && t.txn_date.length >= 7) set.add(t.txn_date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  // Queue counts across active non-void entries
  const queueCounts = useMemo(() => {
    const counts: Record<TransactionProofQueueState, number> = {
      missing_proof: 0,
      upload_failed: 0,
      awaiting_review: 0,
      verified: 0,
      exception_approved: 0,
    };
    const excMap = new Map(proofExceptions.map((e) => [e.transaction_id, e]));
    const docsByTxn = new Map<string, TransactionDocumentRow[]>();
    for (const d of documents) {
      const arr = docsByTxn.get(d.transaction_id) ?? [];
      arr.push(d);
      docsByTxn.set(d.transaction_id, arr);
    }
    for (const t of transactions) {
      if (t.status === 'void') continue;
      const st = classifyTransactionProofState({
        transaction: t,
        documents: docsByTxn.get(t.id) ?? [],
        exception: excMap.get(t.id) ?? null,
      });
      counts[st] += 1;
    }
    return counts;
  }, [transactions, documents, proofExceptions]);

  const searchRes = useMemo(
    () =>
      searchTransactionsWithDocuments({
        transactions,
        documents,
        exceptions: proofExceptions,
        projects,
        role,
        permissions,
        query: appliedQuery,
        month: monthFilter,
        docType: docTypeFilter,
        projectId: projectFilter,
        proofQueue: queueFilter,
        includeVoided: isAdmin && includeVoided,
      }),
    [
      transactions,
      documents,
      proofExceptions,
      projects,
      role,
      permissions,
      appliedQuery,
      monthFilter,
      docTypeFilter,
      projectFilter,
      queueFilter,
      isAdmin,
      includeVoided,
    ],
  );

  const totalDocsAttachedInResults = searchRes.results.reduce(
    (s, r) => s + r.permittedDocuments.length,
    0,
  );

  const exportMonthUrl = `/api/cashflow/document-exports?month=${encodeURIComponent(monthFilter)}&projectId=${encodeURIComponent(projectFilter)}${includeVoided && isAdmin ? '&includeVoided=1' : ''}`;

  return (
    <>
      {/* Concept 02 Header */}
      <div className={styles.pageHead}>
        <div>
          <h1>Find a receipt</h1>
          <p className={styles.pageSub}>
            Private financial documents / Search by supplier, project, amount or reference · Active
            storage:{' '}
            <strong>
              {activeStorageProvider === 'r2' ? 'Cloudflare R2 (Private)' : 'Supabase Storage (Private)'}
            </strong>
          </p>
        </div>
        <div className={styles.filters}>
          <button
            type="button"
            className={queueFilter === 'missing_proof' ? styles.btnDark : styles.btnOutline}
            onClick={() =>
              setQueueFilter((prev) => (prev === 'missing_proof' ? 'all' : 'missing_proof'))
            }
          >
            Missing proof ({queueCounts.missing_proof})
          </button>
          {canExport && (
            <a href={exportMonthUrl} className={styles.btnPrimary}>
              Export month
            </a>
          )}
        </div>
      </div>

      {!documentsSchemaReady && (
        <div className={styles.calloutGold} role="status">
          <strong>Migration 008 required:</strong> Run{' '}
          <code>supabase/migrations/008_cashflow_documents_schema.sql</code> in Supabase SQL Editor
          to enable multi-file attachments, permanent <code>TX-XXXXXX</code> references, and
          monthly ZIP accounting packs.
        </div>
      )}

      {actionBanner && (
        <div className={styles.statusOk} role="status">
          {actionBanner}
        </div>
      )}
      {excState.message && (
        <div className={excState.ok ? styles.statusOk : styles.statusErr} role="status">
          {excState.message}
        </div>
      )}

      {/* Proof Queues Strip */}
      <div className={docStyles.queueTabs} role="tablist" aria-label="Document proof queues">
        {(
          [
            ['all', `All entries (${transactions.filter((t) => t.status !== 'void').length})`],
            ['missing_proof', `Missing proof (${queueCounts.missing_proof})`],
            ['awaiting_review', `Awaiting review (${queueCounts.awaiting_review})`],
            ['verified', `Verified (${queueCounts.verified})`],
            ['upload_failed', `Upload failed (${queueCounts.upload_failed})`],
            ['exception_approved', `Exceptions (${queueCounts.exception_approved})`],
          ] as Array<[TransactionProofQueueState | 'all', string]>
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            role="tab"
            aria-selected={queueFilter === val}
            className={`${docStyles.queueTab} ${queueFilter === val ? docStyles.queueTabActive : ''}`}
            onClick={() => setQueueFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Concept 02 Search Card */}
      <form
        className={docStyles.searchCard}
        onSubmit={(ev) => {
          ev.preventDefault();
          setAppliedQuery(queryInput);
        }}
      >
        <div className={docStyles.searchBarRow}>
          <label className={styles.field}>
            Search
            <input
              type="search"
              value={queryInput}
              onChange={(ev) => {
                setQueryInput(ev.target.value);
                setAppliedQuery(ev.target.value);
              }}
              placeholder="e.g. Silang 18750, OR-2481, BNK-5082, TX-004812"
            />
          </label>

          <label className={styles.field}>
            Transaction date
            <select value={monthFilter} onChange={(ev) => setMonthFilter(ev.target.value)}>
              <option value="all">All months</option>
              {monthOptions.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            Document type
            <select
              value={docTypeFilter}
              onChange={(ev) => setDocTypeFilter(ev.target.value as CashflowDocType | 'all')}
            >
              <option value="all">All document types</option>
              {(Object.keys(DOC_TYPE_LABELS) as CashflowDocType[]).map((dt) => (
                <option key={dt} value={dt}>
                  {DOC_TYPE_LABELS[dt]}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className={styles.btnPrimary}>
            Search receipts
          </button>

          <button
            type="button"
            className={styles.btnOutline}
            onClick={() => {
              setQueryInput('');
              setAppliedQuery('');
              setMonthFilter('all');
              setDocTypeFilter('all');
              setQueueFilter('all');
              setProjectFilter('all');
            }}
          >
            Clear
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.84rem',
            color: '#5b5a52',
          }}
        >
          <span>
            <strong>
              {searchRes.matchingTransactionsCount} matching payment
              {searchRes.matchingTransactionsCount === 1 ? '' : 's'}
            </strong>{' '}
            • {searchRes.matchingFilesCount} matching file
            {searchRes.matchingFilesCount === 1 ? '' : 's'} • {totalDocsAttachedInResults} document
            {totalDocsAttachedInResults === 1 ? '' : 's'} attached across results
          </span>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <select
              aria-label="Filter by project"
              className={styles.select}
              value={projectFilter}
              onChange={(ev) => setProjectFilter(ev.target.value)}
            >
              <option value="all">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </option>
              ))}
            </select>
            {isAdmin && (
              <label style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '0.8rem' }}>
                <input
                  type="checkbox"
                  checked={includeVoided}
                  onChange={(ev) => setIncludeVoided(ev.target.checked)}
                />
                Include voided history
              </label>
            )}
          </div>
        </div>
      </form>

      {/* Concept 02 Payment Group Result Cards */}
      {searchRes.results.length === 0 ? (
        <section className={styles.panel} style={{ textAlign: 'center', padding: '28px' }}>
          <p className={styles.kpiHint}>No matching payments or supporting documents found.</p>
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {searchRes.results.slice(0, 60).map((entry) => {
            const txn = entry.transaction;
            const acc = accountMap.get(txn.account_id);
            const matchedSet = new Set(entry.matchedDocumentIds);

            return (
              <article key={txn.id} className={docStyles.receiptGroupCard}>
                <div className={docStyles.receiptGroupHead}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.1rem' }}>
                        {txn.counterparty || txn.description}
                      </strong>
                      <span
                        className={`${styles.badge} ${
                          txn.status === 'cleared'
                            ? styles.badgeCleared
                            : txn.status === 'pending'
                              ? styles.badgePending
                              : styles.badgeVoid
                        }`}
                      >
                        {txn.status}
                      </span>
                      {entry.proofState === 'missing_proof' && (
                        <span className={`${styles.badge} ${styles.badgeOutflow}`}>
                          Missing proof
                        </span>
                      )}
                      {entry.proofState === 'exception_approved' && (
                        <span className={`${styles.badge} ${styles.badgePending}`}>
                          Exception: {entry.exception?.reason}
                        </span>
                      )}
                    </div>
                    <div className={styles.kpiHint} style={{ marginTop: '4px' }}>
                      {entry.entryRef} / {entry.projectName} / {formatShortDate(txn.txn_date)}{' '}
                      {txn.txn_date.slice(0, 4)} / {acc?.name ?? 'Account'}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                      {formatPhp(txn.amount_cents)}
                    </div>
                    <Link
                      href={`/cashflow/transactions?txn=${encodeURIComponent(entry.entryRef)}`}
                      style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1d3b66' }}
                    >
                      View transaction ›
                    </Link>
                  </div>
                </div>

                {/* Supporting Documents List (Matched row highlighted green — Concept 02 / D05!) */}
                {entry.permittedDocuments.length === 0 ? (
                  <div className={styles.kpiHint} style={{ padding: '6px 0' }}>
                    No supporting files attached yet.
                    {txn.receipt_path && (
                      <>
                        {' '}
                        <a
                          href={`/api/cashflow/receipts/${txn.id}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#1d3b66', fontWeight: 700 }}
                        >
                          Open legacy receipt ↗
                        </a>
                      </>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {entry.permittedDocuments.map((doc) => {
                      const pill = extPill(doc.content_type);
                      const isMatch = matchedSet.has(doc.id);
                      return (
                        <div
                          key={doc.id}
                          className={`${docStyles.fileRow} ${isMatch ? docStyles.fileRowMatch : ''}`}
                        >
                          <span className={`${docStyles.extPill} ${pill.className}`}>
                            {pill.label}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <strong>{DOC_TYPE_LABELS[doc.doc_type]}</strong>
                              <span
                                className={`${styles.badge} ${
                                  doc.review_status === 'verified'
                                    ? styles.badgeCleared
                                    : doc.review_status === 'returned'
                                      ? styles.badgeOutflow
                                      : styles.badgePending
                                }`}
                              >
                                {doc.review_status.replace('_', ' ')}
                              </span>
                            </div>
                            <div
                              className={styles.kpiHint}
                              style={{
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                                fontSize: '0.78rem',
                                wordBreak: 'break-all',
                              }}
                            >
                              {doc.download_filename}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '0.84rem' }}>
                              {doc.masked_reference || doc.doc_reference || '—'}
                            </strong>
                            {isMatch && <span className={docStyles.matchPill}>Match</span>}
                          </div>

                          <div className={styles.filters}>
                            <button
                              type="button"
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                              onClick={() => setPreviewDoc(doc)}
                            >
                              Preview
                            </button>
                            <a
                              href={`/api/cashflow/documents/${doc.id}?mode=download`}
                              className={`${styles.btnOutline} ${styles.btnSmall}`}
                            >
                              Download
                            </a>
                            {canWrite && doc.review_status !== 'verified' && (
                              <button
                                type="button"
                                className={`${styles.btnDark} ${styles.btnSmall}`}
                                disabled={reviewPending}
                                onClick={() => {
                                  startReviewTransition(async () => {
                                    const res = await reviewTransactionDocumentAction(
                                      doc.id,
                                      'verified',
                                    );
                                    setActionBanner(res.message);
                                  });
                                }}
                              >
                                Verify
                              </button>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                className={`${styles.btnOutline} ${styles.btnSmall}`}
                                onClick={() => setAttachState({ txn, replaceDoc: doc })}
                              >
                                Replace
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Card Footer: + Add proof + Approve Exception + Download all N files */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    paddingTop: '4px',
                  }}
                >
                  <div className={styles.filters}>
                    {canWrite && (
                      <button
                        type="button"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                        onClick={() => setAttachState({ txn, replaceDoc: null })}
                      >
                        + Add proof
                      </button>
                    )}
                    {isAdmin && entry.proofState === 'missing_proof' && (
                      <button
                        type="button"
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                        onClick={() => setExceptionTxn(txn)}
                      >
                        Approve &ldquo;No receipt&rdquo; exception
                      </button>
                    )}
                  </div>

                  {entry.permittedDocuments.length > 0 && (canWrite || canExport) && (
                    <a
                      href={`/api/cashflow/document-exports?transactionId=${txn.id}`}
                      className={`${styles.btnPrimary} ${styles.btnSmall}`}
                    >
                      Download all {entry.permittedDocuments.length} file
                      {entry.permittedDocuments.length === 1 ? '' : 's'}
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Concept 01 Attach / Replace Documents Modal */}
      {attachState && (
        <AttachDocumentsModal
          open={Boolean(attachState)}
          onClose={() => setAttachState(null)}
          transaction={attachState.txn}
          projectName={
            attachState.txn.project_id
              ? projectMap.get(attachState.txn.project_id)?.name ?? 'Project'
              : 'Company Transfer / General'
          }
          projectCode={
            attachState.txn.project_id
              ? projectMap.get(attachState.txn.project_id)?.code ?? null
              : null
          }
          accountName={accountMap.get(attachState.txn.account_id)?.name ?? 'Account'}
          categoryName={
            attachState.txn.category_id
              ? categoryMap.get(attachState.txn.category_id)?.name ?? ''
              : ''
          }
          existingDocs={documents.filter((d) => d.transaction_id === attachState.txn.id)}
          replaceDoc={attachState.replaceDoc ?? null}
        />
      )}

      {/* Inline Preview Modal (Without Leaving Search Results — Concept 02 / D12!) */}
      {previewDoc && (
        <div
          className={docStyles.attachModalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-doc-title"
          onClick={(ev) => {
            if (ev.target === ev.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className={docStyles.attachModal}>
            <div className={styles.panelHead}>
              <div>
                <h2 id="preview-doc-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                  {DOC_TYPE_LABELS[previewDoc.doc_type]}
                </h2>
                <div className={styles.kpiHint}>{previewDoc.download_filename}</div>
              </div>
              <div className={styles.filters}>
                <a
                  href={`/api/cashflow/documents/${previewDoc.id}?mode=download`}
                  className={`${styles.btnPrimary} ${styles.btnSmall}`}
                >
                  Download
                </a>
                <button
                  type="button"
                  className={`${styles.btnOutline} ${styles.btnSmall}`}
                  onClick={() => setPreviewDoc(null)}
                >
                  Close
                </button>
              </div>
            </div>
            {previewDoc.content_type === 'application/pdf' ? (
              <iframe
                title={previewDoc.download_filename}
                src={`/api/cashflow/documents/${previewDoc.id}?mode=preview`}
                className={docStyles.previewFrame}
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`/api/cashflow/documents/${previewDoc.id}?mode=preview`}
                alt={previewDoc.download_filename}
                style={{
                  maxWidth: '100%',
                  maxHeight: '70vh',
                  objectFit: 'contain',
                  borderRadius: '8px',
                  marginInline: 'auto',
                  display: 'block',
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Admin Missing-Proof Exception Modal (D16) */}
      {exceptionTxn && isAdmin && (
        <div
          className={docStyles.attachModalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="exception-title"
          onClick={(ev) => {
            if (ev.target === ev.currentTarget) setExceptionTxn(null);
          }}
        >
          <div className={docStyles.attachModal} style={{ width: 'min(100%, 460px)' }}>
            <div className={styles.panelHead}>
              <h2 id="exception-title" style={{ margin: 0 }}>
                Approve missing-proof exception
              </h2>
              <button
                type="button"
                className={`${styles.btnOutline} ${styles.btnSmall}`}
                onClick={() => setExceptionTxn(null)}
              >
                Close
              </button>
            </div>
            <p className={styles.kpiHint}>
              Record why no official receipt is available for{' '}
              <strong>{formatPhp(exceptionTxn.amount_cents)}</strong> ({exceptionTxn.description}).
              This moves the entry out of Missing Proof with your Admin approval logged.
            </p>
            <form
              action={async (fd) => {
                await excAction(fd);
                setExceptionTxn(null);
              }}
              style={{ display: 'grid', gap: '12px' }}
            >
              <input type="hidden" name="transaction_id" value={exceptionTxn.id} />
              <label className={styles.field}>
                Approved exception reason
                <input
                  name="reason"
                  required
                  minLength={4}
                  maxLength={300}
                  placeholder="e.g. No receipt issued — barangay hauling tip verified by PM"
                />
              </label>
              <div className={styles.filters}>
                <button type="submit" className={styles.btnPrimary} disabled={excPending}>
                  {excPending ? 'Approving…' : 'Approve exception'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
