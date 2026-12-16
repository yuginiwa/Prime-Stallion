'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  formatPhp,
  formatShortDate,
  type TransactionRow,
} from '@/domain/cashflow';
import {
  DOC_TYPE_LABELS,
  buildAutomaticDocumentFilename,
  formatEntryRef,
  normalizeScopeCode,
  suggestDocTypeForMethod,
  validateDocumentUploadBytes,
  type CashflowDocType,
  type TransactionDocumentRow,
} from '@/domain/cashflow-documents';
import styles from './cashflow.module.css';
import docStyles from './documents.module.css';

type StagedFileItem = {
  localId: string;
  submissionKey: string;
  file: File;
  docType: CashflowDocType;
  docReference: string;
  docDate: string;
  notes: string;
  status: 'ready' | 'uploading' | 'saved' | 'error';
  errorMessage?: string;
  savedFilename?: string;
  duplicateWarning?: string | null;
};

function extBadgeClass(contentType: string): { label: string; className: string } {
  if (contentType === 'application/pdf') return { label: 'PDF', className: docStyles.extPdf };
  if (contentType === 'image/png') return { label: 'PNG', className: docStyles.extPng };
  if (contentType === 'image/webp') return { label: 'WEBP', className: docStyles.extPng };
  return { label: 'JPG', className: docStyles.extJpg };
}

export function AttachDocumentsModal({
  open,
  onClose,
  transaction,
  projectName,
  projectCode,
  accountName,
  categoryName,
  existingDocs,
  replaceDoc = null,
}: {
  open: boolean;
  onClose: () => void;
  transaction: TransactionRow;
  projectName: string;
  projectCode: string | null;
  accountName: string;
  categoryName: string;
  existingDocs: TransactionDocumentRow[];
  replaceDoc?: TransactionDocumentRow | null;
}) {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [staged, setStaged] = useState<StagedFileItem[]>([]);
  const [fileError, setFileError] = useState('');
  const [summaryBanner, setSummaryBanner] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  if (!open) return null;

  const activeExisting = existingDocs.filter((d) => d.review_status !== 'superseded');
  const maxExistingSeq = existingDocs.reduce((m, d) => Math.max(m, d.sequence_no), 0);
  const entryRef = formatEntryRef(transaction.entry_ref, transaction.id);
  const scopeCode = normalizeScopeCode(projectCode);
  const suggestedType = replaceDoc
    ? replaceDoc.doc_type
    : suggestDocTypeForMethod(transaction.payment_method, transaction.txn_type);

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setFileError('');
    const errors: string[] = [];
    const accepted: StagedFileItem[] = [];

    for (const file of Array.from(list)) {
      const check = validateDocumentUploadBytes({
        contentType: file.type,
        byteSize: file.size,
      });
      if (!check.ok) {
        errors.push(`${file.name}: ${check.error}`);
        continue;
      }
      accepted.push({
        localId: crypto.randomUUID(),
        submissionKey: crypto.randomUUID(),
        file,
        docType: suggestedType,
        docReference: '',
        docDate: transaction.txn_date,
        notes: '',
        status: 'ready',
      });
    }

    if (errors.length > 0) {
      setFileError(errors.join(' '));
    }
    if (accepted.length > 0) {
      setStaged((prev) => (replaceDoc ? [accepted[0]] : [...prev, ...accepted]));
    }
  }

  async function uploadAllPending() {
    const targets = staged.filter((s) => s.status === 'ready' || s.status === 'error');
    if (targets.length === 0) return;
    setIsUploading(true);
    setSummaryBanner('');

    let savedNow = 0;
    let failedNow = 0;
    const warnings: string[] = [];

    for (const item of targets) {
      setStaged((prev) =>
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
      fd.set('doc_date', item.docDate);
      fd.set('notes', item.notes);
      fd.set('submission_key', item.submissionKey);
      if (replaceDoc) {
        fd.set('replaced_document_id', replaceDoc.id);
        fd.set('correction_reason', correctionReason || 'Replaced blurry or incorrect file');
      }

      try {
        const res = await fetch(`/api/cashflow/transactions/${transaction.id}/documents`, {
          method: 'POST',
          body: fd,
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          downloadFilename?: string;
          duplicateWarning?: string | null;
        };

        if (!res.ok || !json.ok) {
          failedNow += 1;
          setStaged((prev) =>
            prev.map((row) =>
              row.localId === item.localId
                ? {
                    ...row,
                    status: 'error',
                    errorMessage: json.error ?? 'Upload failed — retry this file.',
                  }
                : row,
            ),
          );
        } else {
          savedNow += 1;
          if (json.duplicateWarning) warnings.push(json.duplicateWarning);
          setStaged((prev) =>
            prev.map((row) =>
              row.localId === item.localId
                ? {
                    ...row,
                    status: 'saved',
                    savedFilename: json.downloadFilename,
                    duplicateWarning: json.duplicateWarning,
                  }
                : row,
            ),
          );
        }
      } catch {
        failedNow += 1;
        setStaged((prev) =>
          prev.map((row) =>
            row.localId === item.localId
              ? { ...row, status: 'error', errorMessage: 'Network error — click Save to retry.' }
              : row,
          ),
        );
      }
    }

    setIsUploading(false);
    const totalAfter = activeExisting.length + savedNow;
    if (failedNow === 0) {
      setSummaryBanner(
        `Saved · ${entryRef} · ${totalAfter} document${totalAfter === 1 ? '' : 's'}${warnings.length > 0 ? ` (${warnings[0]})` : ''}`,
      );
    } else {
      setSummaryBanner(
        `Payment unchanged · ${savedNow} of ${targets.length} attached · Retry failed files below.`,
      );
    }
    router.refresh();
  }

  const readyOrErrorCount = staged.filter((s) => s.status === 'ready' || s.status === 'error').length;

  return (
    <div
      className={docStyles.attachModalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="attach-docs-title"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className={docStyles.attachModal}>
        {/* Concept 01 Header */}
        <div className={styles.pageHead}>
          <div>
            <h2 id="attach-docs-title" style={{ margin: 0, fontSize: '1.5rem' }}>
              {replaceDoc ? `Replace ${replaceDoc.download_filename}` : 'Attach documents'}
            </h2>
            <p className={styles.pageSub} style={{ margin: '4px 0 0' }}>
              {projectName} / {scopeCode} •{' '}
              {replaceDoc
                ? 'Original file stays preserved in authorized history'
                : 'Add proof to an existing payment'}
            </p>
          </div>
          <div className={styles.filters}>
            <button type="button" className={styles.btnOutline} onClick={onClose}>
              {summaryBanner && readyOrErrorCount === 0 ? 'Done' : 'Cancel'}
            </button>
            <button
              type="button"
              className={styles.btnPrimary}
              disabled={isUploading || readyOrErrorCount === 0}
              onClick={uploadAllPending}
            >
              {isUploading
                ? 'Saving…'
                : staged.some((s) => s.status === 'error')
                  ? 'Retry failed uploads'
                  : readyOrErrorCount > 1
                    ? `Save ${readyOrErrorCount} documents`
                    : 'Save document'}
            </button>
          </div>
        </div>

        {fileError && (
          <div className={styles.statusErr} role="alert">
            {fileError}
          </div>
        )}
        {summaryBanner && (
          <div
            className={
              staged.some((s) => s.status === 'error') ? styles.statusErr : styles.statusOk
            }
            role="status"
          >
            {summaryBanner}
          </div>
        )}

        {/* Concept 01 2-Column Body */}
        <div className={docStyles.attachGrid}>
          {/* Left Card: Read-Only Payment Details */}
          <section className={docStyles.card}>
            <div className={styles.panelHead}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Payment details</h3>
              <span
                className={`${styles.badge} ${
                  transaction.status === 'cleared'
                    ? styles.badgeCleared
                    : transaction.status === 'pending'
                      ? styles.badgePending
                      : styles.badgeVoid
                }`}
              >
                {transaction.status}
              </span>
            </div>

            <div>
              <div className={docStyles.amountHero}>{formatPhp(transaction.amount_cents)}</div>
              <div className={styles.kpiHint}>{categoryName || transaction.description}</div>
            </div>

            <div className={docStyles.detailList}>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>Entry</span>
                <strong>{entryRef}</strong>
              </div>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>
                  {transaction.txn_type === 'inflow' ? 'Received on' : 'Paid on'}
                </span>
                <strong>
                  {formatShortDate(transaction.txn_date)} {transaction.txn_date.slice(0, 4)}
                </strong>
              </div>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>
                  {transaction.txn_type === 'inflow' ? 'Client' : 'Supplier'}
                </span>
                <strong>{transaction.counterparty || '—'}</strong>
              </div>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>Method</span>
                <strong>{PAYMENT_METHOD_LABELS[transaction.payment_method]}</strong>
              </div>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>Account</span>
                <strong>{accountName}</strong>
              </div>
              <div className={docStyles.detailRow}>
                <span className={styles.kpiHint}>Files already saved</span>
                <strong>
                  {activeExisting.length} document{activeExisting.length === 1 ? '' : 's'}
                </strong>
              </div>
            </div>

            <div className={docStyles.safeBanner}>
              Adding a file keeps the payment amount, clearing status, and account balance
              unchanged.
            </div>
          </section>

          {/* Right Card: Supporting Documents Capture & Automatic Naming */}
          <section className={docStyles.card}>
            <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Supporting documents</h3>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(ev) => {
                addFiles(ev.target.files);
                ev.target.value = '';
              }}
            />
            <input
              ref={photoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple={!replaceDoc}
              hidden
              onChange={(ev) => {
                addFiles(ev.target.files);
                ev.target.value = '';
              }}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple={!replaceDoc}
              hidden
              onChange={(ev) => {
                addFiles(ev.target.files);
                ev.target.value = '';
              }}
            />

            <div className={docStyles.captureRow}>
              <button
                type="button"
                className={docStyles.captureBtn}
                onClick={() => cameraRef.current?.click()}
              >
                Take photo
              </button>
              <button
                type="button"
                className={docStyles.captureBtn}
                onClick={() => photoRef.current?.click()}
              >
                Choose photos
              </button>
              <button
                type="button"
                className={docStyles.captureBtn}
                onClick={() => fileRef.current?.click()}
              >
                Choose files
              </button>
            </div>

            <div className={styles.kpiHint}>JPG, PNG, WebP or PDF / Up to 5 MB per file</div>

            {replaceDoc && (
              <label className={styles.field}>
                Reason for replacement (logged in audit trail)
                <input
                  value={correctionReason}
                  onChange={(ev) => setCorrectionReason(ev.target.value)}
                  placeholder="e.g. Original photo was blurry / cut off receipt total"
                />
              </label>
            )}

            {/* Staged Files List with Automatic Filename Preview */}
            {staged.map((item, idx) => {
              const badge = extBadgeClass(item.file.type);
              const previewName =
                item.savedFilename ??
                buildAutomaticDocumentFilename({
                  txnDateIso: transaction.txn_date,
                  projectCode,
                  entryRef,
                  txnId: transaction.id,
                  docType: item.docType,
                  sequenceNo: maxExistingSeq + idx + 1,
                  contentType: item.file.type,
                });

              return (
                <div key={item.localId} className={docStyles.stagedItem}>
                  <div className={docStyles.stagedTop}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <span className={`${docStyles.extPill} ${badge.className}`}>
                        {badge.label}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <strong
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.file.name}
                        </strong>
                        <span className={styles.kpiHint}>
                          {Math.max(1, Math.round(item.file.size / 1024))} KB ·{' '}
                          {item.status === 'saved'
                            ? 'Attached'
                            : item.status === 'uploading'
                              ? 'Uploading…'
                              : item.status === 'error'
                                ? 'Failed — ready to retry'
                                : 'Ready to attach'}
                        </span>
                      </div>
                    </div>
                    {item.status !== 'saved' && (
                      <button
                        type="button"
                        style={{
                          color: '#b42318',
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          background: 'none',
                          border: 0,
                          cursor: 'pointer',
                        }}
                        onClick={() =>
                          setStaged((prev) => prev.filter((row) => row.localId !== item.localId))
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {item.errorMessage && (
                    <div className={styles.statusErr} role="alert">
                      {item.errorMessage}
                    </div>
                  )}
                  {item.duplicateWarning && (
                    <div className={styles.calloutGold}>{item.duplicateWarning}</div>
                  )}

                  <div className={styles.fieldGrid}>
                    <label className={styles.field}>
                      Document type
                      <select
                        disabled={item.status === 'saved'}
                        value={item.docType}
                        onChange={(ev) => {
                          const val = ev.target.value as CashflowDocType;
                          setStaged((prev) =>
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
                      Receipt / Bank / Cheque ref
                      <input
                        disabled={item.status === 'saved'}
                        value={item.docReference}
                        onChange={(ev) => {
                          const val = ev.target.value;
                          setStaged((prev) =>
                            prev.map((row) =>
                              row.localId === item.localId ? { ...row, docReference: val } : row,
                            ),
                          );
                        }}
                        placeholder="e.g. OR-2481, BNK-5082, CHQ-6732"
                      />
                    </label>
                  </div>

                  <div className={docStyles.autoNameBox}>
                    <span className={docStyles.autoNameLabel}>Automatic download name</span>
                    <span className={docStyles.autoNameVal}>{previewName}</span>
                  </div>
                </div>
              );
            })}

            {/* Already Attached List (Concept 01 Bottom Section) */}
            {activeExisting.length > 0 && (
              <div style={{ display: 'grid', gap: '8px', paddingTop: '6px', borderTop: '1px solid #eceae2' }}>
                <span className={styles.kpiHint} style={{ fontWeight: 700 }}>
                  Already attached to this payment
                </span>
                {activeExisting.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '0.86rem',
                    }}
                  >
                    <div>
                      <strong>{DOC_TYPE_LABELS[doc.doc_type]}</strong>
                      <div className={styles.kpiHint}>{doc.download_filename}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span className={styles.kpiHint}>
                        {[doc.masked_reference || doc.doc_reference, doc.content_type.split('/')[1]?.toUpperCase()]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <a
                        href={`/api/cashflow/documents/${doc.id}?mode=download`}
                        className={`${styles.btnOutline} ${styles.btnSmall}`}
                      >
                        Download
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.78rem',
            color: '#5b5a52',
            borderTop: '1px solid #e2e0d7',
            paddingTop: '10px',
          }}
        >
          <span>
            <strong>AUTOMATIC NAMING:</strong> The entry supplies the date, project, and transaction
            number. Staff only choose the document type.
          </span>
          <span>Private encrypted storage</span>
        </div>
      </div>
    </div>
  );
}
