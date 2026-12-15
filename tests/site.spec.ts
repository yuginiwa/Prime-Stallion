import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('homepage renders kinetic architectural hero with animated showcase reel and controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Building Strength. Creating Legacy.' })).toBeVisible();
  await expect(page.locator('.hero-blueprint-canvas')).toBeVisible();
  const carousel = page.getByRole('region', { name: 'Flagship Prime Stallion projects showcase' });
  await expect(carousel).toBeVisible();
  await expect(carousel).toContainText('Avida Settings Nuvali');

  // Switch showcase slide interactively
  await page.getByRole('tab', { name: /FPIP – Batangas/ }).click();
  await expect(carousel).toContainText('FPIP – Batangas');

  // Pause and resume hero motion
  const motionBtn = page.getByRole('button', { name: /Pause Motion/i });
  await motionBtn.click();
  await expect(page.getByRole('button', { name: /Play Motion/i })).toHaveAttribute('aria-pressed', 'true');
  await expect(carousel).toHaveClass(/is-paused/);
});

test('homepage hero and layout fit desktop and mobile without horizontal overflow', async ({ page }) => {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Building Strength. Creating Legacy.' })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await expect(page.locator('.hero-kinetic').getByRole('link', { name: 'Discuss Your Project' })).toBeVisible();
  }
});

test('homepage motion respects reduced-motion preferences', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const carousel = page.getByRole('region', { name: 'Flagship Prime Stallion projects showcase' });
  await expect(carousel).toHaveClass(/is-paused/);
  await expect(page.getByRole('heading', { name: 'Building Strength. Creating Legacy.' })).toBeVisible();
});

test('homepage service cards display real project photography across all 4 disciplines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#services');
  const cards = page.getByRole('region', { name: 'Build. Renovate. Develop.' }).getByRole('article');
  await expect(cards).toHaveCount(4);
  for (const [index, service] of ['build', 'renovate', 'develop', 'landscape'].entries()) {
    const card = cards.nth(index);
    const image = card.locator('img');
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(card.getByRole('link')).toHaveAttribute('href', `/services#${service}`);
  }
});

test('portfolio displays all 20 projects with filtering, search, case studies, and lightbox', async ({ page }) => {
  await page.goto('/projects');
  const cards = page.locator('.project-grid article.project-card');
  await expect(cards).toHaveCount(20);

  // Filter by Civil & Site Dev
  await page.getByRole('button', { name: /Civil & Site Dev/ }).click();
  await expect(cards).toHaveCount(2);
  await expect(page.getByText('FPIP – Batangas')).toBeVisible();
  await expect(page.getByText('Teresa Subdivision')).toBeVisible();

  // Reset to All and search for Zambales
  await page.getByRole('button', { name: /All Projects/ }).click();
  await page.getByRole('searchbox').fill('Zambales');
  await expect(cards).toHaveCount(1);
  await expect(page.getByText('RM Mall')).toBeVisible();

  // Open case study and test keyboard lightbox
  await page.getByRole('link', { name: /RM Mall/ }).click();
  await expect(page).toHaveURL(/\/projects\/rm-mall-zambales$/);
  await expect(page.getByRole('heading', { name: 'RM Mall' })).toBeVisible();

  await page.locator('.gallery-trigger').first().click();
  const dialog = page.getByRole('dialog', { name: /RM Mall photo viewer/ });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog).toContainText('02 /');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Unknown slug still returns 404
  expect((await page.goto('/projects/unknown-project'))?.status()).toBe(404);
});

test('services interactive scope selector carries selections into the guided brief builder', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/services');
  await page.getByRole('button', { name: 'Residential Unit Construction' }).click();
  await page.getByRole('button', { name: 'Cabinet Design & Fabrication' }).click();
  await page.getByRole('link', { name: /Continue with Selected Scope/ }).click();

  await expect(page).toHaveURL(/\/contact\?/);
  const template = page.getByLabel('Message template');
  await expect(template).toHaveValue(/Residential Unit Construction/);
  await expect(template).toHaveValue(/Cabinet Design & Fabrication/);

  // Pick a quick location chip
  await page.getByRole('button', { name: 'Nuvali / Laguna' }).click();
  await expect(template).toHaveValue(/Nuvali \/ Laguna/);

  await page.getByRole('button', { name: 'Copy Message' }).click();
  await expect(page.getByRole('status')).toContainText('Message copied.');
  await expect(page.getByRole('link', { name: 'Open Messenger' }).first()).toHaveAttribute('href', 'https://m.me/61565507044439');
  await expect(page.getByRole('img', { name: /QR code to message Prime Stallion/i })).toBeVisible();
});

test('Avida case study routes to a pre-filled BUILD inquiry referencing the project', async ({ page }) => {
  await page.goto('/projects/avida-settings-nuvali');
  await expect(page.getByRole('heading', { name: 'Avida Settings Nuvali' })).toBeVisible();
  const image = page.getByRole('img', { name: /Avida Settings Nuvali/i }).first();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Discuss a Similar Project' }).first().click();
  await expect(page.getByLabel('Message template')).toHaveValue(/^BUILD —.*Avida Settings Nuvali/);
});

test('keyboard can open the mobile menu at 320px without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: /Menu/ });
  await menu.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'About' }).click();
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
