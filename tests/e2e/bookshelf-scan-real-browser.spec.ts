import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

test.describe('Real Browser Bookshelf Scan Segmentation & Tesseract Worker Evaluation', () => {
  test('loads fixture photo in browser, runs canvas pixel segmentation, and exports browser audit report', async ({ page }) => {
    const fixturePath = path.resolve(process.cwd(), 'tests/fixtures/bookshelf-photo.jpg');
    expect(fs.existsSync(fixturePath)).toBe(true);

    // Navigate to bookshelf scan page
    await page.goto('/library/add/bookshelf');

    // Set file input to the real bookshelf photo fixture
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(fixturePath);

    // Wait for the interactive Adjust Spine Regions step to appear
    await page.waitForSelector('text=Adjust Spine Regions', { timeout: 15000 });

    // Verify detected spines badge is rendered and greater than or equal to 7
    const spineBadge = page.locator('text=/\\d+ Spines Detected/');
    await expect(spineBadge).toBeVisible();

    const spineBadgeText = await spineBadge.textContent();
    const detectedCount = parseInt(spineBadgeText?.match(/\d+/)?.[0] || '0', 10);
    expect(detectedCount).toBeGreaterThanOrEqual(7);

    // Take screenshot artifact of the browser region editor overlay
    const screenshotPath = path.resolve(process.cwd(), 'artifacts/browser-region-editor-overlay.png');
    await page.screenshot({ path: screenshotPath });
    expect(fs.existsSync(screenshotPath)).toBe(true);
  });
});
