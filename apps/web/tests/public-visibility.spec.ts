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

  test('retired home sections are gone', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Working across')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'How work.' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Tools, not badges.' })).toHaveCount(0);
    await expect(page.getByText('Built with Next.js + Neon')).toHaveCount(0);
  });

  test('contact opens as an overlay without resume or booking links', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Contact', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expect(dialog.getByText(/Download résumé/i)).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: /book/i })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('mobile menu opens, navigates and closes with Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const mobileNav = page.getByRole('navigation', { name: 'Primary mobile' });
    await expect(mobileNav).toBeVisible();
    await expect(mobileNav.getByRole('link', { name: /Writing/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(mobileNav).toHaveCount(0);
  });

  test('project index paginates at six projects per page', async ({ page }) => {
    await page.goto('/');
    const rows = page.locator('#project-index-results tbody tr');
    const pageTwo = page.getByRole('button', { name: 'Page 2', exact: true });
    if ((await pageTwo.count()) === 0) {
      test.skip(true, 'Not enough published projects to paginate in this environment');
      return;
    }
    await expect(rows).toHaveCount(6);
    await pageTwo.click();
    await expect(pageTwo).toHaveAttribute('aria-current', 'page');
    const secondPageCount = await rows.count();
    expect(secondPageCount).toBeGreaterThan(0);
    expect(secondPageCount).toBeLessThanOrEqual(6);
    await expect(page.getByRole('button', { name: /Previous/ })).toBeEnabled();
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
