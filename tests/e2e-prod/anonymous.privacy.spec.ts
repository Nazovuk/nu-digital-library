import fs from 'node:fs/promises';
import { test, expect } from './fixtures/readonly-test';
import { cardSelector } from './support/library';
import { SAFETY_SNAPSHOT_PATH } from './support/paths';

test('anonymous visitors cannot read owner library or detail routes', async ({ page }) => {
  await page.goto('/library');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.locator(cardSelector)).toHaveCount(0);

  const snapshot = JSON.parse(await fs.readFile(SAFETY_SNAPSHOT_PATH, 'utf8')) as { sampleDetailPath: string };
  await page.goto(snapshot.sampleDetailPath);
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByTestId('book-detail-page')).toHaveCount(0);
});

test('invalid public identifiers reveal no owner controls or private entries', async ({ page }) => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  for (const route of [`/b/${unknown}`, `/u/${unknown}`]) {
    await page.goto(route);
    await expect(page.getByTestId('share-book-button')).toHaveCount(0);
    await expect(page.getByTestId('remove-book-button')).toHaveCount(0);
    await expect(page.getByTestId('toggle-selection-mode-button')).toHaveCount(0);
  }
});
