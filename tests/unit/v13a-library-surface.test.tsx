// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type React from 'react';
import { LibraryClientView } from '@/components/library/library-client-view';
import type { LibraryEntryWithBook } from '@/lib/queries/library';
import { getDictionary } from '@/lib/utils/i18n';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/actions/library', () => ({ bulkOrganizeLibraryEntriesAction: vi.fn() }));

const dict = getDictionary('en');
const entry: LibraryEntryWithBook = {
  id: 'entry-1', work_id: 'work-1', status: 'reading', started_at: null, read_at: null,
  added_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', share_token: 'secret', is_shared: false,
  book: { id: 'book-1', title: 'A very long title that remains bounded', subtitle: null, description: null, cover_url: null, publication_year: null, language: 'en', publisher: null, primary_isbn: null },
  authors: [{ id: 'author-1', name: 'Author' }],
};
const counts = { all: 1, read: 0, reading: 1, want_to_read: 0, to_buy: 0 };

function renderLibrary(overrides: Partial<React.ComponentProps<typeof LibraryClientView>> = {}) {
  return render(<LibraryClientView initialEntries={[entry]} initialCounts={counts} currentStatus={null} currentQuery="" currentSort="added_at" userLocale="en" dict={dict} profileUsername="owner" {...overrides} />);
}

describe('V1.3A optimized Library surface', () => {
  afterEach(() => { cleanup(); push.mockClear(); });

  it('keeps the full-width Library identity row', () => {
    renderLibrary();
    expect(screen.getByTestId('library-identity-row')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /My Library/ })).toBeTruthy();
  });

  it('keeps all five status filters and their counts', () => {
    renderLibrary();
    const nav = screen.getByRole('navigation', { name: dict.library.title });
    expect(within(nav).getByTestId('status-filter-all').getAttribute('data-count')).toBe('1');
    expect(within(nav).getByTestId('status-filter-reading').textContent).toContain('1');
    expect(within(nav).getByTestId('status-filter-read')).toBeTruthy();
    expect(within(nav).getByTestId('status-filter-want_to_read')).toBeTruthy();
    expect(within(nav).getByTestId('status-filter-to_buy')).toBeTruthy();
  });

  it('adds Insights as a distinct link without a status query', () => {
    renderLibrary();
    const link = screen.getByTestId('library-insights-link');
    expect(link.getAttribute('href')).toBe('/library/insights');
    expect(link.getAttribute('href')).not.toContain('status=');
    expect(link.textContent).toContain(dict.insights.title);
  });

  it('removes Library Health from the primary Library surface while retaining sharing', () => {
    renderLibrary();
    expect(screen.queryByTestId('library-health-link')).toBeNull();
    expect(screen.getByTestId('share-library-button')).toBeTruthy();
  });

  it('does not mark Insights current on the Library route', () => {
    renderLibrary();
    expect(screen.getByTestId('library-insights-link').getAttribute('aria-current')).toBeNull();
  });

  it('keeps Search, Filters, Sort and Select in one desktop toolbar', () => {
    renderLibrary();
    const toolbar = screen.getByTestId('library-utility-toolbar');
    expect(within(toolbar).getByRole('search')).toBeTruthy();
    expect(within(toolbar).getByTestId('library-filters-button')).toBeTruthy();
    expect(within(toolbar).getByTestId('sort-select')).toBeTruthy();
    expect(within(toolbar).getByTestId('toggle-selection-mode-button')).toBeTruthy();
    expect(toolbar.className).toContain('sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]');
  });

  it('keeps the mobile toolbar single-column with no lonely Filters row', () => {
    renderLibrary();
    const toolbar = screen.getByTestId('library-utility-toolbar');
    expect(toolbar.className).toContain('flex-col');
    expect(toolbar.className).toContain('grid-cols-1');
    const controls = within(toolbar).getByTestId('library-toolbar-controls');
    expect(controls.className).toContain('items-center');
    expect(controls.querySelector('[data-testid="library-filters-button"]')).toBeTruthy();
    expect(controls.querySelector('[data-testid="sort-select"]')).toBeTruthy();
    expect(controls.querySelector('[data-testid="toggle-selection-mode-button"]')).toBeTruthy();
  });

  it('keeps Sort compact and full-width only on narrow screens', () => {
    renderLibrary();
    const sort = screen.getByTestId('sort-select');
    expect(sort.className).toContain('sm:w-40');
    expect(sort.className).toContain('w-full');
  });

  it('keeps the Select control compact on desktop', () => {
    renderLibrary();
    const select = screen.getByTestId('toggle-selection-mode-button');
    expect(select.className).toContain('sm:w-auto');
    expect(select.textContent).toContain(dict.library.selectButton);
  });

  it('keeps cover, title, author and status as the card identity', () => {
    renderLibrary();
    const card = screen.getByTestId('book-card-entry-1');
    expect(within(card).getByTestId('book-card-cover')).toBeTruthy();
    expect(within(card).getByTestId('book-card-title')).toBeTruthy();
    expect(within(card).getByTestId('book-card-author')).toBeTruthy();
    expect(within(card).getByTestId('book-card-status')).toBeTruthy();
  });

  it('uses a denser five-column desktop grid without changing card structure', () => {
    renderLibrary();
    const grid = screen.getByTestId('book-grid');
    expect(grid.className).toContain('lg:grid-cols-5');
    expect(grid.className).toContain('gap-5');
    expect(screen.getByTestId('book-card-entry-1')).toBeTruthy();
  });

  it('keeps the organization filter query controls intact', () => {
    renderLibrary();
    expect(screen.getByTestId('library-filters-button')).toBeTruthy();
    expect(screen.queryByTestId('library-filter-panel')).toBeNull();
  });

  it('preserves a single empty-state surface when the library has no books', () => {
    renderLibrary({ initialEntries: [], initialCounts: { all: 0, read: 0, reading: 0, want_to_read: 0, to_buy: 0 } });
    expect(screen.getByTestId('empty-state')).toBeTruthy();
    expect(screen.queryByTestId('book-grid')).toBeNull();
  });
});
