import { describe, it, expect } from 'vitest';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import type { LibraryEntryWithBook } from '@/lib/queries/library';

describe('Library Page & Query Pipeline Integration Contract', () => {
  const createMockEntry = (
    id: string,
    title: string,
    authors: string[],
    status: 'want_to_read' | 'reading' | 'read' | 'to_buy',
    publication_year: number = 2020,
    started_at: string | null = null,
    read_at: string | null = null,
    added_at: string = '2026-08-01T10:00:00Z'
  ): LibraryEntryWithBook => ({
    id,
    work_id: `work-${id}`,
    status,
    started_at,
    read_at,
    added_at,
    updated_at: added_at,
    share_token: `token-${id}`,
    is_shared: false,
    book: {
      id: `book-${id}`,
      title,
      subtitle: null,
      description: null,
      cover_url: `https://covers.openlibrary.org/b/id/${id}.jpg`,
      publication_year,
      language: 'tr',
      publisher: 'Test Publisher',
      primary_isbn: `978000000000${id}`,
    },
    authors: authors.map((name, i) => ({ id: `auth-${id}-${i}`, name })),
  });

  // Exactly matches production distribution: 29 total (19 want_to_read, 7 read, 2 reading, 1 to_buy)
  const productionEntries: LibraryEntryWithBook[] = [
    // 19 want_to_read
    createMockEntry('w1', 'İnsan Sonrası', ['Rosi Braidotti'], 'want_to_read', 2014),
    createMockEntry('w2', 'Sapiens', ['Yuval Noah Harari'], 'want_to_read', 2015),
    createMockEntry('w3', 'Homo Deus', ['Yuval Noah Harari'], 'want_to_read', 2017),
    createMockEntry('w4', '21 Lessons for the 21st Century', ['Yuval Noah Harari'], 'want_to_read', 2018),
    createMockEntry('w5', 'Cosmos', ['Carl Sagan'], 'want_to_read', 1980),
    createMockEntry('w6', 'The Demon-Haunted World', ['Carl Sagan'], 'want_to_read', 1995),
    createMockEntry('w7', 'Pale Blue Dot', ['Carl Sagan'], 'want_to_read', 1994),
    createMockEntry('w8', 'A Brief History of Time', ['Stephen Hawking'], 'want_to_read', 1988),
    createMockEntry('w9', 'The Universe in a Nutshell', ['Stephen Hawking'], 'want_to_read', 2001),
    createMockEntry('w10', 'The Selfish Gene', ['Richard Dawkins'], 'want_to_read', 1976),
    createMockEntry('w11', 'The God Delusion', ['Richard Dawkins'], 'want_to_read', 2006),
    createMockEntry('w12', 'The Blind Watchmaker', ['Richard Dawkins'], 'want_to_read', 1986),
    createMockEntry('w13', 'Guns, Germs, and Steel', ['Jared Diamond'], 'want_to_read', 1997),
    createMockEntry('w14', 'Collapse', ['Jared Diamond'], 'want_to_read', 2005),
    createMockEntry('w15', 'Upheaval', ['Jared Diamond'], 'want_to_read', 2019),
    createMockEntry('w16', 'Thinking, Fast and Slow', ['Daniel Kahneman'], 'want_to_read', 2011),
    createMockEntry('w17', 'Noise', ['Daniel Kahneman'], 'want_to_read', 2021),
    createMockEntry('w18', 'Blink', ['Malcolm Gladwell'], 'want_to_read', 2005),
    createMockEntry('w19', 'Outliers', ['Malcolm Gladwell'], 'want_to_read', 2008),

    // 7 read
    createMockEntry('r1', 'War Horse', ['Michael Morpurgo'], 'read', 1982, '2026-07-01', '2026-07-10'),
    createMockEntry('r2', '1984', ['George Orwell'], 'read', 1949, null, '2026-07-15'),
    createMockEntry('r3', 'Animal Farm', ['George Orwell'], 'read', 1945, null, '2026-07-20'),
    createMockEntry('r4', 'Brave New World', ['Aldous Huxley'], 'read', 1932, null, '2026-07-25'),
    createMockEntry('r5', 'Fahrenheit 451', ['Ray Bradbury'], 'read', 1953, null, '2026-07-28'),
    createMockEntry('r6', 'The Hobbit', ['J.R.R. Tolkien'], 'read', 1937, null, '2026-08-01'),
    createMockEntry('r7', 'The Fellowship of the Ring', ['J.R.R. Tolkien'], 'read', 1954, null, '2026-08-05'),

    // 2 reading
    createMockEntry('g1', 'Dune', ['Frank Herbert'], 'reading', 1965, '2026-08-10', null),
    createMockEntry('g2', 'Kürk Mantolu Madonna', ['Sabahattin Ali'], 'reading', 1943, null, null),

    // 1 to_buy
    createMockEntry('b1', 'Körlük', ['Jose Saramago'], 'to_buy', 1995, null, null),
  ];

  // Simulates server-side query + client-side view resolution
  const simulateLibraryPage = (
    allEntries: LibraryEntryWithBook[],
    searchParams: { status?: string; q?: string; sort?: string }
  ) => {
    const currentStatus = ['read', 'reading', 'want_to_read', 'to_buy'].includes(searchParams.status || '')
      ? (searchParams.status as 'read' | 'reading' | 'want_to_read' | 'to_buy')
      : null;
    const currentQuery = searchParams.q || '';
    const currentSort = searchParams.sort || 'added_at';

    // 1. Server query level (filter by status if present, sort)
    const queryResults = currentStatus
      ? allEntries.filter((e) => e.status === currentStatus)
      : [...allEntries];

    if (currentSort === 'title') {
      queryResults.sort((a, b) => a.book.title.localeCompare(b.book.title, 'tr-TR'));
    } else if (currentSort === 'publication_year') {
      queryResults.sort((a, b) => (b.book.publication_year || 0) - (a.book.publication_year || 0));
    } else if (currentSort === 'author') {
      queryResults.sort((a, b) => (a.authors[0]?.name || '').localeCompare(b.authors[0]?.name || '', 'tr-TR'));
    }

    // 2. Client search resolution
    const searchResult = filterAndRankLibraryEntries(queryResults, currentQuery, (e) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors.map((a) => a.name),
      publisher: e.book.publisher,
    }));

    const counts = {
      all: allEntries.length,
      read: allEntries.filter((e) => e.status === 'read').length,
      reading: allEntries.filter((e) => e.status === 'reading').length,
      want_to_read: allEntries.filter((e) => e.status === 'want_to_read').length,
      to_buy: allEntries.filter((e) => e.status === 'to_buy').length,
    };

    return {
      displayedCards: searchResult.matches,
      counts,
      suggestion: searchResult.suggestion,
      hasEmptyState: searchResult.matches.length === 0,
    };
  };

  it('1. /library (All Books) renders 29 cards with badge 29 and no empty state', () => {
    const res = simulateLibraryPage(productionEntries, {});
    expect(res.counts.all).toBe(29);
    expect(res.displayedCards.length).toBe(29);
    expect(res.hasEmptyState).toBe(false);
  });

  it('2. /library?status=want_to_read renders 19 cards with badge 19 and no empty state', () => {
    const res = simulateLibraryPage(productionEntries, { status: 'want_to_read' });
    expect(res.counts.want_to_read).toBe(19);
    expect(res.displayedCards.length).toBe(19);
    expect(res.displayedCards.every((c) => c.status === 'want_to_read')).toBe(true);
    expect(res.hasEmptyState).toBe(false);
  });

  it('3. /library?status=read renders 7 cards with badge 7', () => {
    const res = simulateLibraryPage(productionEntries, { status: 'read' });
    expect(res.counts.read).toBe(7);
    expect(res.displayedCards.length).toBe(7);
    expect(res.displayedCards.every((c) => c.status === 'read')).toBe(true);
  });

  it('4. /library?status=reading renders 2 cards with badge 2', () => {
    const res = simulateLibraryPage(productionEntries, { status: 'reading' });
    expect(res.counts.reading).toBe(2);
    expect(res.displayedCards.length).toBe(2);
    expect(res.displayedCards.every((c) => c.status === 'reading')).toBe(true);
  });

  it('5. /library?status=to_buy renders 1 card with badge 1', () => {
    const res = simulateLibraryPage(productionEntries, { status: 'to_buy' });
    expect(res.counts.to_buy).toBe(1);
    expect(res.displayedCards.length).toBe(1);
    expect(res.displayedCards[0].book.title).toBe('Körlük');
  });

  it('6. Empty search string (q="") behaves identically to no q parameter', () => {
    const resNoQ = simulateLibraryPage(productionEntries, { status: 'want_to_read' });
    const resEmptyQ = simulateLibraryPage(productionEntries, { status: 'want_to_read', q: '' });
    const resSpaceQ = simulateLibraryPage(productionEntries, { status: 'want_to_read', q: '   ' });

    expect(resNoQ.displayedCards.length).toBe(19);
    expect(resEmptyQ.displayedCards.length).toBe(19);
    expect(resSpaceQ.displayedCards.length).toBe(19);
  });

  it('7. Search q=insan finds İnsan Sonrası and clearing restores collection', () => {
    const searchRes = simulateLibraryPage(productionEntries, { q: 'insan' });
    expect(searchRes.displayedCards.length).toBe(1);
    expect(searchRes.displayedCards[0].book.title).toBe('İnsan Sonrası');

    const clearedRes = simulateLibraryPage(productionEntries, { q: '' });
    expect(clearedRes.displayedCards.length).toBe(29);
  });

  it('8. Sorting by title, publication_year, or author returns all 29 books correctly ordered', () => {
    const titleSort = simulateLibraryPage(productionEntries, { sort: 'title' });
    expect(titleSort.displayedCards.length).toBe(29);
    expect(titleSort.displayedCards[0].book.title).toBe('1984');

    const yearSort = simulateLibraryPage(productionEntries, { sort: 'publication_year' });
    expect(yearSort.displayedCards.length).toBe(29);
    expect(yearSort.displayedCards[0].book.publication_year).toBe(2021);

    const authorSort = simulateLibraryPage(productionEntries, { sort: 'author' });
    expect(authorSort.displayedCards.length).toBe(29);
    expect(authorSort.displayedCards[0].authors[0].name).toBe('Aldous Huxley');
  });
});
