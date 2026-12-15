import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('about page displays Cavite story and all 6 team member portraits', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'Rooted in Cavite.' })).toBeVisible();
  await expect(page.getByText(/Dasmariñas in 2021/)).toBeVisible();

  const teamSection = page.getByRole('region', { name: 'Meet the Team' });
  await expect(teamSection.locator('article')).toHaveCount(6);
  await expect(teamSection).toContainText('Engr. Annalyn Toledo');
  await expect(teamSection).toContainText('President / Construction Project Manager');

  for (let i = 0; i < 6; i++) {
    const img = teamSection.locator('img').nth(i);
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
});

test('portfolio separates Ongoing project and works at phone width with zero WCAG violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects');

  await page.getByRole('button', { name: 'Ongoing', exact: true }).click();
  const cards = page.locator('#cards .card');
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
