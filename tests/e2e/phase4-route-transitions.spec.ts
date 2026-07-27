import { test, expect } from '@playwright/test';

test.describe('Phase 4 Production Route Transitions & Locale Reset', () => {
  test.use({ viewport: { width: 390, height: 844 } }); // Standalone iPhone 12/13/14 viewport

  test('resets scrollX and maintains container alignment through full Add Book route sequence', async ({ page }) => {
    // 1. Open Library
    await page.goto('/library');
    await page.waitForLoadState('domcontentloaded');

    let metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.scrollX).toBe(0);

    // 2. Toggle Language to Turkish via Header
    const langBtn = page.getByRole('button', { name: /toggle language/i });
    if (await langBtn.isVisible()) {
      await langBtn.click();
      await page.waitForTimeout(500);
    }

    // 3. Navigate to Add Book Hub
    await page.goto('/library/add');
    await page.waitForLoadState('domcontentloaded');

    metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.scrollX).toBe(0);

    // 4. Navigate to Barcode Scanner
    await page.goto('/library/add/barcode');
    await page.waitForLoadState('domcontentloaded');

    metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.scrollX).toBe(0);

    // 5. Navigate to Manual Entry with preserved ISBN query param
    await page.goto('/library/add/manual?isbn=9786256896246');
    await page.waitForLoadState('domcontentloaded');

    metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.scrollX).toBe(0);

    // Verify preserved ISBN badge is visible
    const isbnBadge = page.getByText(/9786256896246/i);
    await expect(isbnBadge).toBeVisible();

    // 6. Return to Library
    await page.goto('/library');
    await page.waitForLoadState('domcontentloaded');

    metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollX: window.scrollX,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.scrollX).toBe(0);
  });
});
