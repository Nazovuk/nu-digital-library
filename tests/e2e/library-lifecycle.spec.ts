import { test, expect } from '@playwright/test';

test.describe('Phase 3 — Authenticated E2E Library Flow', () => {
  const testEmail = process.env.E2E_TEST_EMAIL;
  const testPassword = process.env.E2E_TEST_PASSWORD;

  test.beforeEach(async ({ page }) => {
    // If credentials are available, perform sign in
    if (testEmail && testPassword) {
      await page.goto('/sign-in');
      await page.fill('input[type="email"]', testEmail);
      await page.fill('input[type="password"]', testPassword);
      await page.click('button[type="submit"]');
      await expect(page).toHaveURL(/\/library/);
    }
  });

  test('full library lifecycle: add manual book, search, filter, update status, update date, remove', async ({ page }) => {
    if (!testEmail || !testPassword) {
      console.warn('Skipping authenticated E2E test — E2E_TEST_EMAIL and E2E_TEST_PASSWORD not provided.');
      return;
    }

    // 1. Confirm initial library page
    await expect(page.locator('h1')).toContainText(/My Library/i);

    // 2. Navigate to Add Book page
    await page.click('[data-testid="add-book-button"]');
    await expect(page).toHaveURL(/\/library\/new/);
    await expect(page.locator('h1')).toContainText(/Add a Book/i);

    // 3. Fill and submit Add Book form
    const bookTitle = `E2E Test Book ${Date.now()}`;
    const authorName = 'Test Author Person';
    await page.fill('[data-testid="title-input"]', bookTitle);
    await page.fill('[data-testid="author-input"]', authorName);
    await page.fill('[data-testid="publication-year-input"]', '2024');
    await page.click('[data-testid="submit-button"]');

    // 4. Verify redirected back to library and book card appears
    await expect(page).toHaveURL(/\/library/);
    await expect(page.getByText(bookTitle)).toBeVisible();

    // 5. Search by title
    await page.fill('[data-testid="search-input"]', bookTitle);
    await page.waitForTimeout(400); // debounce wait
    await expect(page.getByText(bookTitle)).toBeVisible();

    // 6. Search by author
    await page.fill('[data-testid="search-input"]', 'Test Author');
    await page.waitForTimeout(400);
    await expect(page.getByText(bookTitle)).toBeVisible();

    // Clear search
    await page.fill('[data-testid="search-input"]', '');
    await page.waitForTimeout(400);

    // 7. Click into book detail page
    await page.click(`text=${bookTitle}`);
    await expect(page).toHaveURL(/\/library\/[a-f0-9-]+/);
    await expect(page.locator('h1')).toContainText(bookTitle);

    // 8. Change status to Read
    await page.click('button:has-text("Read")');
    await expect(page.locator('[data-testid="read-date-section"]')).toBeVisible();

    // 9. Edit read date
    await page.click('button:has-text("Edit")');
    await page.fill('[data-testid="read-date-input"]', '2025-01-15');
    await page.click('button:has-text("Save")');
    await expect(page.getByText('2025')).toBeVisible();

    // 10. Change status to Want to Read (away from Read)
    await page.click('button:has-text("Want to Read")');
    await expect(page.locator('[data-testid="read-date-section"]')).not.toBeVisible();

    // 11. Change status back to Read and verify date returns
    await page.click('button:has-text("Read")');
    await expect(page.locator('[data-testid="read-date-section"]')).toBeVisible();

    // 12. Remove book
    await page.click('[data-testid="remove-book-button"]');
    await page.click('[data-testid="confirm-remove-button"]');

    // 13. Confirm redirected back to library and book is gone
    await expect(page).toHaveURL(/\/library/);
    await expect(page.getByText(bookTitle)).not.toBeVisible();
  });
});
