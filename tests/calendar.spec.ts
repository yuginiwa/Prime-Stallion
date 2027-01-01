import { test, expect } from '@playwright/test';

test.describe('Company Calendar (/calendar) security & isolation', () => {
  test('unauthenticated requests to /calendar redirect to /login?next=/calendar with noindex headers', async ({
    request,
  }) => {
    const res = await request.get('/calendar', { maxRedirects: 0 });
    expect([302, 303, 307, 308]).toContain(res.status());
    const location = res.headers()['location'] ?? '';
    expect(location).toContain('/login');
    expect(location).toContain('next=%2Fcalendar');
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
    expect(res.headers()['cache-control'] ?? '').toContain('no-store');
    expect(res.headers()['x-frame-options']).toBe('DENY');
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });

  test('unauthenticated requests to /api/calendar/ics return 401', async ({ request }) => {
    const res = await request.get('/api/calendar/ics');
    expect(res.status()).toBe(401);
    expect(res.headers()['x-robots-tag'] ?? '').toContain('noindex');
  });

  test('/calendar is hidden from public navigation, footer, sitemap.xml, and robots.txt', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await expect(page.locator('a[href="/calendar"], a[href^="/calendar/"]')).toHaveCount(0);

    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).not.toContain('/calendar');

    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).not.toContain('/calendar');
  });
});
