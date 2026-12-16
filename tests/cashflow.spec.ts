import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  canClearTransaction,
  canManageAccountsOrVoid,
  canPostEntries,
  canRequestDedicatedWallet,
  checkAccountArchivable,
  checkProjectArchivable,
  computeAccountBalances,
  computeDailyForecast,
  computeDashboardMetrics,
  computeOpenItemSummaries,
  computeProjectPositions,
  escapeCsvCell,
  findPotentialDuplicates,
  formatPhp,
  getEffectiveClearedDate,
  parsePhpToCents,
  sanitizeNextPath,
  type AccountRow,
  type CategoryRow,
  type ItemSettlementRow,
  type OpenItemRow,
  type ProjectRow,
  type TransactionRow,
} from '../src/domain/cashflow';

// ============================================================================
// SHARED FIXTURE FACTORIES
// ============================================================================

function makeAccount(overrides: Partial<AccountRow> & { id: string; name: string }): AccountRow {
  return {
    account_type: 'bank',
    account_last4: null,
    opening_balance_cents: 0,
    opening_date: '2026-01-01',
    is_archived: false,
    dedicated_project_id: null,
    custodian: '',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectRow> & { id: string; name: string }): ProjectRow {
  return {
    code: 'PS-001',
    portfolio_slug: null,
    client_name: 'Client',
    location: 'Cavite',
    project_type: 'build',
    status: 'active',
    contract_amount_cents: 0,
    budget_cents: 0,
    retention_pct: 0,
    start_date: '2026-01-01',
    target_end_date: null,
    ...overrides,
  };
}

function makeTxn(
  overrides: Partial<TransactionRow> & {
    id: string;
    txn_type: TransactionRow['txn_type'];
    amount_cents: number;
    account_id: string;
  },
): TransactionRow {
  return {
    txn_date: '2026-12-16',
    due_date: null,
    expected_date: null,
    cleared_date: null,
    status: 'cleared',
    counterpart_account_id: null,
    project_id: null,
    category_id: null,
    payment_method: 'bank_transfer',
    reference_no: '',
    counterparty: '',
    description: 'Entry',
    receipt_path: null,
    void_reason: null,
    submission_key: null,
    replaces_transaction_id: null,
    is_capital_or_financing: false,
    created_by: 'user-1',
    voided_by: null,
    voided_at: null,
    created_at: '2026-12-16T00:00:00Z',
    ...overrides,
  };
}

function makeOpenItem(
  overrides: Partial<OpenItemRow> & {
    id: string;
    project_id: string;
    direction: OpenItemRow['direction'];
    gross_amount_cents: number;
    due_date: string;
  },
): OpenItemRow {
  return {
    item_kind: overrides.direction === 'receivable' ? 'billing' : 'supplier_bill',
    title: 'Scheduled Item',
    counterparty: 'Counterparty',
    reference_no: '',
    retention_withheld_cents: 0,
    retention_released_cents: 0,
    expected_date: null,
    is_cancelled: false,
    notes: '',
    created_by: 'user-1',
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

// ============================================================================
// ROUTE ISOLATION, AUTH PROTECTION & ACCESSIBILITY
// ============================================================================

test('login, portal, cashflow, estimates, quotations, pm, quantities, procurement, inventory, attendance, payroll, me, daily-reports, after-sales, service, client, and admin routes are never linked in public navigation, footer, sitemap, or robots.txt', async ({
  page,
  request,
}) => {
  for (const route of ['/', '/about', '/services', '/projects', '/contact']) {
    await page.goto(route);
    const badLinks = await page
      .locator(
        'a[href*="/login"], a[href*="/portal"], a[href*="/cashflow"], a[href*="/estimates"], a[href*="/quotations"], a[href*="/pm"], a[href*="/quantities"], a[href*="/procurement"], a[href*="/inventory"], a[href*="/attendance"], a[href*="/payroll"], a[href*="/me/"], a[href*="/daily-reports"], a[href*="/after-sales"], a[href*="/service/"], a[href*="/client"], a[href*="/admin/"]',
      )
      .count();
    expect(badLinks, route).toBe(0);
  }

  const robots = await request.get('/robots.txt');
  const robotsText = await robots.text();
  expect(robotsText).not.toMatch(/\/login|\/portal|\/cashflow|\/estimates|\/quotations|\/pm|\/quantities|\/procurement|\/inventory|\/attendance|\/payroll|\/me\/|\/daily-reports|\/after-sales|\/service\/|\/client|\/admin\//i);

  const sitemap = await request.get('/sitemap.xml');
  const sitemapText = await sitemap.text();
  expect(sitemapText).not.toMatch(/\/login|\/portal|\/cashflow|\/estimates|\/quotations|\/pm|\/quantities|\/procurement|\/inventory|\/attendance|\/payroll|\/me\/|\/daily-reports|\/after-sales|\/service\/|\/client|\/admin\//i);
});

test('unauthenticated requests to all /cashflow routes (including v2 project wizard & workspace) and APIs are blocked', async ({
  page,
  request,
}) => {
  for (const protectedRoute of [
    '/cashflow',
    '/cashflow/transactions',
    '/cashflow/projects',
    '/cashflow/projects/new',
    '/cashflow/projects/00000000-0000-0000-0000-000000000000',
    '/cashflow/accounts',
    '/cashflow/reports',
    '/cashflow/security',
    '/cashflow/admin',
  ]) {
    const res = await request.get(protectedRoute, { maxRedirects: 0 });
    expect([302, 307, 308], protectedRoute).toContain(res.status());
    const location = res.headers()['location'] ?? '';
    expect(location, protectedRoute).toContain('/login?next=');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options'] ?? '').toBe('DENY');
    expect(res.headers()['referrer-policy'] ?? '').toBe('no-referrer');
  }

  // Protected API routes return 401 JSON when unauthenticated
  const exportRes = await request.get('/api/cashflow/export?scope=cleared', { maxRedirects: 0 });
  expect(exportRes.status()).toBe(401);

  const receiptRes = await request.get(
    '/api/cashflow/receipts/00000000-0000-0000-0000-000000000000',
    { maxRedirects: 0 },
  );
  expect(receiptRes.status()).toBe(401);

  // Browser navigation to /cashflow lands cleanly on /login
  await page.goto('/cashflow');
  await expect(page).toHaveURL(/\/login\?next=%2Fcashflow$/);
});

test('hidden /login rejects open redirects, hides public chrome, fits 320px, and passes WCAG A/AA', async ({
  page,
}) => {
  await page.goto('/login?next=https://evil.example/steal');
  await expect(page.locator('input[name="next"]')).toHaveValue('/portal');

  await page.goto('/login?next=//evil.example/cashflow');
  await expect(page.locator('input[name="next"]')).toHaveValue('/portal');

  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in to Prime Stallion' })).toBeVisible();
  await expect(page.locator('header#header')).toHaveCount(0);
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(page.getByText(/Public registration is disabled/i)).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  // Show/hide password toggle works
  const pwInput = page.getByLabel('Password', { exact: true });
  await expect(pwInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(pwInput).toHaveAttribute('type', 'text');

  // Zero horizontal overflow at 320px
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // WCAG 2.1 A/AA automated scan
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(scan.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }))).toEqual(
    [],
  );
});

// ============================================================================
// CORE INTEGER-CENTAVO & SECURITY SANITIZERS
// ============================================================================

test('centavo parser, formatter, redirect sanitizer, and CSV formula neutralizer work strictly', () => {
  expect(parsePhpToCents('125,450.50')).toBe(12_545_050);
  expect(parsePhpToCents('₱0.00', true)).toBe(0);
  expect(parsePhpToCents('0', false)).toBeNull();
  expect(parsePhpToCents('-500', false, false)).toBeNull();
  expect(parsePhpToCents('-500.25', true, true)).toBe(-50_025);
  expect(formatPhp(12_545_050)).toBe('₱125,450.50');
  expect(formatPhp(-50_025)).toBe('−₱500.25');

  expect(sanitizeNextPath('/portal')).toBe('/portal');
  expect(sanitizeNextPath('/cashflow/transactions')).toBe('/cashflow/transactions');
  expect(sanitizeNextPath('/cashflow/projects/new')).toBe('/cashflow/projects/new');
  expect(sanitizeNextPath('/estimates/new')).toBe('/estimates/new');
  expect(sanitizeNextPath('/quotations/new')).toBe('/quotations/new');
  expect(sanitizeNextPath('/pm/new')).toBe('/pm/new');
  expect(sanitizeNextPath('/quantities/new')).toBe('/quantities/new');
  expect(sanitizeNextPath('/procurement/receiving')).toBe('/procurement/receiving');
  expect(sanitizeNextPath('https://evil.com')).toBe('/portal');
  expect(sanitizeNextPath('//evil.com/cashflow')).toBe('/portal');
  expect(sanitizeNextPath('/about')).toBe('/portal');

  expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
  expect(escapeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
  expect(escapeCsvCell('Cement, 40 bags')).toBe('"Cement, 40 bags"');
});

// ============================================================================
// ACCEPTANCE TESTS A01–A14 (Developer Checklist Section 6)
// ============================================================================

test('A01 & A02: 7-day daily forecast shortfall detection and overdue receivable rescheduling', () => {
  const bank = makeAccount({
    id: 'acc-bank',
    name: 'BDO Company',
    opening_balance_cents: 280_000_00,
    opening_date: '2026-12-01',
  });

  const baseItems: OpenItemRow[] = [
    makeOpenItem({
      id: 'item-pay-1',
      project_id: 'proj-1',
      direction: 'payable',
      title: 'Silang Materials',
      gross_amount_cents: 95_000_00,
      due_date: '2026-12-17',
    }),
    makeOpenItem({
      id: 'item-pay-2',
      project_id: 'proj-1',
      direction: 'payable',
      title: 'Payroll batch',
      item_kind: 'payroll',
      gross_amount_cents: 210_000_00,
      due_date: '2026-12-18',
    }),
    makeOpenItem({
      id: 'item-col-1',
      project_id: 'proj-1',
      direction: 'receivable',
      title: 'Progress billing #3',
      gross_amount_cents: 150_000_00,
      due_date: '2026-12-21',
    }),
  ];

  // A01: 16 Dec start ₱280k -> 17 Dec -₱95k (₱185k) -> 18 Dec -₱210k (-₱25k) -> 21 Dec +₱150k (₱125k) -> 22 Dec ₱125k
  const fA01 = computeDailyForecast({
    accounts: [bank],
    transactions: [],
    openItems: baseItems,
    todayIso: '2026-12-16',
    horizonDays: 7,
  });

  expect(fA01.startingCashCents).toBe(280_000_00);
  expect(fA01.days).toHaveLength(7);
  expect(fA01.startDate).toBe('2026-12-16');
  expect(fA01.endDate).toBe('2026-12-22');
  expect(fA01.firstShortfallDay?.date).toBe('2026-12-18');
  expect(fA01.lowestPoint.closingCents).toBe(-25_000_00);
  expect(fA01.shortfallGapCents).toBe(25_000_00);
  expect(fA01.days.find((d) => d.date === '2026-12-18')?.closingCents).toBe(-25_000_00);
  expect(fA01.days.find((d) => d.date === '2026-12-19')?.closingCents).toBe(-25_000_00);
  expect(fA01.days.find((d) => d.date === '2026-12-20')?.closingCents).toBe(-25_000_00);
  expect(fA01.closingCashCents).toBe(125_000_00);
  expect(fA01.nextCollectionAfterShortfall?.date).toBe('2026-12-21');
  expect(fA01.nextCollectionAfterShortfall?.daysLater).toBe(3);

  // A02: Add overdue ₱80k receivable with NO revised expected_date -> excluded from base forecast, flagged separately
  const overdueBilling = makeOpenItem({
    id: 'item-overdue',
    project_id: 'proj-1',
    direction: 'receivable',
    title: 'Overdue Client Billing #2',
    gross_amount_cents: 80_000_00,
    due_date: '2026-12-10',
    expected_date: null,
  });

  const fA02Before = computeDailyForecast({
    accounts: [bank],
    transactions: [],
    openItems: [...baseItems, overdueBilling],
    todayIso: '2026-12-16',
    horizonDays: 7,
  });

  expect(fA02Before.closingCashCents).toBe(125_000_00);
  expect(fA02Before.overdueReceivables).toHaveLength(1);
  expect(fA02Before.overdueReceivables[0].amountCents).toBe(80_000_00);
  expect(fA02Before.overdueReceivables[0].dueDate).toBe('2026-12-10');

  // Reschedule expected_date to 2026-12-22 -> closing cash becomes ₱205,000 while contractual due_date remains 2026-12-10
  const rescheduledBilling: OpenItemRow = {
    ...overdueBilling,
    expected_date: '2026-12-22',
  };

  const fA02After = computeDailyForecast({
    accounts: [bank],
    transactions: [],
    openItems: [...baseItems, rescheduledBilling],
    todayIso: '2026-12-16',
    horizonDays: 7,
  });

  expect(fA02After.closingCashCents).toBe(205_000_00);
  expect(fA02After.overdueReceivables).toHaveLength(0);
  expect(rescheduledBilling.due_date).toBe('2026-12-10');
});

test('A03 & A04: shared bank transfer into dedicated site wallet and pending-to-cleared expense', () => {
  const bank = makeAccount({
    id: 'acc-bank',
    name: 'BDO Company',
    opening_balance_cents: 100_000_00,
  });
  const siteWallet = makeAccount({
    id: 'acc-wallet',
    name: 'Tagaytay Site Cash',
    account_type: 'cash',
    opening_balance_cents: 0,
    dedicated_project_id: 'proj-a',
    custodian: 'Engr. Marco',
  });
  const projA = makeProject({ id: 'proj-a', code: 'PS-A', name: 'Project A' });
  const projB = makeProject({ id: 'proj-b', code: 'PS-B', name: 'Project B' });

  // A03: Transfer ₱25,000 from shared ₱100k bank to empty site wallet
  const transferTxn = makeTxn({
    id: 'txn-tr',
    txn_type: 'transfer',
    status: 'cleared',
    amount_cents: 25_000_00,
    account_id: 'acc-bank',
    counterpart_account_id: 'acc-wallet',
    description: 'Fund Tagaytay Site Cash',
  });

  const balA03 = computeAccountBalances([bank, siteWallet], [transferTxn], '2026-12-16');
  expect(balA03[0].balanceCents).toBe(75_000_00);
  expect(balA03[1].balanceCents).toBe(25_000_00);
  const companyTotal = balA03.reduce((s, a) => s + a.balanceCents, 0);
  expect(companyTotal).toBe(100_000_00);

  const posA03 = computeProjectPositions([projA, projB], [transferTxn], {
    accounts: [bank, siteWallet],
  });
  // No project expense, and shared bank is never counted as Project B's site cash!
  expect(posA03[0].spentCents).toBe(0);
  expect(posA03[0].siteCashCents).toBe(25_000_00);
  expect(posA03[1].spentCents).toBe(0);
  expect(posA03[1].siteCashCents).toBe(0);

  // A04: From ₱25k wallet, record ₱3,500 materials as pending, then clear once
  const matPending = makeTxn({
    id: 'txn-mat',
    txn_type: 'outflow',
    status: 'pending',
    amount_cents: 3_500_00,
    account_id: 'acc-wallet',
    project_id: 'proj-a',
    due_date: '2026-12-17',
    description: 'Cement & hollow blocks',
  });

  const balPending = computeAccountBalances([bank, siteWallet], [transferTxn, matPending], '2026-12-16');
  expect(balPending[1].balanceCents).toBe(25_000_00); // unchanged while pending

  const matCleared: TransactionRow = {
    ...matPending,
    status: 'cleared',
    cleared_date: '2026-12-16',
  };
  const balCleared = computeAccountBalances([bank, siteWallet], [transferTxn, matCleared], '2026-12-16');
  expect(balCleared[1].balanceCents).toBe(21_500_00);

  const posCleared = computeProjectPositions([projA], [transferTxn, matCleared], {
    accounts: [bank, siteWallet],
  });
  expect(posCleared[0].spentCents).toBe(3_500_00);
  expect(posCleared[0].txnCount).toBe(1);
});

test('A05: partial and final client billing settlements reduce forecast once and sum accurately', () => {
  const bank = makeAccount({ id: 'acc-bank', name: 'BDO', opening_balance_cents: 0 });
  const billing = makeOpenItem({
    id: 'item-b1',
    project_id: 'proj-1',
    direction: 'receivable',
    title: 'Client Billing #1',
    gross_amount_cents: 200_000_00,
    due_date: '2026-12-19',
  });

  // First partial payment: ₱50,000
  const pay1 = makeTxn({
    id: 'txn-p1',
    txn_type: 'inflow',
    status: 'cleared',
    amount_cents: 50_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
    txn_date: '2026-12-16',
    cleared_date: '2026-12-16',
  });
  const set1: ItemSettlementRow = {
    id: 'set-1',
    open_item_id: 'item-b1',
    transaction_id: 'txn-p1',
    allocated_cents: 50_000_00,
    created_by: 'user-1',
    created_at: '2026-12-16T00:00:00Z',
  };

  const sumAfter1 = computeOpenItemSummaries([billing], [set1], [pay1])[0];
  expect(sumAfter1.derivedState).toBe('partially_paid');
  expect(sumAfter1.remainingCents).toBe(150_000_00);

  const forecastAfter1 = computeDailyForecast({
    accounts: [bank],
    transactions: [pay1],
    openItems: [billing],
    settlements: [set1],
    todayIso: '2026-12-16',
    horizonDays: 7,
  });
  expect(forecastAfter1.expectedCollectionsCents).toBe(150_000_00);
  expect(forecastAfter1.closingCashCents).toBe(200_000_00);

  // Second final payment: ₱150,000
  const pay2 = makeTxn({
    id: 'txn-p2',
    txn_type: 'inflow',
    status: 'cleared',
    amount_cents: 150_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
    txn_date: '2026-12-16',
    cleared_date: '2026-12-16',
  });
  const set2: ItemSettlementRow = {
    id: 'set-2',
    open_item_id: 'item-b1',
    transaction_id: 'txn-p2',
    allocated_cents: 150_000_00,
    created_by: 'user-1',
    created_at: '2026-12-16T01:00:00Z',
  };

  const sumAfter2 = computeOpenItemSummaries([billing], [set1, set2], [pay1, pay2])[0];
  expect(sumAfter2.derivedState).toBe('settled');
  expect(sumAfter2.remainingCents).toBe(0);

  const forecastAfter2 = computeDailyForecast({
    accounts: [bank],
    transactions: [pay1, pay2],
    openItems: [billing],
    settlements: [set1, set2],
    todayIso: '2026-12-16',
    horizonDays: 7,
  });
  expect(forecastAfter2.expectedCollectionsCents).toBe(0);
  expect(forecastAfter2.startingCashCents).toBe(200_000_00);
});

test('A06: client collection percentage excludes owner capital and tracks financing separately', () => {
  const proj = makeProject({
    id: 'proj-1',
    name: 'Tagaytay House',
    contract_amount_cents: 2_000_000_00,
  });
  const categories: CategoryRow[] = [
    { id: 'cat-client', name: 'Progress Billing', kind: 'inflow', cost_group: 'revenue', is_active: true, sort_order: 1 },
    { id: 'cat-owner', name: 'Owner Capital Injection', kind: 'inflow', cost_group: 'revenue', is_active: true, sort_order: 2 },
  ];
  const txns: TransactionRow[] = [
    makeTxn({
      id: 't-client',
      txn_type: 'inflow',
      amount_cents: 900_000_00,
      account_id: 'acc-bank',
      project_id: 'proj-1',
      category_id: 'cat-client',
    }),
    makeTxn({
      id: 't-owner',
      txn_type: 'inflow',
      amount_cents: 100_000_00,
      account_id: 'acc-bank',
      project_id: 'proj-1',
      category_id: 'cat-owner',
      is_capital_or_financing: true,
    }),
  ];

  const [pos] = computeProjectPositions([proj], txns, { categories });
  expect(pos.collectedCents).toBe(900_000_00);
  expect(pos.financingInflowCents).toBe(100_000_00);
  expect(pos.collectionPct).toBe(45);
});

test('A07: committed budget usage rounds to 1 decimal and paying commitment transfers cleanly without double counting', () => {
  const proj = makeProject({
    id: 'proj-1',
    name: 'Nuvali Build',
    budget_cents: 1_600_000_00,
  });
  const paidExpense = makeTxn({
    id: 't-paid',
    txn_type: 'outflow',
    amount_cents: 760_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
  });
  const commitment = makeOpenItem({
    id: 'item-po',
    project_id: 'proj-1',
    direction: 'payable',
    item_kind: 'commitment',
    title: 'Rebar PO',
    gross_amount_cents: 95_000_00,
    due_date: '2026-12-20',
  });

  // Before paying commitment: (760k + 95k) / 1600k = 53.4375 -> 53.4%
  const [before] = computeProjectPositions([proj], [paidExpense], {
    openItems: [commitment],
  });
  expect(before.budgetUsedPct).toBe(53.4);
  expect(before.unpaidCommitmentsCents).toBe(95_000_00);
  expect(before.uncommittedBudgetCents).toBe(745_000_00);

  // Pay full ₱95k commitment
  const payCommitment = makeTxn({
    id: 't-pay-po',
    txn_type: 'outflow',
    amount_cents: 95_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
  });
  const settlement: ItemSettlementRow = {
    id: 'set-po',
    open_item_id: 'item-po',
    transaction_id: 't-pay-po',
    allocated_cents: 95_000_00,
    created_by: 'user-1',
    created_at: '2026-12-16T00:00:00Z',
  };

  const [after] = computeProjectPositions([proj], [paidExpense, payCommitment], {
    openItems: [commitment],
    settlements: [settlement],
  });
  expect(after.spentCents).toBe(855_000_00);
  expect(after.unpaidCommitmentsCents).toBe(0);
  expect(after.uncommittedBudgetCents).toBe(745_000_00);
  expect(after.budgetUsedPct).toBe(53.4);
});

test('A08: releasing retention shifts withheld retention to collectible without changing unbilled contract or cash', () => {
  const bank = makeAccount({ id: 'acc-bank', name: 'BDO', opening_balance_cents: 0 });
  const proj = makeProject({
    id: 'proj-1',
    name: 'Alabang Residence',
    contract_amount_cents: 2_000_000_00,
  });

  // Gross billed so far: ₱900k collected + ₱150k due + ₱45k withheld retention = ₱1,095k gross
  const receipts = makeTxn({
    id: 't-rec',
    txn_type: 'inflow',
    amount_cents: 900_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
  });
  const billingWithRetention = makeOpenItem({
    id: 'item-ret',
    project_id: 'proj-1',
    direction: 'receivable',
    title: 'Billing #2',
    gross_amount_cents: 195_000_00, // ₱150k collectible + ₱45k withheld
    retention_withheld_cents: 45_000_00,
    retention_released_cents: 0,
    due_date: '2026-12-20',
  });

  const [before] = computeProjectPositions([proj], [receipts], {
    accounts: [bank],
    openItems: [billingWithRetention],
  });
  expect(before.remainingToBillCents).toBe(905_000_00);
  expect(before.retentionOutstandingCents).toBe(45_000_00);
  expect(before.outstandingCollectibleCents).toBe(150_000_00);

  // Release ₱10,000 of retention without receiving cash yet
  const afterReleaseItem: OpenItemRow = {
    ...billingWithRetention,
    retention_released_cents: 10_000_00,
  };
  const [after] = computeProjectPositions([proj], [receipts], {
    accounts: [bank],
    openItems: [afterReleaseItem],
  });
  const [bankAfter] = computeAccountBalances([bank], [receipts], '2026-12-16');

  expect(after.remainingToBillCents).toBe(905_000_00); // unchanged
  expect(after.retentionOutstandingCents).toBe(35_000_00);
  expect(after.outstandingCollectibleCents).toBe(160_000_00);
  expect(bankAfter.balanceCents).toBe(900_000_00); // cash unchanged
});

test('A09: pending check entered 30 Dec and cleared 2 Jan appears only in January cleared totals', () => {
  const bank = makeAccount({
    id: 'acc-bank',
    name: 'BDO',
    opening_balance_cents: 500_000_00,
    opening_date: '2026-01-01',
  });
  const checkTxn = makeTxn({
    id: 't-pdc',
    txn_type: 'outflow',
    status: 'cleared',
    amount_cents: 120_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
    txn_date: '2026-12-30',
    due_date: '2027-01-02',
    cleared_date: '2027-01-02',
    payment_method: 'check_pdc',
    description: 'Supplier PDC #104',
  });

  expect(getEffectiveClearedDate(checkTxn)).toBe('2027-01-02');

  // As of 31 Dec 2026, cleared balance is still ₱500k (check has not cleared yet)
  const [decBal] = computeAccountBalances([bank], [checkTxn], '2026-12-31');
  expect(decBal.balanceCents).toBe(500_000_00);

  // As of 2 Jan 2027, cleared balance reflects the ₱120k check -> ₱380k
  const [janBal] = computeAccountBalances([bank], [checkTxn], '2027-01-02');
  expect(janBal.balanceCents).toBe(380_000_00);

  // Dashboard MTD in Dec vs Jan
  const decMetrics = computeDashboardMetrics([bank], [], [], [checkTxn], '2026-12-31');
  expect(decMetrics.mtdOutflowCents).toBe(0);

  const janMetrics = computeDashboardMetrics([bank], [], [], [checkTxn], '2027-01-02');
  expect(janMetrics.mtdOutflowCents).toBe(120_000_00);
});

test('A10: voiding a settlement transaction reverses allocation, restores open balance, and removes cleared cash effect', () => {
  const bank = makeAccount({ id: 'acc-bank', name: 'BDO', opening_balance_cents: 100_000_00 });
  const bill = makeOpenItem({
    id: 'item-1',
    project_id: 'proj-1',
    direction: 'payable',
    title: 'Hardware Bill',
    gross_amount_cents: 40_000_00,
    due_date: '2026-12-18',
  });
  const payment = makeTxn({
    id: 'txn-pay',
    txn_type: 'outflow',
    status: 'cleared',
    amount_cents: 40_000_00,
    account_id: 'acc-bank',
    project_id: 'proj-1',
    submission_key: 'sub-key-unique-001',
  });
  const settlement: ItemSettlementRow = {
    id: 'set-1',
    open_item_id: 'item-1',
    transaction_id: 'txn-pay',
    allocated_cents: 40_000_00,
    created_by: 'user-1',
    created_at: '2026-12-16T00:00:00Z',
  };

  // Before void: paid & settled
  expect(computeOpenItemSummaries([bill], [settlement], [payment])[0].remainingCents).toBe(0);
  expect(computeAccountBalances([bank], [payment])[0].balanceCents).toBe(60_000_00);

  // Admin voids payment with mandatory reason
  const voidedPayment: TransactionRow = {
    ...payment,
    status: 'void',
    void_reason: 'Check bounced / wrong account',
    voided_by: 'admin-1',
    voided_at: '2026-12-16T05:00:00Z',
  };

  const restoredSummary = computeOpenItemSummaries([bill], [settlement], [voidedPayment])[0];
  expect(restoredSummary.derivedState).toBe('open');
  expect(restoredSummary.settledCents).toBe(0);
  expect(restoredSummary.remainingCents).toBe(40_000_00);

  const [bankAfterVoid] = computeAccountBalances([bank], [voidedPayment]);
  expect(bankAfterVoid.balanceCents).toBe(100_000_00);
});

test('A11: archive guard blocks funded wallets and empty wallets with pending checks/movements', () => {
  const funded = makeAccount({ id: 'acc-1', name: 'Funded Wallet', opening_balance_cents: 5_000_00 });
  const emptyPending = makeAccount({ id: 'acc-2', name: 'Pending Wallet', opening_balance_cents: 0 });
  const cleanEmpty = makeAccount({ id: 'acc-3', name: 'Clean Wallet', opening_balance_cents: 0 });

  const pendingCheck = makeTxn({
    id: 't-pend',
    txn_type: 'outflow',
    status: 'pending',
    amount_cents: 12_000_00,
    account_id: 'acc-2',
    due_date: '2026-12-20',
  });

  const [b1, b2, b3] = computeAccountBalances([funded, emptyPending, cleanEmpty], [pendingCheck]);

  const g1 = checkAccountArchivable(b1);
  expect(g1.allowed).toBe(false);
  expect(g1.reason).toContain('₱5,000.00');

  const g2 = checkAccountArchivable(b2);
  expect(g2.allowed).toBe(false);
  expect(g2.reason).toContain('1 pending');

  const g3 = checkAccountArchivable(b3);
  expect(g3.allowed).toBe(true);
});

test('A12: role permission matrix enforces viewer read-only, encoder own-clear & wallet request, and admin-only controls', () => {
  // Viewer: read-only
  expect(canPostEntries('viewer')).toBe(false);
  expect(canRequestDedicatedWallet('viewer')).toBe(false);
  expect(canClearTransaction('viewer', 'u-viewer', 'u-viewer')).toBe(false);
  expect(canManageAccountsOrVoid('viewer')).toBe(false);

  // Encoder: can post & request dedicated wallet (which creates zero funds), clear OWN pending entries only, cannot manage accounts/void
  expect(canPostEntries('encoder')).toBe(true);
  expect(canRequestDedicatedWallet('encoder')).toBe(true);
  expect(canClearTransaction('encoder', 'u-enc-1', 'u-enc-1')).toBe(true);
  expect(canClearTransaction('encoder', 'u-enc-1', 'u-enc-2')).toBe(false);
  expect(canManageAccountsOrVoid('encoder')).toBe(false);

  // Admin: full authority
  expect(canPostEntries('admin')).toBe(true);
  expect(canRequestDedicatedWallet('admin')).toBe(true);
  expect(canClearTransaction('admin', 'u-admin', 'u-enc-2')).toBe(true);
  expect(canManageAccountsOrVoid('admin')).toBe(true);
});

test('A13: period and project filtering use identical cleared_date scope and keep internal transfers separate', () => {
  const bank = makeAccount({ id: 'acc-bank', name: 'BDO', opening_balance_cents: 300_000_00 });
  const wallet = makeAccount({
    id: 'acc-wallet',
    name: 'Site Wallet',
    account_type: 'cash',
    dedicated_project_id: 'proj-1',
  });
  const proj = makeProject({ id: 'proj-1', name: 'Nuvali Residence' });
  const txns: TransactionRow[] = [
    makeTxn({
      id: 't-in',
      txn_type: 'inflow',
      status: 'cleared',
      amount_cents: 150_000_00,
      account_id: 'acc-bank',
      project_id: 'proj-1',
      txn_date: '2026-12-01',
      cleared_date: '2026-12-03',
    }),
    makeTxn({
      id: 't-out',
      txn_type: 'outflow',
      status: 'cleared',
      amount_cents: 45_000_00,
      account_id: 'acc-wallet',
      project_id: 'proj-1',
      txn_date: '2026-12-05',
      cleared_date: '2026-12-05',
    }),
    makeTxn({
      id: 't-tr',
      txn_type: 'transfer',
      status: 'cleared',
      amount_cents: 60_000_00,
      account_id: 'acc-bank',
      counterpart_account_id: 'acc-wallet',
      txn_date: '2026-12-04',
      cleared_date: '2026-12-04',
    }),
    makeTxn({
      id: 't-next-month',
      txn_type: 'outflow',
      status: 'cleared',
      amount_cents: 30_000_00,
      account_id: 'acc-bank',
      project_id: 'proj-1',
      txn_date: '2026-12-30',
      cleared_date: '2027-01-02',
    }),
  ];

  // December 2026 cleared scope for proj-1 (mirrors ReportsClient & /api/cashflow/export?scope=cleared)
  const decRows = txns.filter((t) => {
    if (t.status !== 'cleared' || t.txn_type === 'transfer') return false;
    const d = getEffectiveClearedDate(t);
    return d >= '2026-12-01' && d <= '2026-12-31' && t.project_id === 'proj-1';
  });

  const decInflow = decRows
    .filter((t) => t.txn_type === 'inflow')
    .reduce((s, t) => s + t.amount_cents, 0);
  const decOutflow = decRows
    .filter((t) => t.txn_type === 'outflow')
    .reduce((s, t) => s + t.amount_cents, 0);

  expect(decInflow).toBe(150_000_00);
  expect(decOutflow).toBe(45_000_00); // excludes ₱60k transfer and excludes ₱30k check cleared 2 Jan!

  const metricsDec = computeDashboardMetrics([bank, wallet], [proj], [], txns, '2026-12-31');
  expect(metricsDec.mtdInflowCents).toBe(decInflow);
  expect(metricsDec.mtdOutflowCents).toBe(decOutflow);
});

test('A14: zero-budget projects yield null percentages (Not set, never NaN/Infinity) and duplicate detector catches repeat entries within 3 days', () => {
  const zeroBudgetProj = makeProject({
    id: 'proj-zero',
    name: 'No Budget Project',
    contract_amount_cents: 0,
    budget_cents: 0,
  });
  const exp = makeTxn({
    id: 't-1',
    txn_type: 'outflow',
    amount_cents: 8_500_00,
    account_id: 'acc-wallet',
    project_id: 'proj-zero',
    txn_date: '2026-12-15',
  });

  const [pos] = computeProjectPositions([zeroBudgetProj], [exp]);
  expect(pos.collectionPct).toBeNull();
  expect(pos.budgetUsedPct).toBeNull();
  expect(pos.uncommittedBudgetCents).toBeNull();
  expect(pos.remainingToBillCents).toBeNull();
  expect(pos.hasCommitmentsTracked).toBe(false);

  // Repeat purchase within ±3 days triggers warning; >3 days does not
  const dupNear = findPotentialDuplicates([exp], {
    txn_type: 'outflow',
    amount_cents: 8_500_00,
    account_id: 'acc-wallet',
    project_id: 'proj-zero',
    txn_date: '2026-12-16',
  });
  expect(dupNear).toHaveLength(1);

  const dupFar = findPotentialDuplicates([exp], {
    txn_type: 'outflow',
    amount_cents: 8_500_00,
    account_id: 'acc-wallet',
    project_id: 'proj-zero',
    txn_date: '2026-12-22',
  });
  expect(dupFar).toHaveLength(0);
});

test('project soft-delete guard protects PS-OVERHEAD and live site cash while allowing safe visual removal', () => {
  const overhead = makeProject({ id: 'p-oh', code: 'PS-OVERHEAD', name: 'Company Overhead' });
  const fundedProj = makeProject({ id: 'p-funded', code: 'PS-010', name: 'Funded Site Project' });
  const cleanProj = makeProject({ id: 'p-clean', code: 'PS-011', name: 'Mistake Project' });

  const fundedWallet = makeAccount({
    id: 'acc-site-funded',
    name: 'Site Wallet',
    account_type: 'cash',
    opening_balance_cents: 15_000_00,
    dedicated_project_id: 'p-funded',
  });
  const emptyWallet = makeAccount({
    id: 'acc-site-empty',
    name: 'Empty Site Wallet',
    account_type: 'cash',
    opening_balance_cents: 0,
    dedicated_project_id: 'p-clean',
  });

  const [posOverhead, posFunded, posClean] = computeProjectPositions(
    [overhead, fundedProj, cleanProj],
    [],
    { accounts: [fundedWallet, emptyWallet] },
  );

  expect(checkProjectArchivable(posOverhead).allowed).toBe(false);
  expect(checkProjectArchivable(posFunded).allowed).toBe(false);
  expect(checkProjectArchivable(posFunded).reason).toContain('₱15,000.00');
  expect(checkProjectArchivable(posClean).allowed).toBe(true);
});
