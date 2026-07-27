import { test, expect } from '@playwright/test';

test.describe('Production CSS Computed Layout & Styling Guard', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('verifies global stylesheet loads with 200 OK and applies Tailwind design system rules', async ({ page }) => {
    let cssLoaded = false;
    page.on('response', (response) => {
      if (response.url().includes('.css') && response.status() === 200) {
        cssLoaded = true;
      }
    });

    await page.goto('/library');
    await page.waitForLoadState('domcontentloaded');

    expect(cssLoaded).toBe(true);

    // 1. Verify header is flex/grid styled rather than browser-default block flow
    const header = page.locator('header');
    if (await header.isVisible()) {
      const headerDisplay = await header.evaluate((el) => window.getComputedStyle(el).display);
      expect(['flex', 'grid']).toContain(headerDisplay);
    }

    // 2. Verify Add Book button is styled with custom background & border-radius rather than plain link
    const addBtn = page.getByTestId('add-book-button');
    if (await addBtn.isVisible()) {
      const btnStyles = await addBtn.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        return {
          display: cs.display,
          backgroundColor: cs.backgroundColor,
          borderRadius: cs.borderRadius,
          textDecorationLine: cs.textDecorationLine,
        };
      });

      expect(btnStyles.display).toBe('inline-flex');
      expect(btnStyles.borderRadius).not.toBe('0px');
      expect(btnStyles.textDecorationLine).not.toBe('underline');
    }

    // 3. Verify page body is dark slate background rather than white default
    const bodyBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).not.toBe('rgb(255, 255, 255)');

    // 4. Verify book cards (if present) have bounded image height & object-fit cover
    const coverImgs = page.locator('img');
    const count = await coverImgs.count();
    if (count > 0) {
      const imgStyle = await coverImgs.first().evaluate((el) => window.getComputedStyle(el).objectFit);
      expect(imgStyle).toBe('cover');
    }
  });
});
