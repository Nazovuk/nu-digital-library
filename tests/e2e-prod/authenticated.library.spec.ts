import { test, expect } from './fixtures/readonly-test';
import { cardSelector, openLibrary, readCounts, statuses } from './support/library';

test.beforeEach(async ({ page }) => openLibrary(page));

test('renders truthful relational counts and cards', async ({ page }) => {
  await expect(page.getByTestId('search-input')).toBeVisible();
  await expect(page.getByTestId('sort-select-input')).toBeVisible();
  await expect(page.getByTestId('add-book-button')).toHaveAttribute('href', '/library/add');

  const counts = await readCounts(page);
  expect(counts.all).toBe(counts.read + counts.reading + counts.want_to_read + counts.to_buy);
  expect(await page.locator(cardSelector).count()).toBe(counts.all);
  await expect(page.getByTestId('empty-state')).toHaveCount(0);
});

test('status filters preserve badge-to-card truthfulness, including zero results', async ({ page }) => {
  const counts = await readCounts(page);

  for (const status of statuses) {
    await page.getByTestId(`status-filter-${status}`).click();
    await expect(page).toHaveURL(new RegExp(`[?&]status=${status}(?:&|$)`));
    const rendered = await page.locator(cardSelector).count();
    expect(rendered).toBe(counts[status]);
    if (counts[status] === 0) {
      await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-reason', 'status-empty');
    } else {
      await expect(page.getByTestId('empty-state')).toHaveCount(0);
    }
  }

  await page.getByTestId('status-filter-all').click();
  await expect(page.locator(cardSelector)).toHaveCount(counts.all);
});

test('search uses live card metadata and restores the full library', async ({ page }) => {
  const counts = await readCounts(page);
  const source = (await page.locator(cardSelector).first().getAttribute('data-search-text')) ?? '';
  const token = source.split(/[^\p{L}\p{N}]+/u).find((part) => part.length >= 3);
  expect(token, 'A meaningful token must exist in the first live card.').toBeTruthy();

  await page.getByTestId('search-input').fill(token!);
  await page.getByTestId('search-input').press('Enter');
  await expect(page).toHaveURL(/[?&]q=/);
  const matches = page.locator(cardSelector);
  expect(await matches.count()).toBeGreaterThan(0);
  for (let index = 0; index < (await matches.count()); index += 1) {
    await expect(matches.nth(index)).toHaveAttribute('data-search-text', new RegExp(token!, 'i'));
  }

  await page.getByTestId('search-clear-button').click();
  await expect(page.locator(cardSelector)).toHaveCount(counts.all);
});

test('all supported sort modes preserve entries and order the real DOM', async ({ page }) => {
  const counts = await readCounts(page);
  const collator = new Intl.Collator('tr-TR', { sensitivity: 'base', numeric: true });

  for (const sort of ['added_at', 'title', 'author', 'publication_year'] as const) {
    await page.getByTestId('sort-select-input').selectOption(sort);
    await expect(page.locator(cardSelector)).toHaveCount(counts.all);

    if (sort === 'title' || sort === 'author') {
      const attribute = sort === 'title' ? 'data-book-title' : 'data-sort-author';
      const values = await page.locator(cardSelector).evaluateAll((cards, name) =>
        cards.map((card) => card.getAttribute(name as string) ?? ''), attribute
      );
      const expected = [...values].sort(collator.compare);
      expect(values).toEqual(expected);
    } else if (sort === 'added_at') {
      const values = await page.locator(cardSelector).evaluateAll((cards) =>
        cards.map((card) => Date.parse(card.getAttribute('data-added-at') ?? ''))
      );
      expect(values.every(Number.isFinite)).toBe(true);
      expect(values).toEqual([...values].sort((left, right) => right - left));
    } else {
      const values = await page.locator(cardSelector).evaluateAll((cards) =>
        cards.map((card) => Number(card.getAttribute('data-publication-year')) || Number.NEGATIVE_INFINITY)
      );
      expect(values).toEqual([...values].sort((left, right) => right - left));
    }
  }
});

test('cards expose real cover, title, author and status DOM', async ({ page }) => {
  const cards = page.locator(cardSelector);
  expect(await cards.count()).toBeGreaterThan(0);

  for (let index = 0; index < Math.min(await cards.count(), 5); index += 1) {
    const card = cards.nth(index);
    await expect(card.getByTestId('book-card-cover')).toBeVisible();
    await expect(card.getByTestId('book-card-title')).not.toHaveText('');
    await expect(card.getByTestId('book-card-status')).not.toHaveText('');
    await expect(card).toHaveAttribute('href', /^\/library\/[0-9a-f-]+$/i);
    if ((await card.getAttribute('data-has-cover')) === 'true') {
      await expect(card.locator('img')).toHaveJSProperty('complete', true);
      expect(await card.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
  }
});
