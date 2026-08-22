// @vitest-environment node

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryClientView } from '@/components/library/library-client-view';
import type { LibraryEntryWithBook, LibraryQueryParams } from '@/lib/queries/library';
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

type Status = LibraryEntryWithBook['status'];

const counts = {
  all: 29,
  read: 7,
  reading: 2,
  want_to_read: 19,
  to_buy: 1,
};

function makeEntry(index: number, status: Status): LibraryEntryWithBook {
  const isInsanSonrasi = index === 1;
  return {
    id: `entry-${index}`,
    work_id: `work-${index}`,
    status,
    started_at: status === 'reading' && index % 2 === 0 ? '2026-08-10' : null,
    read_at: status === 'read' ? '2026-08-20' : null,
    added_at: `2026-08-${String((index % 20) + 1).padStart(2, '0')}T10:00:00Z`,
    updated_at: '2026-08-21T10:00:00Z',
    share_token: `token-${index}`,
    is_shared: false,
    book: {
      id: `book-${index}`,
      title: isInsanSonrasi ? 'İnsan Sonrası' : `Book ${String(index).padStart(2, '0')}`,
      subtitle: null,
      description: null,
      cover_url: isInsanSonrasi
        ? 'https://covers.openlibrary.org/b/id/12130524-L.jpg'
        : null,
      publication_year: isInsanSonrasi ? 2014 : 2000 + (index % 20),
      language: isInsanSonrasi ? 'tr' : 'en',
      publisher: isInsanSonrasi ? 'Kolektif Kitap' : 'Test Publisher',
      primary_isbn: isInsanSonrasi ? '9786055029272' : null,
    },
    authors: [
      {
        id: `author-${index}`,
        name: isInsanSonrasi ? 'Rosi Braidotti' : `Author ${index}`,
      },
    ],
  };
}

const entries: LibraryEntryWithBook[] = [
  ...Array.from({ length: 19 }, (_, i) => makeEntry(i + 1, 'want_to_read')),
  ...Array.from({ length: 7 }, (_, i) => makeEntry(i + 20, 'read')),
  ...Array.from({ length: 2 }, (_, i) => makeEntry(i + 27, 'reading')),
  makeEntry(29, 'to_buy'),
];

const dict = getDictionary('en');

function renderLibrary(
  initialEntries: LibraryEntryWithBook[],
  currentStatus: Status | null = null,
  currentQuery = '',
  currentSort: LibraryQueryParams['sort'] = 'added_at'
) {
  return renderToStaticMarkup(
    <LibraryClientView
      initialEntries={initialEntries}
      initialCounts={counts}
      currentStatus={currentStatus}
      currentQuery={currentQuery}
      currentSort={currentSort}
      userLocale="en"
      dict={dict}
      profileUsername="owner"
    />
  );
}

function renderedCardCount(markup: string): number {
  return (markup.match(/data-testid="book-card-entry-/g) || []).length;
}

describe('LibraryClientView production-distribution regression', () => {
  beforeEach(() => {
    push.mockClear();
    refresh.mockClear();
  });

  it('renders the real card grid for all five status collections', () => {
    const allMarkup = renderLibrary(entries);
    expect(renderedCardCount(allMarkup)).toBe(29);
    expect(allMarkup).not.toContain('data-testid="empty-state"');

    for (const [status, expected] of [
      ['read', 7],
      ['reading', 2],
      ['want_to_read', 19],
      ['to_buy', 1],
    ] as const) {
      const statusEntries = entries.filter((entry) => entry.status === status);
      const statusMarkup = renderLibrary(statusEntries, status);
      expect(renderedCardCount(statusMarkup)).toBe(expected);
      expect(statusMarkup).not.toContain('data-testid="empty-state"');
    }
  });

  it('preserves the collection for empty search, search/clear, and every sort', () => {
    const serverFilteredEntries = entries.filter((entry) => entry.book.title === 'İnsan Sonrası');
    const searchMarkup = renderLibrary(serverFilteredEntries, null, 'insan');
    expect(renderedCardCount(searchMarkup)).toBe(1);
    expect(searchMarkup).toContain('İnsan Sonrası');

    const clearedMarkup = renderLibrary(entries);
    expect(renderedCardCount(clearedMarkup)).toBe(29);

    for (const sort of ['added_at', 'title', 'publication_year', 'author'] as const) {
      const sortedMarkup = renderLibrary([...entries], null, '', sort);
      expect(renderedCardCount(sortedMarkup)).toBe(29);
    }
  });

  it('trusts the server result instead of independently reconstructing filters', () => {
    const serverResult = [entries[1]];
    const markup = renderLibrary(serverResult, null, 'a query not present on this card');
    expect(renderedCardCount(markup)).toBe(1);
    expect(markup).toContain(serverResult[0].book.title);
  });

  it('keeps both Reading cards regardless of started_at presence', () => {
    const readingEntries = entries.filter((entry) => entry.status === 'reading');
    expect(readingEntries.some((entry) => entry.started_at === null)).toBe(true);
    expect(readingEntries.some((entry) => entry.started_at !== null)).toBe(true);

    const readingMarkup = renderLibrary(readingEntries, 'reading');
    expect(renderedCardCount(readingMarkup)).toBe(2);
  });
});
