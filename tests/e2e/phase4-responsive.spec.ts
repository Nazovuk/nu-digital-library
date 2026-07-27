import { test, expect } from '@playwright/test';

const viewports = [
  { width: 320, height: 568, name: '320px (iPhone SE 1st gen)' },
  { width: 360, height: 800, name: '360px (Galaxy S5)' },
  { width: 375, height: 812, name: '375px (iPhone SE 2nd gen)' },
  { width: 390, height: 844, name: '390px (iPhone 12/13/14)' },
  { width: 393, height: 852, name: '393px (iPhone 14 Pro)' },
  { width: 412, height: 915, name: '412px (Pixel 7)' },
  { width: 430, height: 932, name: '430px (iPhone 14 Pro Max)' },
  { width: 768, height: 1024, name: '768px (iPad Mini)' },
  { width: 1280, height: 800, name: '1280px (Desktop)' },
];

const routes = [
  '/library',
  '/library/add',
  '/library/add/barcode',
  '/library/add/cover',
  '/library/add/search',
  '/library/add/manual',
];

for (const vp of viewports) {
  test.describe(`Responsive Viewport Audit: ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const route of routes) {
      test(`no horizontal overflow & zero scrollX on ${route} at ${vp.width}px`, async ({ page }) => {
        await page.goto(route);
        await page.waitForLoadState('domcontentloaded');

        const metrics = await page.evaluate(() => {
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            scrollX: window.scrollX,
          };
        });

        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
        expect(metrics.scrollX).toBe(0);
      });
    }
  });
}
