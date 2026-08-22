import fs from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from './fixtures/readonly-test';
import { firstDetailPath, openLibrary, readCounts } from './support/library';
import { SAFETY_SNAPSHOT_PATH } from './support/paths';

test('capture production library safety baseline', async ({ page }) => {
  await openLibrary(page);
  const counts = await readCounts(page);
  expect(counts.all).toBe(counts.read + counts.reading + counts.want_to_read + counts.to_buy);
  expect(counts.all, 'Regression account must contain at least one real entry.').toBeGreaterThan(0);

  const sampleDetailPath = await firstDetailPath(page);
  await fs.mkdir(path.dirname(SAFETY_SNAPSHOT_PATH), { recursive: true });
  await fs.writeFile(SAFETY_SNAPSHOT_PATH, JSON.stringify({ counts, sampleDetailPath }), { mode: 0o600 });
});
