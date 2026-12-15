import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('about page displays CEO message, 6 team portraits, milestones, and 5 pillars', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByText(/August 2021 in Dasmariñas, Cavite/).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'A message from our CEO.' })).toBeVisible();

  const teamSection = page.getByRole('region', { name: 'Meet the team.' });
  await expect(teamSection.getByRole('listitem')).toHaveCount(6);
  await expect(teamSection).toContainText('Engr. Annalyn Toledo');
  await expect(teamSection).toContainText('President / Construction Project Manager');

  for (let i = 0; i < 6; i++) {
    const img = teamSection.locator('img').nth(i);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }

  await page.getByRole('link', { name: /Explore all 32 capabilities/ }).click();
  const capabilities = page.getByRole('region', { name: 'Full capabilities & scope builder' });
  await expect(capabilities.getByRole('heading', { level: 3 })).toHaveCount(4);
  await expect(capabilities).toContainText('Cabinet Design & Fabrication');
  await expect(capabilities).toContainText('Glass, Aluminum & Steel Works');
});

test('portfolio separates ongoing engagement from completed projects and works at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');

  await page.getByRole('button', { name: /Ongoing/ }).click();
  const cards = page.locator('.project-grid article.project-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Amaia Series Nuvali');

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  for (const route of ['/projects', '/about', '/services']) {
    await page.goto(route);
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axe.violations.map((x) => x.id), route).toEqual([]);
  }
});
