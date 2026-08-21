import { describe, it, expect } from 'vitest';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import type { LibraryEntryWithBook } from '@/lib/queries/library';

describe('Library Status Filtering & Search Composition Regression Suite', () => {
  const createMockEntry = (
    id: string,
    title: string,
    authors: string[],
    status: 'want_to_read' | 'reading' | 'read' | 'to_buy',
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
      publication_year: 2020,
      language: 'tr',
      publisher: 'Test Publisher',
      primary_isbn: `978000000000${id}`,
    },
    authors: authors.map((name, i) => ({ id: `auth-${id}-${i}`, name })),
  });

  // Mixed fixture containing 2 want_to_read, 2 read, 2 reading, 1 to_buy (total 7)
  const mixedFixture: LibraryEntryWithBook[] = [
    createMockEntry('w1', 'İnsan Sonrası', ['Rosi Braidotti'], 'want_to_read', null, null, '2026-08-01T00:00:00Z'),
    createMockEntry('w2', 'Sapiens', ['Yuval Noah Harari'], 'want_to_read', null, null, '2026-08-02T00:00:00Z'),
    createMockEntry('r1', 'War Horse', ['Michael Morpurgo'], 'read', '2026-07-01', '2026-07-10', '2026-06-01T00:00:00Z'),
    createMockEntry('r2', '1984', ['George Orwell'], 'read', null, '2026-07-15', '2026-06-05T00:00:00Z'),
    createMockEntry('g1', 'Dune', ['Frank Herbert'], 'reading', '2026-08-10', null, '2026-07-20T00:00:00Z'),
    createMockEntry('g2', 'Kürk Mantolu Madonna', ['Sabahattin Ali'], 'reading', null, null, '2026-07-22T00:00:00Z'),
    createMockEntry('b1', 'Körlük', ['Jose Saramago'], 'to_buy', null, null, '2026-08-05T00:00:00Z'),
  ];

  // Helper simulating the exact library filtering pipeline
  const filterLibrary = (
    allEntries: LibraryEntryWithBook[],
    activeStatus: 'want_to_read' | 'reading' | 'read' | 'to_buy' | null,
    searchQuery: string
  ) => {
    // 1. Status filter
    const statusFiltered = activeStatus
      ? allEntries.filter((e) => e.status === activeStatus)
      : allEntries;

    // 2. Search filter (filterAndRankLibraryEntries)
    const searchResult = filterAndRankLibraryEntries(statusFiltered, searchQuery, (e) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors.map((a) => a.name),
      publisher: e.book.publisher,
    }));

    return searchResult.matches;
  };

  const computeCounts = (entries: LibraryEntryWithBook[]) => ({
    all: entries.length,
    read: entries.filter((e) => e.status === 'read').length,
    reading: entries.filter((e) => e.status === 'reading').length,
    want_to_read: entries.filter((e) => e.status === 'want_to_read').length,
    to_buy: entries.filter((e) => e.status === 'to_buy').length,
  });

  it('1. All Books returns all fixture entries', () => {
    const cards = filterLibrary(mixedFixture, null, '');
    expect(cards.length).toBe(7);
  });

  it('2. Read returns only read', () => {
    const cards = filterLibrary(mixedFixture, 'read', '');
    expect(cards.length).toBe(2);
    expect(cards.every((c) => c.status === 'read')).toBe(true);
    expect(cards.map((c) => c.book.title)).toEqual(['War Horse', '1984']);
  });

  it('3. Reading returns only reading', () => {
    const cards = filterLibrary(mixedFixture, 'reading', '');
    expect(cards.length).toBe(2);
    expect(cards.every((c) => c.status === 'reading')).toBe(true);
    expect(cards.map((c) => c.book.title)).toEqual(['Dune', 'Kürk Mantolu Madonna']);
  });

  it('4. Want to Read returns only want_to_read', () => {
    const cards = filterLibrary(mixedFixture, 'want_to_read', '');
    expect(cards.length).toBe(2);
    expect(cards.every((c) => c.status === 'want_to_read')).toBe(true);
    expect(cards.map((c) => c.book.title)).toEqual(['İnsan Sonrası', 'Sapiens']);
  });

  it('5. To Buy returns only to_buy', () => {
    const cards = filterLibrary(mixedFixture, 'to_buy', '');
    expect(cards.length).toBe(1);
    expect(cards.every((c) => c.status === 'to_buy')).toBe(true);
    expect(cards[0].book.title).toBe('Körlük');
  });

  it('6. Badge counts equal the corresponding rendered collection sizes', () => {
    const counts = computeCounts(mixedFixture);
    expect(filterLibrary(mixedFixture, null, '').length).toBe(counts.all);
    expect(filterLibrary(mixedFixture, 'read', '').length).toBe(counts.read);
    expect(filterLibrary(mixedFixture, 'reading', '').length).toBe(counts.reading);
    expect(filterLibrary(mixedFixture, 'want_to_read', '').length).toBe(counts.want_to_read);
    expect(filterLibrary(mixedFixture, 'to_buy', '').length).toBe(counts.to_buy);
  });

  it('7. Empty search does not remove entries', () => {
    const wantToReadEmpty = filterLibrary(mixedFixture, 'want_to_read', '');
    const wantToReadSpaces = filterLibrary(mixedFixture, 'want_to_read', '   ');
    expect(wantToReadEmpty.length).toBe(2);
    expect(wantToReadSpaces.length).toBe(2);
  });

  it('8. Search + status returns correct intersection', () => {
    const wantToReadInsan = filterLibrary(mixedFixture, 'want_to_read', 'insan');
    expect(wantToReadInsan.length).toBe(1);
    expect(wantToReadInsan[0].book.title).toBe('İnsan Sonrası');

    // Searching for War Horse under Want to Read returns 0 cards (War Horse is Read)
    const wantToReadWarHorse = filterLibrary(mixedFixture, 'want_to_read', 'war horse');
    expect(wantToReadWarHorse.length).toBe(0);

    // Searching for War Horse under Read returns 1 card
    const readWarHorse = filterLibrary(mixedFixture, 'read', 'war horse');
    expect(readWarHorse.length).toBe(1);
    expect(readWarHorse[0].book.title).toBe('War Horse');
  });

  it('9. Clearing search restores all cards for active status', () => {
    const searchActive = filterLibrary(mixedFixture, 'want_to_read', 'insan');
    expect(searchActive.length).toBe(1);

    const clearedSearch = filterLibrary(mixedFixture, 'want_to_read', '');
    expect(clearedSearch.length).toBe(2);
  });

  it('10. started_at presence/absence does not affect status filtering', () => {
    const readingWithDate = mixedFixture.find((e) => e.id === 'g1')!;
    const readingWithoutDate = mixedFixture.find((e) => e.id === 'g2')!;
    expect(readingWithDate.started_at).toBe('2026-08-10');
    expect(readingWithoutDate.started_at).toBeNull();

    const readingCards = filterLibrary(mixedFixture, 'reading', '');
    expect(readingCards).toContainEqual(readingWithDate);
    expect(readingCards).toContainEqual(readingWithoutDate);
  });

  it('11. read_at presence/absence does not affect status filtering', () => {
    const readCards = filterLibrary(mixedFixture, 'read', '');
    expect(readCards.length).toBe(2);
    expect(readCards.map((c) => c.id)).toEqual(['r1', 'r2']);
  });

  it('12. added_at does not affect status filtering', () => {
    const allCards = filterLibrary(mixedFixture, null, '');
    expect(allCards.length).toBe(7);
  });

  it('13. Card rendering receives the complete matching entry', () => {
    const cards = filterLibrary(mixedFixture, 'want_to_read', '');
    const insanSonrasi = cards.find((c) => c.book.title === 'İnsan Sonrası')!;
    expect(insanSonrasi).toBeDefined();
    expect(insanSonrasi.book.cover_url).toBe('https://covers.openlibrary.org/b/id/w1.jpg');
    expect(insanSonrasi.authors[0].name).toBe('Rosi Braidotti');
    expect(insanSonrasi.book.primary_isbn).toBe('978000000000w1');
  });

  it('14. No status can accidentally compare against human-readable UI label', () => {
    const invalidStatusCheck = filterLibrary(mixedFixture, 'Want to Read' as unknown as 'want_to_read', '');
    expect(invalidStatusCheck.length).toBe(0);
  });

  it('15. Exact Production Distribution (29 / 7 / 2 / 19 / 1) yields 19 Want to Read cards when search is empty', () => {
    const productionDistribution: LibraryEntryWithBook[] = [];

    // 19 want_to_read
    for (let i = 1; i <= 19; i++) {
      productionDistribution.push(createMockEntry(`w_${i}`, `Want Book ${i}`, [`Author W${i}`], 'want_to_read'));
    }
    // 7 read
    for (let i = 1; i <= 7; i++) {
      productionDistribution.push(createMockEntry(`r_${i}`, `Read Book ${i}`, [`Author R${i}`], 'read', null, '2026-08-01'));
    }
    // 2 reading
    for (let i = 1; i <= 2; i++) {
      productionDistribution.push(createMockEntry(`g_${i}`, `Reading Book ${i}`, [`Author G${i}`], 'reading', '2026-08-10', null));
    }
    // 1 to_buy
    productionDistribution.push(createMockEntry('b_1', 'Buy Book 1', ['Author B1'], 'to_buy'));

    const counts = computeCounts(productionDistribution);
    expect(counts.all).toBe(29);
    expect(counts.read).toBe(7);
    expect(counts.reading).toBe(2);
    expect(counts.want_to_read).toBe(19);
    expect(counts.to_buy).toBe(1);

    // Active Want to Read filter with empty search MUST produce exactly 19 cards
    const wantToReadCards = filterLibrary(productionDistribution, 'want_to_read', '');
    expect(wantToReadCards.length).toBe(19);

    // Active Read filter with empty search MUST produce exactly 7 cards
    const readCards = filterLibrary(productionDistribution, 'read', '');
    expect(readCards.length).toBe(7);

    // Active Reading filter with empty search MUST produce exactly 2 cards
    const readingCards = filterLibrary(productionDistribution, 'reading', '');
    expect(readingCards.length).toBe(2);

    // Active To Buy filter with empty search MUST produce exactly 1 card
    const toBuyCards = filterLibrary(productionDistribution, 'to_buy', '');
    expect(toBuyCards.length).toBe(1);

    // Active All filter with empty search MUST produce exactly 29 cards
    const allCards = filterLibrary(productionDistribution, null, '');
    expect(allCards.length).toBe(29);
  });
});
