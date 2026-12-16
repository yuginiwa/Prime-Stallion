import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  escapeCsvCell,
  type PaymentMethod,
  type ProjectRow,
  type TransactionRow,
  type TxnType,
  type UserRole,
} from './cashflow';

// ============================================================================
// TYPES & CONTROLLED DOCUMENT VOCABULARY
// ============================================================================

export type CashflowDocType =
  | 'purchase'
  | 'invoice'
  | 'delivery'
  | 'bank'
  | 'cheque'
  | 'deposit'
  | 'ewallet'
  | 'voucher'
  | 'other'
  | 'unclassified';

export type DocStorageProvider = 'r2' | 'supabase';
export type DocUploadStatus = 'staged' | 'available' | 'failed';
export type DocReviewStatus = 'awaiting_review' | 'verified' | 'returned' | 'superseded';

export type TransactionDocumentRow = {
  id: string;
  transaction_id: string;
  sequence_no: number;
  doc_type: CashflowDocType;
  short_label: string;
  storage_provider: DocStorageProvider;
  storage_key: string;
  download_filename: string;
  original_filename: string;
  content_type: string;
  byte_size: number;
  sha256_hash: string;
  doc_date: string | null;
  doc_reference: string;
  masked_reference: string;
  notes: string;
  previous_names: string[];
  upload_status: DocUploadStatus;
  review_status: DocReviewStatus;
  is_sensitive: boolean;
  replaced_document_id: string | null;
  correction_reason: string;
  submission_key: string | null;
  uploaded_by: string | null;
  uploaded_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
};

export type TransactionProofExceptionRow = {
  id: string;
  transaction_id: string;
  reason: string;
  approved_by: string;
  approved_at: string;
};

export type DocumentPermissions = {
  canViewSensitiveDocs: boolean;
  canExportDocPacks: boolean;
};

export const DOC_TYPE_LABELS: Record<CashflowDocType, string> = {
  purchase: 'Purchase receipt',
  invoice: 'Supplier invoice',
  delivery: 'Delivery receipt',
  bank: 'Bank confirmation',
  cheque: 'Cheque copy',
  deposit: 'Deposit slip',
  ewallet: 'E-wallet receipt',
  voucher: 'Voucher / Liquidation',
  other: 'Other supporting file',
  unclassified: 'Unclassified',
};

export const DOC_TYPE_CODES: Record<CashflowDocType, string> = {
  purchase: 'PURCHASE',
  invoice: 'INVOICE',
  delivery: 'DELIVERY',
  bank: 'BANK',
  cheque: 'CHEQUE',
  deposit: 'DEPOSIT',
  ewallet: 'EWALLET',
  voucher: 'VOUCHER',
  other: 'OTHER',
  unclassified: 'UNCLASSIFIED',
};

export const SENSITIVE_DOC_TYPES = new Set<CashflowDocType>(['cheque', 'bank']);

export const MIME_TO_DOC_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function suggestDocTypeForMethod(
  paymentMethod: PaymentMethod,
  txnType: TxnType,
): CashflowDocType {
  if (paymentMethod === 'check_pdc') return 'cheque';
  if (paymentMethod === 'bank_transfer') return txnType === 'inflow' ? 'deposit' : 'bank';
  if (paymentMethod === 'gcash') return 'ewallet';
  if (txnType === 'inflow') return 'deposit';
  if (txnType === 'transfer') return 'bank';
  return 'purchase';
}

export function isSensitiveDocType(docType: CashflowDocType): boolean {
  return SENSITIVE_DOC_TYPES.has(docType);
}

// ============================================================================
// AUTOMATIC PERMANENT FILENAME GENERATOR (D01, D02, D03, D14)
// Pattern: YYYY-MM-DD_SCOPE_TRANSACTION_TYPE_SEQUENCE.ext
// ============================================================================

export function normalizeScopeCode(projectCode: string | null | undefined): string {
  const cleaned = (projectCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'COMPANY';
}

export function formatEntryRef(
  entryRef: string | null | undefined,
  txnId?: string,
): string {
  const trimmed = (entryRef ?? '').trim().toUpperCase();
  if (trimmed) return trimmed.replace(/[^A-Z0-9-]+/g, '-');
  if (txnId) return `TX-${txnId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
  return 'TX-PENDING';
}

export function buildAutomaticDocumentFilename(params: {
  txnDateIso: string; // Manila business date of transaction (D02)
  projectCode: string | null | undefined; // e.g. PS-026, PS-OVERHEAD, or null -> COMPANY
  entryRef: string | null | undefined; // e.g. TX-004812
  txnId?: string;
  docType: CashflowDocType;
  sequenceNo: number; // >= 1; continues cleanly past 99 -> 100
  contentType: string;
}): string {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(params.txnDateIso)
    ? params.txnDateIso
    : '2026-01-01';
  const scope = normalizeScopeCode(params.projectCode);
  const entry = formatEntryRef(params.entryRef, params.txnId);
  const typeCode = DOC_TYPE_CODES[params.docType] ?? 'OTHER';
  const seq = Math.max(1, Math.floor(params.sequenceNo));
  const seqStr = seq < 100 ? String(seq).padStart(2, '0') : String(seq);
  const ext = MIME_TO_DOC_EXT[params.contentType] ?? 'bin';
  return `${datePart}_${scope}_${entry}_${typeCode}_${seqStr}.${ext}`;
}

/** Mask long account/cheque digits while keeping short controlled references readable. */
export function maskSensitiveReference(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  // Mask any contiguous run of 8+ digits so full bank/cheque numbers are never shown verbatim
  return trimmed.replace(/\d{8,}/g, (match) => `${'•'.repeat(match.length - 4)}${match.slice(-4)}`);
}

// ============================================================================
// SERVER-SIDE FILE & MAGIC-BYTE VALIDATION (D08)
// ============================================================================

export function validateDocumentUploadBytes(params: {
  contentType: string;
  byteSize: number;
  bytes?: Uint8Array;
}): { ok: boolean; ext?: string; error?: string } {
  if (params.byteSize <= 0) {
    return { ok: false, error: 'Selected file is empty. Choose a valid receipt image or PDF.' };
  }
  if (params.byteSize > MAX_RECEIPT_BYTES) {
    return {
      ok: false,
      error: `File exceeds the 5 MB limit (${(params.byteSize / (1024 * 1024)).toFixed(2)} MB). Compress or retake the photo and retry.`,
    };
  }
  if (
    !ALLOWED_RECEIPT_MIMES.includes(
      params.contentType as (typeof ALLOWED_RECEIPT_MIMES)[number],
    )
  ) {
    return {
      ok: false,
      error: 'Unsupported file format. Upload a JPG, PNG, WebP photo, or PDF document.',
    };
  }

  if (params.bytes && params.bytes.length >= 4) {
    const b = params.bytes;
    const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    const isPdf = b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
    const isWebp =
      b.length >= 12 &&
      b[0] === 0x52 &&
      b[1] === 0x49 &&
      b[2] === 0x46 &&
      b[3] === 0x46 &&
      b[8] === 0x57 &&
      b[9] === 0x45 &&
      b[10] === 0x42 &&
      b[11] === 0x50;

    const match =
      (params.contentType === 'image/jpeg' && isJpeg) ||
      (params.contentType === 'image/png' && isPng) ||
      (params.contentType === 'application/pdf' && isPdf) ||
      (params.contentType === 'image/webp' && isWebp);

    if (!match) {
      return {
        ok: false,
        error: 'File content does not match its declared JPG, PNG, WebP, or PDF format.',
      };
    }
  }

  return { ok: true, ext: MIME_TO_DOC_EXT[params.contentType] };
}

// ============================================================================
// ACCESS CONTROL & SENSITIVE DOCUMENT ISOLATION (D11)
// ============================================================================

export function canUserViewDocument(
  role: UserRole,
  doc: Pick<TransactionDocumentRow, 'is_sensitive' | 'doc_type' | 'review_status'>,
  permissions?: Partial<DocumentPermissions>,
  includeSuperseded = false,
): boolean {
  if (doc.review_status === 'superseded' && !includeSuperseded && role !== 'admin') {
    return false;
  }
  if (role === 'admin' || role === 'encoder') return true;
  const sensitive = doc.is_sensitive || isSensitiveDocType(doc.doc_type);
  if (!sensitive) return true;
  return Boolean(permissions?.canViewSensitiveDocs);
}

export function canUserExportPacks(
  role: UserRole,
  permissions?: Partial<DocumentPermissions>,
): boolean {
  if (role === 'admin') return true;
  return Boolean(permissions?.canExportDocPacks);
}

// ============================================================================
// PROOF QUEUE CLASSIFICATION (D16) — Independent from Payment Clearing State
// ============================================================================

export type TransactionProofQueueState =
  | 'missing_proof'
  | 'upload_failed'
  | 'awaiting_review'
  | 'verified'
  | 'exception_approved';

export function classifyTransactionProofState(params: {
  transaction: Pick<TransactionRow, 'id' | 'status' | 'receipt_path'>;
  documents: TransactionDocumentRow[];
  exception?: TransactionProofExceptionRow | null;
}): TransactionProofQueueState {
  const activeDocs = params.documents.filter((d) => d.review_status !== 'superseded');
  if (activeDocs.some((d) => d.upload_status === 'failed')) {
    return 'upload_failed';
  }
  const availableDocs = activeDocs.filter((d) => d.upload_status === 'available');
  if (availableDocs.length === 0) {
    if (params.exception) return 'exception_approved';
    return 'missing_proof';
  }
  if (availableDocs.every((d) => d.review_status === 'verified')) {
    return 'verified';
  }
  return 'awaiting_review';
}

// ============================================================================
// SMART RECEIPT SEARCH & AMOUNT NORMALIZATION (D04, D05, D11, D14)
// ============================================================================

/** Parses amount tokens such as "18750", "18,750", "₱18,750.00" into centavos (1875000). */
export function parseAmountTokenToCents(token: string): number | null {
  const cleaned = token.replace(/[₱,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100);
}

export type TransactionWithDocumentsMatch = {
  transaction: TransactionRow;
  entryRef: string;
  projectCode: string;
  projectName: string;
  permittedDocuments: TransactionDocumentRow[];
  matchedDocumentIds: string[];
  proofState: TransactionProofQueueState;
  exception: TransactionProofExceptionRow | null;
};

export function searchTransactionsWithDocuments(params: {
  transactions: TransactionRow[];
  documents: TransactionDocumentRow[];
  exceptions: TransactionProofExceptionRow[];
  projects: ProjectRow[];
  role: UserRole;
  permissions?: Partial<DocumentPermissions>;
  query?: string;
  month?: string; // 'YYYY-MM' or 'all'
  docType?: CashflowDocType | 'all';
  projectId?: string;
  accountId?: string;
  proofQueue?: TransactionProofQueueState | 'all';
  includeVoided?: boolean;
}): {
  results: TransactionWithDocumentsMatch[];
  matchingTransactionsCount: number;
  matchingFilesCount: number;
} {
  const projectMap = new Map(params.projects.map((p) => [p.id, p]));
  const excMap = new Map(params.exceptions.map((e) => [e.transaction_id, e]));
  const docsByTxn = new Map<string, TransactionDocumentRow[]>();

  for (const doc of params.documents) {
    // D11: Enforce sensitive visibility BEFORE indexing/searching/counting!
    if (!canUserViewDocument(params.role, doc, params.permissions, false)) continue;
    const arr = docsByTxn.get(doc.transaction_id) ?? [];
    arr.push(doc);
    docsByTxn.set(doc.transaction_id, arr);
  }

  const tokens = (params.query ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const results: TransactionWithDocumentsMatch[] = [];
  let matchingFilesCount = 0;

  for (const txn of params.transactions) {
    if (!params.includeVoided && txn.status === 'void') continue;
    if (params.month && params.month !== 'all' && !txn.txn_date.startsWith(params.month)) {
      continue;
    }
    if (params.projectId && params.projectId !== 'all' && txn.project_id !== params.projectId) {
      continue;
    }
    // D14: Corporate transfer visible from BOTH source & counterpart account views!
    if (
      params.accountId &&
      params.accountId !== 'all' &&
      txn.account_id !== params.accountId &&
      txn.counterpart_account_id !== params.accountId
    ) {
      continue;
    }

    const permittedDocs = (docsByTxn.get(txn.id) ?? []).sort(
      (a, b) => a.sequence_no - b.sequence_no,
    );
    const exception = excMap.get(txn.id) ?? null;
    const proofState = classifyTransactionProofState({
      transaction: txn,
      documents: permittedDocs,
      exception,
    });

    if (params.proofQueue && params.proofQueue !== 'all' && proofState !== params.proofQueue) {
      continue;
    }

    const proj = txn.project_id ? projectMap.get(txn.project_id) : undefined;
    const projectCode = normalizeScopeCode(proj?.code);
    const projectName = proj?.name ?? 'Company Transfer / General';
    const entryRef = formatEntryRef(txn.entry_ref, txn.id);

    // Filter by document type (D05): transaction matches if it has >=1 permitted doc of that type,
    // while STILL exposing all other permitted files on the payment!
    let typeMatchedDocs = permittedDocs;
    if (params.docType && params.docType !== 'all') {
      typeMatchedDocs = permittedDocs.filter((d) => d.doc_type === params.docType);
      if (typeMatchedDocs.length === 0) continue;
    }

    // Token search across transaction + permitted docs + normalized amounts (D04)
    const txnHaystack = [
      entryRef,
      projectCode,
      projectName,
      txn.counterparty,
      txn.description,
      txn.reference_no,
      txn.txn_date,
    ]
      .join(' ')
      .toLowerCase();

    let allTokensMatch = true;
    const docHitIds = new Set<string>();

    for (const rawTok of tokens) {
      const tok = rawTok.toLowerCase();
      const amountCents = parseAmountTokenToCents(rawTok);
      const amountMatches = amountCents !== null && txn.amount_cents === amountCents;
      const txnTextMatches = txnHaystack.includes(tok);

      const matchingDocsForToken = permittedDocs.filter((d) =>
        [
          d.download_filename,
          d.doc_reference,
          d.masked_reference,
          d.short_label,
          d.notes,
          DOC_TYPE_LABELS[d.doc_type],
          ...d.previous_names,
        ]
          .join(' ')
          .toLowerCase()
          .includes(tok),
      );

      for (const hit of matchingDocsForToken) docHitIds.add(hit.id);

      if (!amountMatches && !txnTextMatches && matchingDocsForToken.length === 0) {
        allTokensMatch = false;
        break;
      }
    }

    if (!allTokensMatch) continue;

    // Highlight matched doc(s): prioritize docType filter + token-hit docs
    const matchedDocumentIds = Array.from(
      new Set([
        ...(params.docType && params.docType !== 'all' ? typeMatchedDocs.map((d) => d.id) : []),
        ...Array.from(docHitIds),
      ]),
    );

    matchingFilesCount +=
      matchedDocumentIds.length > 0 ? matchedDocumentIds.length : permittedDocs.length;

    results.push({
      transaction: txn,
      entryRef,
      projectCode,
      projectName,
      permittedDocuments: permittedDocs,
      matchedDocumentIds,
      proofState,
      exception,
    });
  }

  return {
    results,
    matchingTransactionsCount: results.length,
    matchingFilesCount,
  };
}

// ============================================================================
// MONTHLY ACCOUNTING PACK CSVs & PURE-TS ZIP ARCHIVE BUILDER (D13)
// ============================================================================

export function buildMonthlyPackCsvs(params: {
  entries: TransactionWithDocumentsMatch[];
  accountNames: Record<string, string>;
}): {
  transactionsCsv: string;
  documentsCsv: string;
  missingProofCsv: string;
} {
  // 1 row per transaction — NEVER triple-counted when 3 files exist (D13)!
  const txnHeader = [
    'Entry Ref',
    'Transaction Date',
    'Scope',
    'Project',
    'Account',
    'Type',
    'Status',
    'Counterparty',
    'Description',
    'Amount (PHP)',
    'Document Count',
    'Proof State',
  ];
  const txnRows = params.entries.map((e) =>
    [
      e.entryRef,
      e.transaction.txn_date,
      e.projectCode,
      e.projectName,
      params.accountNames[e.transaction.account_id] ?? '',
      e.transaction.txn_type,
      e.transaction.status,
      e.transaction.counterparty,
      e.transaction.description,
      (e.transaction.amount_cents / 100).toFixed(2),
      e.permittedDocuments.length,
      e.proofState,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  // 1 row per permitted file — omits transaction amount so nobody double-sums it (D13)!
  const docHeader = [
    'Entry Ref',
    'Sequence',
    'Document Type',
    'Document Date',
    'Masked Reference',
    'Review Status',
    'Relative File Path',
  ];
  const docRows: string[] = [];
  for (const e of params.entries) {
    const monthFolder = e.transaction.txn_date.slice(0, 7);
    for (const d of e.permittedDocuments) {
      docRows.push(
        [
          e.entryRef,
          d.sequence_no,
          DOC_TYPE_LABELS[d.doc_type],
          d.doc_date ?? e.transaction.txn_date,
          d.masked_reference || maskSensitiveReference(d.doc_reference),
          d.review_status,
          `${e.projectCode}/${monthFolder}/${d.download_filename}`,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  const missingHeader = [
    'Entry Ref',
    'Transaction Date',
    'Scope',
    'Counterparty',
    'Amount (PHP)',
    'Queue State',
    'Exception Reason',
  ];
  const missingRows = params.entries
    .filter((e) => e.proofState === 'missing_proof' || e.proofState === 'upload_failed')
    .map((e) =>
      [
        e.entryRef,
        e.transaction.txn_date,
        e.projectCode,
        e.transaction.counterparty,
        (e.transaction.amount_cents / 100).toFixed(2),
        e.proofState,
        e.exception?.reason ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );

  return {
    transactionsCsv: [txnHeader.map(escapeCsvCell).join(','), ...txnRows].join('\r\n'),
    documentsCsv: [docHeader.map(escapeCsvCell).join(','), ...docRows].join('\r\n'),
    missingProofCsv: [missingHeader.map(escapeCsvCell).join(','), ...missingRows].join('\r\n'),
  };
}

// Standard IEEE 802.3 CRC-32 table for pure TypeScript PKZIP generation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Zero-dependency standard PKZIP (STORE method 0) archive builder for private receipt packs (D13). */
export function buildStoreZipBuffer(
  files: Array<{ path: string; data: Uint8Array }>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path.replace(/^\/+/, ''));
    const data = file.data;
    const crc = crc32(data);

    // Local File Header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5921, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    // Central Directory Header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5921, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}
