import fs from 'node:fs/promises';
import { test, expect } from './fixtures/readonly-test';
import { SAFETY_SNAPSHOT_PATH } from './support/paths';

async function samplePath(): Promise<string> {
  const snapshot = JSON.parse(await fs.readFile(SAFETY_SNAPSHOT_PATH, 'utf8')) as { sampleDetailPath: string };
  return snapshot.sampleDetailPath;
}

test('real detail route renders lifecycle, metadata and share entry points without invoking writes', async ({ page }) => {
  await page.goto(await samplePath());
  const detail = page.getByTestId('book-detail-page');
  await expect(detail).toBeVisible();
  await expect(page.getByTestId('book-detail-title')).not.toHaveText('');
  await expect(page.getByTestId('book-detail-author')).not.toHaveText('');
  await expect(page.getByTestId('book-detail-cover')).toBeVisible();
  await expect(page.getByTestId('share-book-button')).toBeVisible();
  await expect(page.getByTestId('status-lifecycle-card')).toBeVisible();

  const status = await detail.getAttribute('data-status');
  const expectedField = status === 'reading' ? 'started_at' : status === 'read' ? 'read_at' : 'added_at';
  await expect(page.getByTestId('status-lifecycle-card')).toHaveAttribute('data-lifecycle-field', expectedField);

  const metadata = page.getByTestId('core-metadata-card');
  const findMetadata = page.getByTestId('find-metadata-button');
  expect((await metadata.count()) + (await findMetadata.count())).toBeGreaterThan(0);
});

test('add hub exposes all five ingestion routes but performs no ingestion', async ({ page }) => {
  await page.goto('/library/add');
  await expect(page.getByTestId('add-book-hub')).toBeVisible();
  for (const href of [
    '/library/add/barcode',
    '/library/add/bookshelf',
    '/library/add/cover',
    '/library/add/search',
    '/library/add/manual',
  ]) {
    await expect(page.locator(`a[href="${href}"]`)).toBeVisible();
  }
});

test('profile exposes exactly one current privacy state and owner sharing control', async ({ page }) => {
  await page.goto('/profile');
  const privateButton = page.getByTestId('profile-visibility-private');
  const publicButton = page.getByTestId('profile-visibility-public');
  await expect(privateButton).toBeVisible();
  await expect(publicButton).toBeVisible();
  const states = await Promise.all([privateButton, publicButton].map((button) => button.getAttribute('aria-pressed')));
  expect(states.filter((state) => state === 'true')).toHaveLength(1);

  await page.goto('/library');
  await expect(page.getByTestId('share-library-button')).toBeVisible();
});
