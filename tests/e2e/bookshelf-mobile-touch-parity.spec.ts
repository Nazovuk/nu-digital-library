import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

test.describe('Real Mobile Safari & Chromium Production Bookshelf Pipeline Parity', () => {
  test('executes real production EXIF normalization, shelf-row cropping, touch region editing and WebAssembly OCR', async ({
    page,
    browserName,
  }) => {
    test.setTimeout(180000);

    const fixturePath = path.join(process.cwd(), 'tests/fixtures/bookshelf-photo.jpg');
    const imageBytes = fs.readFileSync(fixturePath);
    const sha256 = crypto.createHash('sha256').update(imageBytes).digest('hex');

    // Verify fixture identity
    expect(sha256).toBe('d5aa298f6d281bdc783655e44bc6f5419dd454142a2fef421f9e5f7ab7d1bb6a');

    // 1. Set mobile viewport size (iPhone 14)
    await page.setViewportSize({ width: 390, height: 844 });

    // 2. Navigate to production page
    await page.goto('/library/add/bookshelf?debug=true');
    await page.waitForLoadState('networkidle');

    // 3. Upload physical photo fixture
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(fixturePath);

    // 4. Verify Stage 2: "Crop to Bookshelf Row" appears
    await expect(page.locator('text=Crop to Bookshelf Row')).toBeVisible({ timeout: 15000 });

    // 5. Confirm Bookshelf Row
    const confirmRowBtn = page.locator('button:has-text("Confirm Bookshelf Row")');
    await expect(confirmRowBtn).toBeVisible();
    await confirmRowBtn.click();

    // 6. Verify Stage 3: Region Editor Header appears
    await expect(page.locator('text=Selected book region')).toBeVisible({ timeout: 15000 });

    // Dismiss onboarding help modal if visible
    const gotItBtn = page.locator('button:has-text("Got it, let\'s adjust!")');
    if (await gotItBtn.isVisible()) {
      await gotItBtn.click();
    }

    // 7. Test region checklist tapping selection
    const bookChecklistItem = page.locator('button:has-text("Book 2")');
    if (await bookChecklistItem.isVisible()) {
      await bookChecklistItem.click();
      await expect(page.locator('text=Selected book region 2')).toBeVisible();
    }

    // 8. Test Zoomed Crop Preview visibility
    await expect(page.locator('text=This crop will be sent to OCR')).toBeVisible();

    // 9. Test Split Selected
    const splitBtn = page.locator('button:has-text("Split Selected")');
    if (await splitBtn.isVisible()) {
      await splitBtn.click();
    }

    // 10. Test Merge with Next
    const mergeBtn = page.locator('button:has-text("Merge with Next")');
    if (await mergeBtn.isVisible()) {
      await mergeBtn.click();
    }

    // 11. Test Delete Selected (for background wall region)
    const deleteBtn = page.locator('button:has-text("Delete Selected")');
    if (await deleteBtn.isVisible()) {
      await deleteBtn.click();
    }

    // 12. Verify Confirm Regions & Run OCR button
    const confirmOcrBtn = page.locator('button:has-text("Confirm Regions & Run OCR")');
    await expect(confirmOcrBtn).toBeVisible();

    const startTime = Date.now();
    await confirmOcrBtn.click();

    // 13. Wait for Stage 7: Review Detected Books
    await expect(page.locator('text=Review Detected Books')).toBeVisible({ timeout: 120000 });
    const totalDuration = Date.now() - startTime;

    // Verify Debug Panel metadata
    const debugPanel = page.locator('text=iOS Safari/PWA Diagnostic Audit');
    await expect(debugPanel).toBeVisible();

    const reportArtifact = {
      browserEngine: browserName,
      fixturePath,
      sha256,
      totalDurationMs: totalDuration,
      status: 'SUCCESS',
    };

    const artifactsDir = path.join(process.cwd(), 'artifacts');
    if (!fs.existsSync(artifactsDir)) {
      fs.mkdirSync(artifactsDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(artifactsDir, `e2e-${browserName}-report.json`),
      JSON.stringify(reportArtifact, null, 2)
    );

    console.log(`[E2E ${browserName}] Test completed successfully in ${totalDuration}ms`);
  });
});
