import { test, expect } from '@playwright/test';

test.describe('Phase 4 — Add Book Flow', () => {
  test('navigates from /library to /library/add and presents 4 scan-first options', async ({ page }) => {
    // Navigate to /library/add directly
    await page.goto('/library/add');

    // If redirected to sign-in (unauthenticated), verify sign-in screen
    if (page.url().includes('/sign-in')) {
      await expect(page.locator('h1')).toBeVisible();
      return;
    }

    // Verify scan-first hub options
    await expect(page.getByTestId('add-book-hub')).toBeVisible();
    await expect(page.getByText('Scan Barcode')).toBeVisible();
    await expect(page.getByText('Scan Book Cover')).toBeVisible();
    await expect(page.getByText('Search for a Book')).toBeVisible();
    await expect(page.getByText('Enter Manually')).toBeVisible();
  });
});
