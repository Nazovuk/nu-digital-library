import { expect, type Page } from '@playwright/test';

export const cardSelector = '[data-testid^="book-card-"]:not([data-testid^="book-card-checkbox-"])';
export const statuses = ['read', 'reading', 'want_to_read', 'to_buy'] as const;

export async function openLibrary(page: Page): Promise<void> {
  await page.goto('/library');
  await expect(page).toHaveURL(/\/library(?:\?|$)/);
  await expect(page.getByTestId('library-page').first()).toBeVisible();
}

export async function readCounts(page: Page): Promise<Record<'all' | (typeof statuses)[number], number>> {
  const result = {} as Record<'all' | (typeof statuses)[number], number>;
  for (const status of ['all', ...statuses] as const) {
    const raw = await page.getByTestId(`status-filter-${status}`).getAttribute('data-count');
    expect(raw, `missing ${status} relational count`).not.toBeNull();
    result[status] = Number(raw);
    expect(Number.isInteger(result[status])).toBe(true);
    expect(result[status]).toBeGreaterThanOrEqual(0);
  }
  return result;
}

export async function firstDetailPath(page: Page): Promise<string> {
  const href = await page.locator(cardSelector).first().getAttribute('href');
  expect(href).toMatch(/^\/library\/[0-9a-f-]+$/i);
  return href!;
}
