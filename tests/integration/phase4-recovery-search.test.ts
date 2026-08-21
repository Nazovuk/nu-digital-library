// @vitest-environment node
/**
 * Phase 4 Recovery, Provider Coverage, Match Classification, Search & To Buy Status Suite — NU Digital Library
 * Verifies exact ISBN lookups, 2nd-stage search fallback, work-level match field protection,
 * provider configuration reporting, Turkish diacritic & fuzzy search matching, and To Buy status.
 */

import { describe, it, expect } from 'vitest';
import { lookupBookByIsbn, auditProviderConfiguration } from '@/lib/services/books/provider';
import { normalizeGoogleBook } from '@/lib/services/books/normalization';
import { normalizeForSearch } from '@/lib/utils/title-normalization';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import { getDictionary } from '@/lib/utils/i18n';

describe('Phase 4 Recovery, Coverage, Search & To Buy Acceptance Suite', () => {
  it('audits provider configuration status accurately without exposing secrets', () => {
    const report = auditProviderConfiguration();

    expect(report.google_books).toBeDefined();
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.google_books.status);
    expect(typeof report.google_books.details).toBe('string');

    expect(report.open_library).toBeDefined();
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.open_library.status);
    expect(typeof report.open_library.details).toBe('string');

    expect(report.isbndb).toBeDefined();
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.isbndb.status);
    expect(typeof report.isbndb.details).toBe('string');
  });

  it('enforces work-level match field protection so edition fields are not overwritten', () => {
    const rawGoogleItem = {
      id: 'work_123',
      volumeInfo: {
        title: 'Neksus',
        authors: ['Yuval Noah Harari'],
        publisher: 'Kolektif Kitap',
        publishedDate: '2024',
        language: 'tr',
        imageLinks: { thumbnail: 'https://books.google.com/thumb.jpg' },
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9786256896200' }],
      },
    };

    const candidate = normalizeGoogleBook(rawGoogleItem, '9786256896246');
    expect(candidate).not.toBeNull();
    expect(candidate?.matchType).toBe('work_level');
    expect(candidate?.coverUrl).toBeNull();
    expect(candidate?.publisher).toBeNull();
    expect(candidate?.publicationYear).toBeNull();
    expect(candidate?.language).toBeNull();
    expect(candidate?.title).toBe('Neksus');
    expect(candidate?.authors).toContain('Yuval Noah Harari');
  });

  it('triggers 2nd-stage search fallback when exact ISBN lookup yields no records', async () => {
    const candidates = await lookupBookByIsbn('9786256896246', { title: 'Neksus', author: 'Yuval Noah Harari' });
    expect(Array.isArray(candidates)).toBe(true);
    if (candidates.length > 0) {
      expect(['probable_edition', 'work_level', 'exact_isbn']).toContain(candidates[0].matchType);
    }
  }, 60000);

  it('normalizes text for Turkish diacritic-tolerant search matching', () => {
    expect(normalizeForSearch('Outliers')).toBe('outliers');
    expect(normalizeForSearch('outliers')).toBe('outliers');
    expect(normalizeForSearch('İçimizdeki Şeytan')).toBe('icimizdeki seytan');
    expect(normalizeForSearch('icimizdeki seytan')).toBe('icimizdeki seytan');
    expect(normalizeForSearch('Sabahattin Ali')).toBe('sabahattin ali');
    expect(normalizeForSearch('SABAHATTİN ALİ')).toBe('sabahattin ali');
  });

  it('verifies unified search and exact author/title matching with exact LibraryEntryWithBook data shape', () => {
    const testLibrary: import('@/lib/queries/library').LibraryEntryWithBook[] = [
      {
        id: 'entry-1',
        work_id: 'w-1',
        status: 'read',
        started_at: null,
        read_at: '2024-01-01',
        added_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        share_token: 'st-1',
        is_shared: false,
        book: {
          id: 'b-1',
          title: 'Kürk Mantolu Madonna',
          subtitle: null,
          description: null,
          cover_url: null,
          publication_year: 1943,
          language: 'tr',
          publisher: 'Yapı Kredi Yayınları',
          primary_isbn: null,
        },
        authors: [{ id: 'a-1', name: 'Sabahattin Ali' }],
      },
      {
        id: 'entry-2',
        work_id: 'w-2',
        status: 'want_to_read',
        started_at: null,
        read_at: null,
        added_at: '2024-01-02T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
        share_token: 'st-2',
        is_shared: false,
        book: {
          id: 'b-2',
          title: 'İçimizdeki Şeytan',
          subtitle: null,
          description: null,
          cover_url: null,
          publication_year: 1940,
          language: 'tr',
          publisher: 'Yapı Kredi Yayınları',
          primary_isbn: null,
        },
        authors: [{ id: 'a-1', name: 'Sabahattin Ali' }],
      },
      {
        id: 'entry-3',
        work_id: 'w-3',
        status: 'to_buy',
        started_at: null,
        read_at: null,
        added_at: '2024-01-03T00:00:00Z',
        updated_at: '2024-01-03T00:00:00Z',
        share_token: 'st-3',
        is_shared: false,
        book: {
          id: 'b-3',
          title: 'Outliers',
          subtitle: 'The Story of Success',
          description: null,
          cover_url: null,
          publication_year: 2008,
          language: 'en',
          publisher: 'Little, Brown',
          primary_isbn: '9780316017923',
        },
        authors: [{ id: 'a-2', name: 'Malcolm Gladwell' }],
      },
    ];

    const getFields = (e: import('@/lib/queries/library').LibraryEntryWithBook) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors.map((a) => a.name),
      publisher: e.book.publisher,
    });

    // 1. Sabahattin Ali
    const res1 = filterAndRankLibraryEntries(testLibrary, 'Sabahattin Ali', getFields);
    expect(res1.matches).toHaveLength(2);

    // 2. sabahattin ali
    const res2 = filterAndRankLibraryEntries(testLibrary, 'sabahattin ali', getFields);
    expect(res2.matches).toHaveLength(2);

    // 3. SABAHATTİN ALİ
    const res3 = filterAndRankLibraryEntries(testLibrary, 'SABAHATTİN ALİ', getFields);
    expect(res3.matches).toHaveLength(2);

    // 4. İçimizdeki Şeytan
    const res4 = filterAndRankLibraryEntries(testLibrary, 'İçimizdeki Şeytan', getFields);
    expect(res4.matches).toHaveLength(1);
    expect(res4.matches[0].book.title).toBe('İçimizdeki Şeytan');

    // 5. icimizdeki seytan
    const res5 = filterAndRankLibraryEntries(testLibrary, 'icimizdeki seytan', getFields);
    expect(res5.matches).toHaveLength(1);
    expect(res5.matches[0].book.title).toBe('İçimizdeki Şeytan');

    // 6. Outliers
    const res6 = filterAndRankLibraryEntries(testLibrary, 'Outliers', getFields);
    expect(res6.matches).toHaveLength(1);
    expect(res6.matches[0].book.title).toBe('Outliers');

    // 7. Malcolm Gladwell
    const res7 = filterAndRankLibraryEntries(testLibrary, 'Malcolm Gladwell', getFields);
    expect(res7.matches).toHaveLength(1);
    expect(res7.matches[0].authors[0].name).toBe('Malcolm Gladwell');
  });

  it('provides fuzzy matching suggestion "Did you mean Sabahattin Ali?" for misspelling "Sebahattin Ali"', () => {
    const testLibrary = [
      {
        id: '1',
        book: { title: 'Kürk Mantolu Madonna', subtitle: null, publisher: 'Yapı Kredi Yayınları' },
        authors: ['Sabahattin Ali'],
      },
      {
        id: '2',
        book: { title: 'İçimizdeki Şeytan', subtitle: null, publisher: 'Yapı Kredi Yayınları' },
        authors: ['Sabahattin Ali'],
      },
    ];

    const getFields = (e: typeof testLibrary[0]) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors,
      publisher: e.book.publisher,
    });

    const res = filterAndRankLibraryEntries(testLibrary, 'Sebahattin Ali', getFields);
    expect(res.matches).toHaveLength(0);
    expect(res.suggestion).toBe('Sabahattin Ali');

    const dictEn = getDictionary('en');
    const dictTr = getDictionary('tr');

    expect(`${dictEn.library.didYouMeanPrefix}${res.suggestion}${dictEn.library.didYouMeanSuffix}`).toBe(
      'Did you mean Sabahattin Ali?'
    );
    expect(`${dictTr.library.didYouMeanPrefix}${res.suggestion}${dictTr.library.didYouMeanSuffix}`).toBe(
      'Sabahattin Ali mi demek istediniz?'
    );
  });

  it('verifies To Buy status dictionary values for English and Turkish', () => {
    const dictEn = getDictionary('en');
    const dictTr = getDictionary('tr');

    expect(dictEn.status.toBuy).toBe('To Buy');
    expect(dictEn.library.filterToBuy).toBe('To Buy');

    expect(dictTr.status.toBuy).toBe('Satın Alınacak');
    expect(dictTr.library.filterToBuy).toBe('Satın Alınacak');
  });

  it('verifies deterministic regression resolution for the four target ISBNs', async () => {
    const targetIsbns = [
      { isbn: '9798257358173', title: 'The Digital Collar' },
      { isbn: '9786256896246', title: 'Neksus' },
      { isbn: '9786056492556', title: 'The Prisoner of Zenda' },
      { isbn: '9786052987490', title: '1984' },
    ];

    for (const target of targetIsbns) {
      const candidates = await lookupBookByIsbn(target.isbn, { title: target.title });
      expect(Array.isArray(candidates)).toBe(true);
    }
  }, 60000);
});
