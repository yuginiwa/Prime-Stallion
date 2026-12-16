import { test, expect } from '@playwright/test';
import type { ProjectRow, TransactionRow } from '../src/domain/cashflow';
import {
  buildAutomaticDocumentFilename,
  buildMonthlyPackCsvs,
  buildStoreZipBuffer,
  canUserExportPacks,
  canUserViewDocument,
  classifyTransactionProofState,
  maskSensitiveReference,
  parseAmountTokenToCents,
  searchTransactionsWithDocuments,
  suggestDocTypeForMethod,
  validateDocumentUploadBytes,
  type TransactionDocumentRow,
  type TransactionProofExceptionRow,
} from '../src/domain/cashflow-documents';

// ============================================================================
// ROUTE PROTECTION & HARDENED HEADERS (/cashflow/receipts & Document APIs)
// ============================================================================

test('D11 & D12 route guard: unauthenticated requests to /cashflow/receipts and all document APIs are blocked', async ({
  page,
  request,
}) => {
  const sampleUuid = '00000000-0000-0000-0000-000000000000';

  const pageRes = await request.get('/cashflow/receipts', { maxRedirects: 0 });
  expect([302, 307, 308]).toContain(pageRes.status());
  expect(pageRes.headers()['location'] ?? '').toContain('/login?next=%2Fcashflow%2Freceipts');
  expect(pageRes.headers()['x-robots-tag'] ?? '').toContain('noindex');
  expect(pageRes.headers()['cache-control'] ?? '').toContain('no-store');
  expect(pageRes.headers()['x-frame-options'] ?? '').toBe('DENY');

  for (const apiPath of [
    `/api/cashflow/transactions/${sampleUuid}/documents`,
    `/api/cashflow/documents/${sampleUuid}?mode=preview`,
    `/api/cashflow/documents/${sampleUuid}?mode=download`,
    `/api/cashflow/document-exports?month=2026-12`,
  ]) {
    const res = await request.get(apiPath, { maxRedirects: 0 });
    expect(res.status(), apiPath).toBe(401);
  }

  await page.goto('/cashflow/receipts');
  await expect(page).toHaveURL(/\/login\?next=%2Fcashflow%2Freceipts$/);
});

// ============================================================================
// ACCEPTANCE TESTS D01–D16 (Cash Flow Receipts & Supporting Documents)
// ============================================================================

function makeSampleFixtures() {
  const project: ProjectRow = {
    id: 'proj-silang',
    code: 'PS-026',
    name: 'Silang Residence',
    portfolio_slug: null,
    client_name: 'Neri Family',
    location: 'Silang, Cavite',
    project_type: 'build',
    status: 'active',
    contract_amount_cents: 4_620_000_00,
    budget_cents: 3_700_000_00,
    retention_pct: 5,
    start_date: '2026-06-01',
    target_end_date: '2027-01-30',
  };

  const payment: TransactionRow = {
    id: 'txn-4812',
    entry_ref: 'TX-004812',
    txn_date: '2026-12-16',
    due_date: null,
    expected_date: null,
    cleared_date: '2026-12-16',
    txn_type: 'outflow',
    status: 'cleared',
    amount_cents: 1_875_000, // ₱18,750.00
    account_id: 'acc-bdo',
    counterpart_account_id: null,
    project_id: 'proj-silang',
    category_id: 'cat-mat',
    payment_method: 'check_pdc',
    reference_no: 'OR-2481',
    counterparty: 'Sample Hardware',
    description: 'Materials & Hardware',
    receipt_path: null,
    void_reason: null,
    created_by: 'user-enc',
    voided_by: null,
    voided_at: null,
    created_at: '2026-12-16T08:00:00Z',
  };

  const docs: TransactionDocumentRow[] = [
    {
      id: 'doc-1',
      transaction_id: 'txn-4812',
      sequence_no: 1,
      doc_type: 'purchase',
      short_label: 'Purchase receipt',
      storage_provider: 'r2',
      storage_key: 'transactions/txn-4812/u1.jpg',
      download_filename: '2026-12-16_PS-026_TX-004812_PURCHASE_01.jpg',
      original_filename: 'IMG_8341.jpg',
      content_type: 'image/jpeg',
      byte_size: 420_000,
      sha256_hash: 'aaa111',
      doc_date: '2026-12-16',
      doc_reference: 'OR-2481',
      masked_reference: 'OR-2481',
      notes: '',
      previous_names: [],
      upload_status: 'available',
      review_status: 'verified',
      is_sensitive: false,
      replaced_document_id: null,
      correction_reason: '',
      submission_key: 'sub-1',
      uploaded_by: 'user-enc',
      uploaded_at: '2026-12-16T08:05:00Z',
      reviewed_by: 'user-admin',
      reviewed_at: '2026-12-16T09:00:00Z',
      review_note: '',
    },
    {
      id: 'doc-2',
      transaction_id: 'txn-4812',
      sequence_no: 2,
      doc_type: 'cheque',
      short_label: 'Cheque copy',
      storage_provider: 'r2',
      storage_key: 'transactions/txn-4812/u2.pdf',
      download_filename: '2026-12-16_PS-026_TX-004812_CHEQUE_02.pdf',
      original_filename: 'scan.pdf',
      content_type: 'application/pdf',
      byte_size: 310_000,
      sha256_hash: 'bbb222',
      doc_date: '2026-12-16',
      doc_reference: 'CHQ-6732',
      masked_reference: 'CHQ-6732',
      notes: '',
      previous_names: [],
      upload_status: 'available',
      review_status: 'verified',
      is_sensitive: true,
      replaced_document_id: null,
      correction_reason: '',
      submission_key: 'sub-2',
      uploaded_by: 'user-enc',
      uploaded_at: '2026-12-16T08:06:00Z',
      reviewed_by: 'user-admin',
      reviewed_at: '2026-12-16T09:00:00Z',
      review_note: '',
    },
    {
      id: 'doc-3',
      transaction_id: 'txn-4812',
      sequence_no: 3,
      doc_type: 'bank',
      short_label: 'Bank confirmation',
      storage_provider: 'r2',
      storage_key: 'transactions/txn-4812/u3.png',
      download_filename: '2026-12-16_PS-026_TX-004812_BANK_03.png',
      original_filename: 'Screenshot.png',
      content_type: 'image/png',
      byte_size: 684_000,
      sha256_hash: 'ccc333',
      doc_date: '2026-12-23',
      doc_reference: 'BNK-5082',
      masked_reference: 'BNK-5082',
      notes: 'Cleared bank notice uploaded one week later',
      previous_names: [],
      upload_status: 'available',
      review_status: 'awaiting_review',
      is_sensitive: true,
      replaced_document_id: null,
      correction_reason: '',
      submission_key: 'sub-3',
      uploaded_by: 'user-enc',
      uploaded_at: '2026-12-23T10:15:00Z', // D02: uploaded 1 week later!
      reviewed_by: null,
      reviewed_at: null,
      review_note: '',
    },
  ];

  return { project, payment, docs };
}

test('D01, D02 & D03: automatic permanent naming uses transaction date, scope, fixed types, continues past 99, and omits sensitive PII', () => {
  expect(
    buildAutomaticDocumentFilename({
      txnDateIso: '2026-12-16',
      projectCode: 'PS-026',
      entryRef: 'TX-004812',
      docType: 'purchase',
      sequenceNo: 1,
      contentType: 'image/jpeg',
    }),
  ).toBe('2026-12-16_PS-026_TX-004812_PURCHASE_01.jpg');

  expect(
    buildAutomaticDocumentFilename({
      txnDateIso: '2026-12-16',
      projectCode: 'PS-026',
      entryRef: 'TX-004812',
      docType: 'cheque',
      sequenceNo: 2,
      contentType: 'application/pdf',
    }),
  ).toBe('2026-12-16_PS-026_TX-004812_CHEQUE_02.pdf');

  // D02: Uploaded a week later, still uses transaction Manila date 2026-12-16
  expect(
    buildAutomaticDocumentFilename({
      txnDateIso: '2026-12-16',
      projectCode: 'PS-026',
      entryRef: 'TX-004812',
      docType: 'bank',
      sequenceNo: 3,
      contentType: 'image/png',
    }),
  ).toBe('2026-12-16_PS-026_TX-004812_BANK_03.png');

  // D03: Sequence continues past 99 cleanly -> 100
  expect(
    buildAutomaticDocumentFilename({
      txnDateIso: '2026-12-16',
      projectCode: null, // unassigned corporate transfer -> COMPANY
      entryRef: 'TX-004812',
      docType: 'bank',
      sequenceNo: 100,
      contentType: 'application/pdf',
    }),
  ).toBe('2026-12-16_COMPANY_TX-004812_BANK_100.pdf');

  expect(suggestDocTypeForMethod('check_pdc', 'outflow')).toBe('cheque');
  expect(suggestDocTypeForMethod('gcash', 'outflow')).toBe('ewallet');
  expect(maskSensitiveReference('123456789012')).toBe('••••••••9012');
  expect(maskSensitiveReference('BNK-5082')).toBe('BNK-5082');
});

test('D04, D05 & D14: search by supplier, ref, 3 amount formats, cheque filter highlight, and corporate transfer visibility from both accounts', () => {
  const { project, payment, docs } = makeSampleFixtures();

  // D04: Amount token normalization across 18750, 18,750, and ₱18,750.00
  expect(parseAmountTokenToCents('18750')).toBe(1_875_000);
  expect(parseAmountTokenToCents('18,750')).toBe(1_875_000);
  expect(parseAmountTokenToCents('₱18,750.00')).toBe(1_875_000);

  for (const q of [
    'Sample Hardware',
    'BNK-5082',
    '18750',
    '18,750',
    '₱18,750.00',
    'Silang 18750',
  ]) {
    const res = searchTransactionsWithDocuments({
      transactions: [payment],
      documents: docs,
      exceptions: [],
      projects: [project],
      role: 'admin',
      query: q,
    });
    expect(res.matchingTransactionsCount, q).toBe(1);
    expect(res.results[0].entryRef, q).toBe('TX-004812');
  }

  // D05: Filter by cheque highlights cheque file while still returning all 3 permitted supporting files!
  const chequeSearch = searchTransactionsWithDocuments({
    transactions: [payment],
    documents: docs,
    exceptions: [],
    projects: [project],
    role: 'admin',
    docType: 'cheque',
  });
  expect(chequeSearch.matchingTransactionsCount).toBe(1);
  expect(chequeSearch.matchingFilesCount).toBe(1);
  expect(chequeSearch.results[0].matchedDocumentIds).toEqual(['doc-2']);
  expect(chequeSearch.results[0].permittedDocuments).toHaveLength(3);

  // D14: Corporate transfer visible from BOTH source & destination account views
  const transfer: TransactionRow = {
    ...payment,
    id: 'txn-tr-1',
    entry_ref: 'TX-004900',
    txn_type: 'transfer',
    project_id: null,
    account_id: 'acc-bdo',
    counterpart_account_id: 'acc-site-wallet',
    description: 'Fund Silang Site Wallet',
  };
  const fromSrc = searchTransactionsWithDocuments({
    transactions: [transfer],
    documents: [],
    exceptions: [],
    projects: [project],
    role: 'admin',
    accountId: 'acc-bdo',
  });
  const fromDst = searchTransactionsWithDocuments({
    transactions: [transfer],
    documents: [],
    exceptions: [],
    projects: [project],
    role: 'admin',
    accountId: 'acc-site-wallet',
  });
  expect(fromSrc.matchingTransactionsCount).toBe(1);
  expect(fromDst.matchingTransactionsCount).toBe(1);
  expect(fromSrc.results[0].projectCode).toBe('COMPANY');
});

test('D08, D09, D10, D11 & D16: magic-byte validation, PDC pending status, sensitive doc isolation, and missing-proof exception queue', () => {
  const { project, payment, docs } = makeSampleFixtures();

  // D08: Magic-byte & 5 MB size checks reject invalid/spoofed/oversized files
  expect(
    validateDocumentUploadBytes({
      contentType: 'image/jpeg',
      byteSize: 2000,
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
    }).ok,
  ).toBe(true);
  expect(
    validateDocumentUploadBytes({
      contentType: 'application/pdf',
      byteSize: 2000,
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    }).ok,
  ).toBe(true);
  // Oversized (> 5 MB)
  expect(
    validateDocumentUploadBytes({
      contentType: 'image/png',
      byteSize: 6 * 1024 * 1024,
    }).ok,
  ).toBe(false);
  // Unsupported format
  expect(
    validateDocumentUploadBytes({
      contentType: 'application/zip',
      byteSize: 1024,
    }).ok,
  ).toBe(false);
  // Spoofed MIME (PDF bytes pretending to be JPEG)
  expect(
    validateDocumentUploadBytes({
      contentType: 'image/jpeg',
      byteSize: 1024,
      bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    }).ok,
  ).toBe(false);

  // D11: Viewer without sensitive permission NEVER sees bank/cheque docs in search, counts, or direct check
  expect(
    canUserViewDocument('viewer', docs[2], { canViewSensitiveDocs: false }),
  ).toBe(false);
  expect(
    canUserViewDocument('viewer', docs[0], { canViewSensitiveDocs: false }),
  ).toBe(true);
  expect(canUserExportPacks('viewer', { canExportDocPacks: false })).toBe(false);
  expect(canUserExportPacks('admin')).toBe(true);

  const restrictedBankSearch = searchTransactionsWithDocuments({
    transactions: [payment],
    documents: docs,
    exceptions: [],
    projects: [project],
    role: 'viewer',
    permissions: { canViewSensitiveDocs: false, canExportDocPacks: false },
    query: 'BNK-5082',
  });
  expect(restrictedBankSearch.matchingTransactionsCount).toBe(0);
  expect(restrictedBankSearch.matchingFilesCount).toBe(0);

  // D09 & D16: Pending PDC stays pending; missing proof queue resolves only with proof or Admin exception
  const pendingPdc: TransactionRow = { ...payment, id: 'txn-pdc', status: 'pending' };
  expect(
    classifyTransactionProofState({ transaction: pendingPdc, documents: [], exception: null }),
  ).toBe('missing_proof');

  const exc: TransactionProofExceptionRow = {
    id: 'exc-1',
    transaction_id: 'txn-pdc',
    reason: 'No receipt issued — barangay hauling verified by PM',
    approved_by: 'user-admin',
    approved_at: '2026-12-16T12:00:00Z',
  };
  expect(
    classifyTransactionProofState({ transaction: pendingPdc, documents: [], exception: exc }),
  ).toBe('exception_approved');
  expect(pendingPdc.status).toBe('pending'); // unchanged!

  // D10: Superseded document stays hidden from ordinary viewer/encoder while accessible to Admin
  const supersededDoc: TransactionDocumentRow = { ...docs[0], review_status: 'superseded' };
  expect(canUserViewDocument('encoder', supersededDoc, {}, false)).toBe(false);
  expect(canUserViewDocument('admin', supersededDoc, {}, true)).toBe(true);
});

test('D13: monthly accounting pack ZIP exports 1 transaction row, 3 document rows, and valid PKZIP archive with zero triple counting', () => {
  const { project, payment, docs } = makeSampleFixtures();

  const search = searchTransactionsWithDocuments({
    transactions: [payment],
    documents: docs,
    exceptions: [],
    projects: [project],
    role: 'admin',
  });

  const csvs = buildMonthlyPackCsvs({
    entries: search.results,
    accountNames: { 'acc-bdo': 'BDO Corporate' },
  });

  const txnLines = csvs.transactionsCsv.split('\r\n');
  const docLines = csvs.documentsCsv.split('\r\n');

  // 1 header + 1 transaction row (NEVER triple-counted!)
  expect(txnLines).toHaveLength(2);
  expect(txnLines[1]).toContain('TX-004812');
  expect(txnLines[1]).toContain('18750.00');
  expect(txnLines[1]).toContain(',3,');

  // 1 header + 3 document rows (omits transaction amount column!)
  expect(docLines).toHaveLength(4);
  expect(docLines[0]).not.toContain('Amount');
  expect(csvs.documentsCsv).toContain('PS-026/2026-12/2026-12-16_PS-026_TX-004812_PURCHASE_01.jpg');
  expect(csvs.documentsCsv).toContain('PS-026/2026-12/2026-12-16_PS-026_TX-004812_CHEQUE_02.pdf');
  expect(csvs.documentsCsv).toContain('PS-026/2026-12/2026-12-16_PS-026_TX-004812_BANK_03.png');

  // Build actual PKZIP buffer and verify PK local header & EOCD signatures
  const enc = new TextEncoder();
  const zip = buildStoreZipBuffer([
    { path: 'transactions.csv', data: enc.encode(csvs.transactionsCsv) },
    { path: 'documents.csv', data: enc.encode(csvs.documentsCsv) },
    { path: 'PS-026/2026-12/2026-12-16_PS-026_TX-004812_BANK_03.png', data: new Uint8Array([1, 2, 3, 4]) },
  ]);
  expect(zip[0]).toBe(0x50); // 'P'
  expect(zip[1]).toBe(0x4b); // 'K'
  expect(zip[2]).toBe(0x03);
  expect(zip[3]).toBe(0x04);
  // End of Central Directory signature at end - 22
  const eocdPos = zip.length - 22;
  expect(zip[eocdPos]).toBe(0x50);
  expect(zip[eocdPos + 1]).toBe(0x4b);
  expect(zip[eocdPos + 2]).toBe(0x05);
  expect(zip[eocdPos + 3]).toBe(0x06);
});
