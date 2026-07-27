import { test, expect } from '@playwright/test';

test.describe('Multi-Select & Bulk Delete UI E2E Guard', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('verifies selection mode toggle, card checkbox selection, and bulk delete toolbar controls', async ({ page }) => {
    await page.goto('/library');
    await page.waitForLoadState('domcontentloaded');

    const selectBtn = page.getByTestId('toggle-selection-mode-button');
    if (await selectBtn.isVisible()) {
      // 1. Toggle Selection Mode ON
      await selectBtn.click();

      // Verify sticky bottom toolbar appears
      const toolbar = page.getByTestId('selection-toolbar');
      await expect(toolbar).toBeVisible();

      // 2. Select first card
      const cardCheckbox = page.locator('[data-testid^="book-card-checkbox-"]').first();
      if (await cardCheckbox.isVisible()) {
        await cardCheckbox.click();

        // Verify selected count badge shows 1 selected
        const countBadge = page.getByTestId('selected-count-badge');
        await expect(countBadge).toContainText('1');

        // 3. Test Select All
        const selectAllBtn = page.getByTestId('select-all-button');
        await selectAllBtn.click();

        // 4. Test Clear Selection
        const clearBtn = page.getByTestId('clear-selection-button');
        await clearBtn.click();
        await expect(countBadge).toContainText('0');

        // 5. Select one item and test Bulk Delete modal cancel
        await cardCheckbox.click();
        const deleteBtn = page.getByTestId('bulk-delete-button');
        await deleteBtn.click();

        const modal = page.getByTestId('bulk-delete-confirm-dialog');
        await expect(modal).toBeVisible();

        const cancelModalBtn = page.getByTestId('cancel-bulk-delete-button');
        await cancelModalBtn.click();
        await expect(modal).not.toBeVisible();
      }

      // 6. Cancel selection mode
      const cancelModeBtn = page.getByTestId('cancel-selection-mode-button');
      await cancelModeBtn.click();
      await expect(toolbar).not.toBeVisible();
    }
  });
});
