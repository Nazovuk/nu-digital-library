import fs from 'node:fs/promises';
import { test, expect } from './fixtures/readonly-test';
import { openLibrary, readCounts } from './support/library';
import { SAFETY_SNAPSHOT_PATH } from './support/paths';

test('verify production library was not mutated', async ({ page }) => {
  const before = JSON.parse(await fs.readFile(SAFETY_SNAPSHOT_PATH, 'utf8')) as {
    counts: Record<string, number>;
  };
  await openLibrary(page);
  const after = await readCounts(page);
  expect(after, 'Production status counts changed during the read-only suite.').toEqual(before.counts);
  await fs.rm(SAFETY_SNAPSHOT_PATH, { force: true });
});
