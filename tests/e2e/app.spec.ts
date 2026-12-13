import { expect, test } from '@playwright/test';

test.describe('Smart Flat Management E2E Journey', () => {
  test('public landing page and login page navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Unified Digital Management for Modern Residential Societies')).toBeVisible();
    await page.getByRole('link', { name: 'Sign In' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Sign In' })).toBeVisible();
  });
});
