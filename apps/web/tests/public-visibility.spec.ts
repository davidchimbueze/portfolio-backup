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
});
