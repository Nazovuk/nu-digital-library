// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryClientView } from '@/components/library/library-client-view';
import type { LibraryEntryWithBook } from '@/lib/queries/library';
import { getDictionary } from '@/lib/utils/i18n';

const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/actions/library', () => ({
  bulkRemoveLibraryEntriesAction: vi.fn(),
}));

const dict = getDictionary('en');
const entry: LibraryEntryWithBook = {
  id: '11111111-1111-4111-8111-111111111111',
  work_id: '22222222-2222-4222-8222-222222222222',
  status: 'reading',
  started_at: '2026-08-10',
  read_at: '2026-08-20',
  added_at: '2026-08-21T10:00:00Z',
  updated_at: '2026-08-21T10:00:00Z',
  share_token: 'test-token',
  is_shared: false,
  book: {
    id: '33333333-3333-4333-8333-333333333333',
    title: 'İnsan Sonrası',
    subtitle: null,
    description: null,
    cover_url: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
    publication_year: 2014,
    language: 'tr',
    publisher: 'Kolektif Kitap',
    primary_isbn: '9786055029272',
  },
  authors: [{ id: '44444444-4444-4444-8444-444444444444', name: 'Rosi Braidotti' }],
};

const populatedCounts = { all: 1, read: 0, reading: 1, want_to_read: 0, to_buy: 0 };
const emptyCounts = { all: 0, read: 0, reading: 0, want_to_read: 0, to_buy: 0 };

function renderLibrary({
  entries = [entry],
  counts = populatedCounts,
  currentStatus = null,
  currentQuery = '',
}: {
  entries?: LibraryEntryWithBook[];
  counts?: typeof populatedCounts;
  currentStatus?: LibraryEntryWithBook['status'] | null;
  currentQuery?: string;
} = {}) {
  return render(
    <LibraryClientView
      initialEntries={entries}
      initialCounts={counts}
      currentStatus={currentStatus}
      currentQuery={currentQuery}
      currentSort="added_at"
      userLocale="en"
      dict={dict}
      profileUsername="owner"
    />
  );
}

describe('Library V1.1A Batch 3 polish', () => {
  beforeEach(() => {
    push.mockClear();
    refresh.mockClear();
  });

  afterEach(() => cleanup());

  it('uses a mobile-first stacked utility toolbar with dominant search', () => {
    renderLibrary();
    const toolbar = screen.getByTestId('library-utility-toolbar');

    expect(toolbar.className).toContain('flex-col');
    expect(toolbar.className).toContain('sm:flex-row');
    expect(within(toolbar).getByRole('search')).toBeTruthy();
    expect(within(toolbar).getByTestId('search-input').className).toContain('h-11');
  });

  it('exposes status navigation with pressed and current semantics', () => {
    renderLibrary({ currentStatus: 'reading' });
    const navigation = screen.getByRole('navigation', { name: dict.library.title });
    const active = within(navigation).getByTestId('status-filter-reading');

    expect(active.getAttribute('aria-pressed')).toBe('true');
    expect(active.getAttribute('aria-current')).toBe('page');
    expect(active.getAttribute('data-count')).toBe('1');
  });

  it('keeps bulk controls and card selection affordances hidden by default', () => {
    renderLibrary();

    expect(screen.queryByTestId('selection-toolbar')).toBeNull();
    expect(screen.queryByTestId('bulk-delete-button')).toBeNull();
    expect(screen.queryByTestId('book-card-checkbox-' + entry.id)).toBeNull();
  });

  it('announces selected count and reveals delete only after selection', () => {
    renderLibrary();
    const selectMode = screen.getByTestId('toggle-selection-mode-button');
    expect(selectMode.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(selectMode);
    expect(selectMode.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('0');
    expect(screen.queryByTestId('bulk-delete-button')).toBeNull();

    fireEvent.click(screen.getByTestId('book-card-' + entry.id));
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('1');
    expect(screen.getByTestId('bulk-delete-button')).toBeTruthy();
  });

  it('keeps the default card identity to cover, title, author and status', () => {
    renderLibrary();
    const card = screen.getByTestId('book-card-' + entry.id);

    expect(within(card).getByTestId('book-card-cover')).toBeTruthy();
    expect(within(card).getByTestId('book-card-title').textContent).toBe('İnsan Sonrası');
    expect(within(card).getByTestId('book-card-author').textContent).toBe('Rosi Braidotti');
    expect(within(card).getByTestId('book-card-status').textContent).toBe(dict.status.reading);
    expect(card.getAttribute('href')).toBe('/library/' + entry.id);
  });

  it('uses the centralized status semantic class on cards', () => {
    renderLibrary();
    expect(screen.getByTestId('book-card-status').className).toContain('status-tone-reading');
  });

  it('distinguishes an empty library from no search results', () => {
    const empty = renderLibrary({ entries: [], counts: emptyCounts });
    expect(screen.getByTestId('empty-state').getAttribute('data-empty-reason')).toBe('library-empty');
    expect(screen.getByTestId('empty-state-add-book-button')).toBeTruthy();
    empty.unmount();

    renderLibrary({ entries: [], counts: populatedCounts, currentQuery: 'missing' });
    expect(screen.getByTestId('empty-state').getAttribute('data-empty-reason')).toBe('search-empty');
    expect(screen.queryByTestId('empty-state-add-book-button')).toBeNull();
  });

  it('avoids fixed-width overflow-risk classes in critical narrow toolbar structures', () => {
    renderLibrary();
    for (const element of [
      screen.getByTestId('library-status-row'),
      screen.getByTestId('library-utility-toolbar'),
    ]) {
      expect(element.className).not.toContain('w-screen');
      expect(element.className).not.toContain('min-w-max');
      expect(element.className).toContain('min-w-0');
    }
  });

  it('retains search, all four sorts and the Select control', () => {
    renderLibrary();
    expect(screen.getByTestId('search-input')).toBeTruthy();
    const sort = screen.getByTestId('sort-select-input') as HTMLSelectElement;
    expect([...sort.options].map((option) => option.value)).toEqual([
      'added_at',
      'title',
      'author',
      'publication_year',
    ]);
    expect(screen.getByTestId('toggle-selection-mode-button').textContent).toContain(
      dict.library.selectButton
    );
  });

  it('does not visibly add publisher, year, ISBN or lifecycle dates to the default card', () => {
    renderLibrary();
    const cardText = screen.getByTestId('book-card-' + entry.id).textContent ?? '';

    expect(cardText).not.toContain('Kolektif Kitap');
    expect(cardText).not.toContain('2014');
    expect(cardText).not.toContain('9786055029272');
    expect(cardText).not.toContain('2026');
  });
});
