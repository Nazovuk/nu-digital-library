import fs from 'node:fs/promises';
import { test, expect } from './fixtures/readonly-test';
import { cardSelector } from './support/library';
import { SAFETY_SNAPSHOT_PATH } from './support/paths';

async function samplePath(): Promise<string> {
  const snapshot = JSON.parse(await fs.readFile(SAFETY_SNAPSHOT_PATH, 'utf8')) as { sampleDetailPath: string };
  return snapshot.sampleDetailPath;
}

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 812 },
  { name: 'narrow-mobile', width: 320, height: 700 },
];

for (const viewport of viewports) {
  test(`${viewport.name} keeps critical library, detail and add surfaces within the viewport`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const routes = ['/library', await samplePath(), '/library/add'];
    for (const route of routes) {
      await page.goto(route);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        `${route} has horizontal overflow at ${viewport.width}px`
      ).toBe(true);
    }
    await page.goto('/library');
    await expect(page.getByTestId('add-book-button')).toBeVisible();
    await expect(page.locator(cardSelector).first()).toBeVisible();
  });
}

test('critical controls have accessible names, unique IDs and keyboard focus', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByRole('search')).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveAttribute('placeholder', /.+/);
  await expect(page.getByTestId('sort-select-input')).toHaveAccessibleName(/.+/);
  await expect(page.getByTestId('add-book-button')).toHaveAccessibleName(/.+/);

  const duplicateIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll<HTMLElement>('[id]')].map((element) => element.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(duplicateIds).toEqual([]);

  await page.keyboard.press('Tab');
  for (let index = 0; index < 20; index += 1) {
    const focused = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      return active?.matches('[data-testid="search-input"], [data-testid="sort-select-input"], [data-testid="add-book-button"], [data-testid^="book-card-"]') ?? false;
    });
    if (focused) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Keyboard focus did not reach a critical library control.');
});
