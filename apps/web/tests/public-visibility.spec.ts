import { expect, test } from '@playwright/test';

test.describe('Public portfolio visibility & admin auth gate', () => {
  test('renders public home page without Private/Public labels', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByText('Private Backup Only')).toHaveCount(0);
  });

  test('returns 404 for nonexistent or private project slugs', async ({ page }) => {
    const res = await page.goto('/projects/private-unlisted-slug');
    expect(res?.status()).toBe(404);
  });

  test('redirects unauthenticated /admin requests to /admin/login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('heading', { name: 'Owner Management Sign-In' })).toBeVisible();
  });

  test('serves a well-formed RSS feed for writing', async ({ request }) => {
    const res = await request.get('/writing/rss.xml');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/rss+xml');
    const body = await res.text();
    expect(body).toContain('<rss version="2.0"');
    expect(body).toContain('<channel>');
  });

  test('search filters the project index down to an empty state', async ({ page }) => {
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: 'Search projects' });
    if ((await search.count()) === 0) {
      test.skip(true, 'No published projects in this environment');
      return;
    }
    await search.fill('zzz-no-such-project-zzz');
    await expect(page.getByText('No projects match this filter.')).toBeVisible();
  });
});
