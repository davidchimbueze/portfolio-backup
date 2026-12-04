import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Accessibility & Admin Login UI', () => {
  test('public home and admin login pass WCAG 2.1 AA axe-core checks', async ({ page }) => {
    await page.goto('/');
    const homeScan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(homeScan.violations).toEqual([]);

    await page.goto('/admin/login');
    const loginScan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(loginScan.violations).toEqual([]);
  });
});
