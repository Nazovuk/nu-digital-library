import { test, expect } from '@playwright/test';

test.describe('Phase 4 — Scan, Identify and Automatically Add Books E2E', () => {
  test('navigates through Add Book Hub options and manual form fallback', async ({ page }) => {
    await page.goto('/library/add');

    // Handle authentication redirect if unauthenticated
    if (page.url().includes('/sign-in')) {
      await expect(page.locator('h1')).toBeVisible();
      return;
    }

    // 1. Landing Hub
    await expect(page.getByTestId('add-book-hub')).toBeVisible();
    await expect(page.getByText('Scan Barcode')).toBeVisible();
    await expect(page.getByText('Scan Book Cover')).toBeVisible();
    await expect(page.getByText('Search for a Book')).toBeVisible();
    await expect(page.getByText('Enter Manually')).toBeVisible();

    // 2. Barcode Page Navigation
    await page.click('text=Scan Barcode');
    await expect(page.url()).toContain('/library/add/barcode');
    await expect(page.getByTestId('barcode-scan-page')).toBeVisible();

    // 3. Back to Hub
    await page.click('text=Add a Book');
    await expect(page.getByTestId('add-book-hub')).toBeVisible();

    // 4. Catalog Search Navigation
    await page.click('text=Search for a Book');
    await expect(page.url()).toContain('/library/add/search');
    await expect(page.getByTestId('search-page')).toBeVisible();

    // 5. Back to Hub
    await page.click('text=Add a Book');
    await expect(page.getByTestId('add-book-hub')).toBeVisible();

    // 6. Cover Scan Navigation
    await page.click('text=Scan Book Cover');
    await expect(page.url()).toContain('/library/add/cover');
    await expect(page.getByTestId('cover-scan-page')).toBeVisible();

    // 7. Manual Fallback Navigation
    await page.goto('/library/add/manual');
    await expect(page.getByTestId('manual-add-page')).toBeVisible();
    await expect(page.getByLabel('Book Title')).toBeVisible();
    await expect(page.getByLabel('Author')).toBeVisible();
  });
});
