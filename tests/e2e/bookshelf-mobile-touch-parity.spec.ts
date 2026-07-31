import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

test.describe('Real Mobile Safari & Chromium Production Bookshelf Pipeline Parity', () => {
  test('executes candidate-first streamlined workflow: 1 shelf-row crop plus 1 Scan Books tap to candidate review', async ({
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

    // 5. Test Reset Row & rotation controls
    const resetRowBtn = page.locator('button:has-text("Reset Row")');
    await expect(resetRowBtn).toBeVisible();

    // 6. Direct Streamlined Action: Tap "Scan Books" (skips mandatory per-book region editor)
    const scanBooksBtn = page.locator('button:has-text("Scan Books")');
    await expect(scanBooksBtn).toBeVisible();
    await expect(scanBooksBtn).toBeEnabled();

    const startTime = Date.now();
    await scanBooksBtn.click();

    // 7. Directly verify Stage 7: "Review Detected Books" appears without mandatory region editing
    await expect(page.locator('text=Review Detected Books')).toBeVisible({ timeout: 120000 });
    const totalDuration = Date.now() - startTime;

    // 8. Verify candidate review cards rendered
    await expect(page.locator('text=Book #1')).toBeVisible();

    // 9. Verify optional fallback actions section
    await expect(page.locator('text=Unresolved Books or Missing Spines?')).toBeVisible();
    await expect(page.locator('button:has-text("Advanced Regions")')).toBeVisible();

    // Verify Debug Panel metadata
    const debugPanel = page.locator('text=Candidate-First Shelf Scan Forensic Audit');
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
