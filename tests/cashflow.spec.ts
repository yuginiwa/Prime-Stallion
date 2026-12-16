import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  computeAccountBalances,
  computeDashboardMetrics,
  computeProjectPositions,
  escapeCsvCell,
  formatPhp,
  parsePhpToCents,
  sanitizeNextPath,
  type AccountRow,
  type CategoryRow,
  type ProjectRow,
  type TransactionRow,
} from '../src/domain/cashflow';

test('login and cashflow routes are never linked in public navigation, footer, sitemap, or robots.txt', async ({
  page,
  request,
}) => {
  for (const route of ['/', '/about', '/services', '/projects', '/contact']) {
    await page.goto(route);
    const badLinks = await page
      .locator('a[href*="/login"], a[href*="/cashflow"]')
      .count();
    expect(badLinks, route).toBe(0);
  }

  const robots = await request.get('/robots.txt');
  const robotsText = await robots.text();
  expect(robotsText).not.toMatch(/\/login|\/cashflow/i);

  const sitemap = await request.get('/sitemap.xml');
  const sitemapText = await sitemap.text();
  expect(sitemapText).not.toMatch(/\/login|\/cashflow/i);
});

test('unauthenticated requests to /cashflow and /api/cashflow are blocked with hardened headers', async ({
  page,
  request,
}) => {
  for (const protectedRoute of [
    '/cashflow',
    '/cashflow/transactions',
    '/cashflow/projects',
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
  const exportRes = await request.get('/api/cashflow/export', { maxRedirects: 0 });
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
  await expect(page.locator('input[name="next"]')).toHaveValue('/cashflow');

  await page.goto('/login?next=//evil.example/cashflow');
  await expect(page.locator('input[name="next"]')).toHaveValue('/cashflow');

  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in to Cash Flow' })).toBeVisible();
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

test('cashflow domain engine calculates exact centavos, transfers, forecasts, and sanitizes security inputs', () => {
  expect(parsePhpToCents('125,450.50')).toBe(12_545_050);
  expect(parsePhpToCents('₱0.00', true)).toBe(0);
  expect(parsePhpToCents('0', false)).toBeNull();
  expect(parsePhpToCents('-500', false, false)).toBeNull();
  expect(parsePhpToCents('-500.25', true, true)).toBe(-50_025);
  expect(formatPhp(12_545_050)).toBe('₱125,450.50');
  expect(formatPhp(-50_025)).toBe('−₱500.25');

  expect(sanitizeNextPath('/cashflow/transactions')).toBe('/cashflow/transactions');
  expect(sanitizeNextPath('https://evil.com')).toBe('/cashflow');
  expect(sanitizeNextPath('//evil.com/cashflow')).toBe('/cashflow');
  expect(sanitizeNextPath('/about')).toBe('/cashflow');

  expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
  expect(escapeCsvCell('Cement, 40 bags')).toBe('"Cement, 40 bags"');

  const accounts: AccountRow[] = [
    {
      id: 'acc-bank',
      name: 'BDO Corporate',
      account_type: 'bank',
      account_last4: '1234',
      opening_balance_cents: 100_000_00,
      opening_date: '2026-01-01',
      is_archived: false,
      created_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'acc-petty',
      name: 'Site Petty Cash',
      account_type: 'cash',
      account_last4: null,
      opening_balance_cents: 10_000_00,
      opening_date: '2026-01-01',
      is_archived: false,
      created_at: '2026-01-01T00:00:00Z',
    },
  ];

  const projects: ProjectRow[] = [
    {
      id: 'proj-1',
      code: 'PS-2026-001',
      name: 'Avida Settings Nuvali',
      portfolio_slug: 'avida-settings-nuvali',
      client_name: 'Client A',
      location: 'Nuvali, Laguna',
      project_type: 'build',
      status: 'active',
      contract_amount_cents: 500_000_00,
      budget_cents: 350_000_00,
      retention_pct: 5,
      start_date: '2026-01-01',
      target_end_date: null,
    },
  ];

  const categories: CategoryRow[] = [
    { id: 'cat-in', name: 'Progress Billing', kind: 'inflow', cost_group: 'revenue', is_active: true, sort_order: 1 },
    { id: 'cat-mat', name: 'Materials', kind: 'outflow', cost_group: 'direct_project', is_active: true, sort_order: 2 },
  ];

  const txns: TransactionRow[] = [
    {
      id: 't1',
      txn_date: '2026-12-05',
      due_date: null,
      txn_type: 'inflow',
      status: 'cleared',
      amount_cents: 200_000_00,
      account_id: 'acc-bank',
      counterpart_account_id: null,
      project_id: 'proj-1',
      category_id: 'cat-in',
      payment_method: 'bank_transfer',
      reference_no: 'OR-101',
      counterparty: 'Client A',
      description: 'Downpayment',
      receipt_path: null,
      void_reason: null,
      created_by: 'u1',
      voided_by: null,
      voided_at: null,
      created_at: '2026-12-05T00:00:00Z',
    },
    {
      id: 't2',
      txn_date: '2026-12-07',
      due_date: null,
      txn_type: 'transfer',
      status: 'cleared',
      amount_cents: 25_000_00,
      account_id: 'acc-bank',
      counterpart_account_id: 'acc-petty',
      project_id: null,
      category_id: null,
      payment_method: 'cash',
      reference_no: 'TR-1',
      counterparty: '',
      description: 'Site petty cash replenishment',
      receipt_path: null,
      void_reason: null,
      created_by: 'u1',
      voided_by: null,
      voided_at: null,
      created_at: '2026-12-07T00:00:00Z',
    },
    {
      id: 't3',
      txn_date: '2026-12-10',
      due_date: null,
      txn_type: 'outflow',
      status: 'cleared',
      amount_cents: 15_000_00,
      account_id: 'acc-petty',
      counterpart_account_id: null,
      project_id: 'proj-1',
      category_id: 'cat-mat',
      payment_method: 'cash',
      reference_no: 'SI-88',
      counterparty: 'Hardware Co',
      description: 'Cement and gravel',
      receipt_path: null,
      void_reason: null,
      created_by: 'u1',
      voided_by: null,
      voided_at: null,
      created_at: '2026-12-10T00:00:00Z',
    },
    {
      id: 't4',
      txn_date: '2026-12-11',
      due_date: null,
      txn_type: 'outflow',
      status: 'void',
      amount_cents: 99_000_00,
      account_id: 'acc-bank',
      counterpart_account_id: null,
      project_id: 'proj-1',
      category_id: 'cat-mat',
      payment_method: 'bank_transfer',
      reference_no: 'VOID-1',
      counterparty: 'Duplicate',
      description: 'Duplicate entry',
      receipt_path: null,
      void_reason: 'Duplicate entry',
      created_by: 'u1',
      voided_by: 'u1',
      voided_at: '2026-12-11T01:00:00Z',
      created_at: '2026-12-11T00:00:00Z',
    },
    {
      id: 't5',
      txn_date: '2026-12-16',
      due_date: '2026-12-28',
      txn_type: 'inflow',
      status: 'pending',
      amount_cents: 100_000_00,
      account_id: 'acc-bank',
      counterpart_account_id: null,
      project_id: 'proj-1',
      category_id: 'cat-in',
      payment_method: 'check_pdc',
      reference_no: 'PDC-44',
      counterparty: 'Client A',
      description: 'Progress Billing #2',
      receipt_path: null,
      void_reason: null,
      created_by: 'u1',
      voided_by: null,
      voided_at: null,
      created_at: '2026-12-16T00:00:00Z',
    },
  ];

  const balances = computeAccountBalances(accounts, txns);
  // Bank: 100k + 200k - 25k transfer = 275k (voided 99k & pending 100k excluded)
  expect(balances[0].balanceCents).toBe(275_000_00);
  // Petty cash: 10k + 25k transfer - 15k materials = 20k
  expect(balances[1].balanceCents).toBe(20_000_00);

  const positions = computeProjectPositions(projects, txns);
  expect(positions[0].collectedCents).toBe(200_000_00);
  expect(positions[0].spentCents).toBe(15_000_00);
  expect(positions[0].netCashCents).toBe(185_000_00);
  expect(positions[0].collectionPct).toBe(40);
  expect(positions[0].retentionCents).toBe(25_000_00);

  const metrics = computeDashboardMetrics(accounts, projects, categories, txns, '2026-12-16');
  // Liquid = 275k + 20k = 295k; 30-day projected = 295k + 100k pending PDC = 395k
  expect(metrics.liquidCashCents).toBe(295_000_00);
  expect(metrics.projected30DayCents).toBe(395_000_00);
});
