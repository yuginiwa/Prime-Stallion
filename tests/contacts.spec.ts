import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('NFC digital business card (/contacts)', () => {
  test('renders chromeless mobile-first company card without horizontal overflow', async ({ page }) => {
    for (const viewport of [
      { width: 320, height: 640 },
      { width: 375, height: 812 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/contacts');

      await expect(
        page.getByRole('heading', { name: 'Prime Stallion Construction and Development Inc.' }),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'Save Contact' })).toHaveAttribute(
        'href',
        '/api/contacts/vcard',
      );
      await expect(page.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+639672386708');
      await expect(page.getByRole('link', { name: 'Email' })).toHaveAttribute(
        'href',
        'mailto:primestallioncdi@gmail.com',
      );
      await expect(page.getByText('+63 967 238 6708')).toBeVisible();
      await expect(page.getByText('primestallioncdi@gmail.com')).toBeVisible();
      await expect(page.locator('header#header')).toHaveCount(0);
      await expect(page.locator('footer .legal')).toHaveCount(0);

      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    }

    const emblem = page.getByAltText('Prime Stallion Construction emblem');
    await expect.poll(() => emblem.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // Ensure no internal admin login emails or portal links leak onto the public card
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('carlbaydo@gmail.com');
    expect(bodyText).not.toContain('martinnbajaro26@gmail.com');
    await expect(page.locator('a[href^="/login"], a[href^="/portal"], a[href^="/cashflow"]')).toHaveCount(0);
  });

  test('supports personalized NFC links (?to=slug), switching cards, and QR modal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/contacts?to=martin');

    await expect(page.getByRole('heading', { name: 'Engr. Martin Bajaro' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Save Contact' })).toHaveAttribute(
      'href',
      '/api/contacts/vcard?to=martin',
    );

    const avatar = page.getByAltText('Portrait of Engr. Martin Bajaro');
    await expect.poll(() => avatar.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    // Switch to another team member from the directory
    await page.getByRole('button', { name: /Engr\. Annalyn Toledo/ }).click();
    await expect(page).toHaveURL(/\/contacts\?to=annalyn$/);
    await expect(page.getByRole('heading', { name: 'Engr. Annalyn Toledo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Save Contact' })).toHaveAttribute(
      'href',
      '/api/contacts/vcard?to=annalyn',
    );

    // Return to company card
    await page.getByRole('button', { name: 'Company Card' }).click();
    await expect(page).toHaveURL(/\/contacts$/);
    await expect(
      page.getByRole('heading', { name: 'Prime Stallion Construction and Development Inc.' }),
    ).toBeVisible();

    // Open and close QR modal
    await page.getByRole('button', { name: 'Show Messenger QR code and NFC link' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const qrImg = dialog.getByAltText('Prime Stallion Messenger QR Code');
    await expect.poll(() => qrImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('shows completed and ongoing projects with accessible tabs and inline expand', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/contacts');

    await expect(page.getByRole('button', { name: /19\s*Completed/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /1\s*Ongoing/ })).toBeVisible();

    const completedPanel = page.getByRole('tabpanel', { name: /Completed/ });
    await expect(completedPanel.locator('a[href^="/projects/"]')).toHaveCount(4);
    await expect(completedPanel.getByText('Avida Settings Nuvali')).toBeVisible();

    await completedPanel.getByRole('button', { name: 'Show all 19 completed projects' }).click();
    await expect(completedPanel.locator('a[href^="/projects/"]')).toHaveCount(19);

    await page.getByRole('tab', { name: /Ongoing/ }).click();
    const ongoingPanel = page.getByRole('tabpanel', { name: /Ongoing/ });
    await expect(ongoingPanel.getByText('Amaia Series Nuvali')).toBeVisible();
    const ongoingImg = ongoingPanel.locator('img').first();
    await expect.poll(() => ongoingImg.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('passes automated WCAG 2.1 A/AA checks on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/contacts');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('vCard API returns valid .vcf downloads for company and team members', async ({ request }) => {
    const companyRes = await request.get('/api/contacts/vcard');
    expect(companyRes.status()).toBe(200);
    expect(companyRes.headers()['content-type']).toContain('text/vcard');
    expect(companyRes.headers()['content-disposition']).toContain('Prime-Stallion-Construction.vcf');
    const companyVcf = await companyRes.text();
    expect(companyVcf).toContain('BEGIN:VCARD\r\n');
    expect(companyVcf).toContain('VERSION:3.0\r\n');
    expect(companyVcf).toContain('FN:Prime Stallion Construction and Development Inc.\r\n');
    expect(companyVcf).toContain('TEL;TYPE=CELL,VOICE:+63 967 238 6708\r\n');
    expect(companyVcf).toContain('EMAIL;TYPE=INTERNET,WORK:primestallioncdi@gmail.com\r\n');
    expect(companyVcf).toContain('X-ABShowAs:COMPANY\r\n');
    expect(companyVcf).toContain('END:VCARD\r\n');
    expect(companyVcf).not.toContain('carlbaydo@gmail.com');
    expect(companyVcf).not.toContain('martinnbajaro26@gmail.com');

    const martinRes = await request.get('/api/contacts/vcard?to=martin');
    expect(martinRes.status()).toBe(200);
    expect(martinRes.headers()['content-type']).toContain('text/vcard');
    expect(martinRes.headers()['content-disposition']).toContain('Engr-Martin-Bajaro-Prime-Stallion.vcf');
    const martinVcf = await martinRes.text();
    expect(martinVcf).toContain('N:Bajaro;Martin;;Engr.;\r\n');
    expect(martinVcf).toContain('FN:Engr. Martin Bajaro\r\n');
    expect(martinVcf).toContain('TEL;TYPE=CELL,VOICE:+63 967 238 6708\r\n');
    expect(martinVcf).toContain('EMAIL;TYPE=INTERNET,WORK:primestallioncdi@gmail.com\r\n');
    expect(martinVcf).toContain('TITLE:President / Construction Project Manager\r\n');
    expect(martinVcf).toContain('ORG:Prime Stallion Construction and Development Inc.\r\n');
    expect(martinVcf).toContain('END:VCARD\r\n');

    const missingRes = await request.get('/api/contacts/vcard?to=does-not-exist');
    expect(missingRes.status()).toBe(404);
  });
});
