import { test, expect } from '@playwright/test';

test.describe('Application Shell Smoke Test', () => {
  test('homepage renders heading and branding', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/NU Digital Library/i);
    await expect(page.locator('h1')).toContainText('NU Digital Library');
    await expect(page.getByText('Phase 1 — Foundation & Cloud Setup')).toBeVisible();
  });
});
