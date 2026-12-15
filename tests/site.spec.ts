import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('homepage renders full-bleed hero showcase with slideshow controls and concept image', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Building Strength\.\s*Creating Legacy\./ })).toBeVisible();
  const hero = page.getByRole('region', { name: 'Architectural showcase' });
  await expect(hero).toBeVisible();
  await expect(hero.locator('#counter')).toHaveText('01');
  await expect(hero.locator('#label')).toContainText('Residential concept');

  // Verify hero image loads with real pixels
  const heroImg = hero.locator('.stage img');
  await expect.poll(() => heroImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

  // Advance to slide 02 (Avida Settings Nuvali)
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(hero.locator('#counter')).toHaveText('02');
  await expect(hero.locator('#label')).toContainText('Avida Settings Nuvali');

  // Toggle Play / Pause slideshow
  const playBtn = page.getByRole('button', { name: 'Play slideshow' });
  await playBtn.click();
  await expect(page.getByRole('button', { name: 'Pause slideshow' })).toHaveAttribute('aria-pressed', 'true');
});

test('homepage layout fits desktop and mobile without horizontal overflow', async ({ page }) => {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Building Strength/ })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await expect(page.locator('.hero').getByRole('link', { name: 'Explore Projects' })).toBeVisible();
  }
});

test('homepage displays 3 selected projects and 4 service lanes', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.selected .card')).toHaveCount(3);
  await expect(page.locator('.serviceList a')).toHaveCount(4);
});

test('portfolio displays all 20 projects with filtering, search, case study, and dialog lightbox', async ({ page }) => {
  await page.goto('/projects');
  const cards = page.locator('#cards .card');
  await expect(cards).toHaveCount(20);
  await expect(page.locator('#matches')).toHaveText('20 projects');

  // Filter by Civil
  await page.getByRole('button', { name: 'Civil', exact: true }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.getByText('FPIP – Batangas')).toBeVisible();
  await expect(page.getByText('Teresa Subdivision')).toBeVisible();

  // Reset to All and search for Zambales
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search projects' }).fill('Zambales');
  await expect(cards).toHaveCount(1);
  await expect(page.getByText('RM Mall')).toBeVisible();

  // Open case study and test native dialog lightbox
  await page.getByRole('link', { name: /RM Mall/ }).click();
  await expect(page).toHaveURL(/\/projects\/rm-mall-zambales$/);
  await expect(page.getByRole('heading', { name: 'RM Mall' })).toBeVisible();

  await page.locator('.gallery button.photo').first().click();
  const dialog = page.locator('dialog#lightbox[open]');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog).toContainText('2 /');
  await page.getByRole('button', { name: 'Close gallery' }).click();
  await expect(dialog).toBeHidden();

  // Unknown slug returns 404
  expect((await page.goto('/projects/unknown-project'))?.status()).toBe(404);
});

test('services scope accordion carries selected work into contact Messenger draft', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/services');
  await expect(page.locator('.grid.four .card')).toHaveCount(4);

  await page.getByLabel('Residential Unit Construction').check();
  await page.getByText('Interior works', { exact: true }).click();
  await page.getByLabel('Cabinet Design & Fabrication').check();
  await expect(page.locator('#count')).toHaveText('2 selected');

  await page.getByRole('link', { name: 'Continue to inquiry' }).click();
  await expect(page).toHaveURL(/\/contact\?/);

  const draft = page.getByLabel('Inquiry draft');
  await expect(draft).toHaveValue(/Residential Unit Construction/);
  await expect(draft).toHaveValue(/Cabinet Design & Fabrication/);

  await page.getByLabel('Location').fill('Nuvali, Laguna');
  await expect(draft).toHaveValue(/in Nuvali, Laguna/);

  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.locator('#feedback')).toContainText('Copied.');
  await expect(page.getByRole('link', { name: 'Open Messenger' })).toHaveAttribute(
    'href',
    'https://m.me/61565507044439',
  );
  await expect(page.getByRole('img', { name: /Scan to open Prime Stallion on Messenger/i })).toBeVisible();
});

test('Avida case study pre-fills contact reference chip and inquiry draft', async ({ page }) => {
  await page.goto('/projects/avida-settings-nuvali');
  await expect(page.getByRole('heading', { name: 'Avida Settings Nuvali' })).toBeVisible();
  await page.getByRole('link', { name: 'Discuss a Similar Project' }).click();
  await expect(page).toHaveURL(/\/contact\?project=avida-settings-nuvali$/);
  await expect(page.getByLabel('Inquiry draft')).toHaveValue(/Reference project: Avida Settings Nuvali\./);
  await expect(page.locator('#removeRef')).toContainText('Avida Settings Nuvali');
});

test('keyboard can open mobile menu at 320px without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Open menu' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'About' }).click();
  await expect(page).toHaveURL(/\/about$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('public pages pass automated WCAG A/AA scans', async ({ page }) => {
  for (const route of [
    '/',
    '/about',
    '/services',
    '/projects',
    '/projects/carmona-renovation',
    '/projects/avida-settings-nuvali',
    '/projects/fpip-batangas',
    '/contact',
  ]) {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      results.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
      route,
    ).toEqual([]);
  }
});
