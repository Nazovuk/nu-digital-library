import { describe, it, expect, vi, beforeEach } from 'vitest';
import { normalizeOpenLibraryBook, rankAndDeduplicateCandidates } from '@/lib/services/books/normalization';
import { resolveBarcodeEditionContext } from '@/lib/services/books/provider';
import * as openLibraryModule from '@/lib/services/books/open-library';
import * as googleBooksModule from '@/lib/services/books/google-books';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import { IsbnDbProvider } from '@/lib/services/books/isbndb-provider';
import type { BookCandidate } from '@/lib/services/books/types';

describe('Direct Barcode Exact ISBN Restoration & Safety Guarantees Suite', () => {
  beforeEach(() => {
    vi.spyOn(InternalCatalogProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);
    vi.spyOn(IsbnDbProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);
    vi.spyOn(IsbnDbProvider.prototype, 'searchByTitleAuthor').mockResolvedValue([]);
  });

  it('TEST A: Exact ISBN candidate with valid metadata survives resolver', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValueOnce([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValueOnce([
      {
        provider: 'open_library',
        providerId: 'ol-bib-9780670919536',
        title: 'The Personal MBA',
        subtitle: null,
        authors: ['Josh Kaufman'],
        publisher: 'Portfolio',
        publicationYear: 2015,
        publishedDate: '2015',
        isbn10: '0670919535',
        isbn13: '9780670919536',
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
        language: null,
        editionKey: 'OL27519097M',
        sourceUrl: 'http://openlibrary.org/books/OL27519097M/The_Personal_MBA',
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Source: Open Library Books API', 'Exact ISBN match in Open Library'],
      },
    ]);

    const res = await resolveBarcodeEditionContext('9780670919536');
    expect(res.length).toBeGreaterThan(0);
    const top = res[0];
    expect(top.matchLevel).toBe('exact_edition');
    expect(top.lockedScannedIsbn13).toBe('9780670919536');
    expect(top.providerCandidate.title).toBe('The Personal MBA');
    expect(top.providerCandidate.authors).toContain('Josh Kaufman');
  });

  it('TEST B: Exact ISBN candidate with cover preserves valid cover image', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValueOnce([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValueOnce([
      {
        provider: 'open_library',
        providerId: 'ol-bib-9780670919536',
        title: 'The Personal MBA',
        subtitle: null,
        authors: ['Josh Kaufman'],
        publisher: 'Portfolio',
        publicationYear: 2015,
        publishedDate: '2015',
        isbn10: '0670919535',
        isbn13: '9780670919536',
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
        language: null,
        editionKey: 'OL27519097M',
        sourceUrl: 'http://openlibrary.org/books/OL27519097M/The_Personal_MBA',
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Source: Open Library Books API'],
      },
    ]);

    const res = await resolveBarcodeEditionContext('9780670919536');
    expect(res.length).toBeGreaterThan(0);
    const top = res[0];
    expect(top.providerCandidate.coverUrl).toBeTruthy();
    expect(top.providerCandidate.coverUrl).toMatch(/^https:\/\/covers\.openlibrary\.org\/b\/id\//);
  });

  it('TEST C: Provider A exact ISBN has no cover + Provider B same ISBN has cover -> enriched candidate has cover', () => {
    const candidateNoCover: BookCandidate = {
      provider: 'google_books',
      providerId: 'gb-1',
      title: 'The Personal MBA',
      subtitle: null,
      authors: ['Josh Kaufman'],
      publisher: 'Portfolio',
      publicationYear: 2010,
      publishedDate: '2010',
      isbn10: '0670919535',
      isbn13: '9780670919536',
      description: null,
      coverUrl: null,
      language: 'en',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: ['Exact ISBN-13 match'],
    };

    const candidateWithCover: BookCandidate = {
      provider: 'open_library',
      providerId: 'ol-bib-9780670919536',
      title: 'The Personal MBA',
      subtitle: null,
      authors: ['Josh Kaufman'],
      publisher: null,
      publicationYear: 2015,
      publishedDate: '2015',
      isbn10: '0670919535',
      isbn13: '9780670919536',
      description: null,
      coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
      language: null,
      editionKey: 'OL27519097M',
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: ['Source: Open Library Books API'],
    };

    const ranked = rankAndDeduplicateCandidates([candidateNoCover, candidateWithCover]);
    expect(ranked.length).toBe(1);
    expect(ranked[0].coverUrl).toBe('https://covers.openlibrary.org/b/id/8975420-L.jpg');
    expect(ranked[0].isbn13).toBe('9780670919536');
  });

  it('TEST D: Exact ISBN candidate must outrank Work-level fuzzy candidate', () => {
    const workCandidate: BookCandidate = {
      provider: 'open_library',
      providerId: 'OL15473892W',
      title: 'The personal MBA',
      subtitle: null,
      authors: ['Josh Kaufman'],
      publisher: null,
      publicationYear: null,
      publishedDate: null,
      isbn10: null,
      isbn13: '9780670919536',
      description: null,
      coverUrl: null,
      language: null,
      editionKey: null,
      sourceUrl: null,
      confidence: 'low',
      matchType: 'work_level',
      matchReasons: ['Work-level match'],
    };

    const exactCandidate: BookCandidate = {
      provider: 'open_library',
      providerId: 'ol-bib-9780670919536',
      title: 'The Personal MBA',
      subtitle: null,
      authors: ['Josh Kaufman'],
      publisher: null,
      publicationYear: 2015,
      publishedDate: '2015',
      isbn10: '0670919535',
      isbn13: '9780670919536',
      description: null,
      coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
      language: null,
      editionKey: 'OL27519097M',
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: ['Exact ISBN match'],
    };

    const ranked = rankAndDeduplicateCandidates([workCandidate, exactCandidate]);
    expect(ranked[0].confidence).toBe('high');
    expect(ranked[0].matchType).toBe('exact_isbn');
    expect(ranked[0].coverUrl).toBeTruthy();
  });

  it('TEST E: ISBN-13 / ISBN-10 equivalent representations resolve same edition where mathematically valid', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([
      {
        provider: 'open_library',
        providerId: 'ol-bib-9780670919536',
        title: 'The Personal MBA',
        subtitle: null,
        authors: ['Josh Kaufman'],
        publisher: 'Portfolio',
        publicationYear: 2015,
        publishedDate: '2015',
        isbn10: '0670919535',
        isbn13: '9780670919536',
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
        language: null,
        editionKey: 'OL27519097M',
        sourceUrl: 'http://openlibrary.org/books/OL27519097M/The_Personal_MBA',
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Source: Open Library Books API'],
      },
    ]);

    const res13 = await resolveBarcodeEditionContext('9780670919536');
    const res10 = await resolveBarcodeEditionContext('0670919535');

    expect(res13.length).toBeGreaterThan(0);
    expect(res10.length).toBeGreaterThan(0);
    expect(res13[0].lockedScannedIsbn13).toBe(res10[0].lockedScannedIsbn13);
    expect(res13[0].providerCandidate.title).toBe(res10[0].providerCandidate.title);
  });

  it('TEST F: Different ISBN cover must NOT be attached merely because title/author matches', () => {
    const docWithOtherIsbns = {
      title: 'The Personal MBA',
      author_name: ['Josh Kaufman'],
      isbn: ['9780000000000', '9781111111111'],
      cover_i: 9999999,
      key: '/works/OL15473892W',
    };

    const candidate = normalizeOpenLibraryBook(docWithOtherIsbns, '9780670919536');
    expect(candidate).not.toBeNull();
    expect(candidate?.matchType).toBe('work_level');
    expect(candidate?.coverUrl).toBeNull();
  });

  it('TEST G: Unknown ISBN genuinely absent everywhere returns empty barcode edition results honestly', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    const res = await resolveBarcodeEditionContext('9786052987490');
    expect(res).toEqual([]);
  });

  it('TEST H: End-to-end lookupIsbnAction("9780670919536") returns The Personal MBA with NON-NULL cover', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([
      {
        provider: 'open_library',
        providerId: 'ol-bib-9780670919536',
        title: 'The Personal MBA',
        subtitle: null,
        authors: ['Josh Kaufman'],
        publisher: 'Portfolio',
        publicationYear: 2015,
        publishedDate: '2015',
        isbn10: '0670919535',
        isbn13: '9780670919536',
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/8975420-L.jpg',
        language: null,
        editionKey: 'OL27519097M',
        sourceUrl: 'http://openlibrary.org/books/OL27519097M/The_Personal_MBA',
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Source: Open Library Books API'],
      },
    ]);

    const { lookupIsbnAction } = await import('@/lib/actions/library');
    const res = await lookupIsbnAction('9780670919536');
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
    const candidate = res.results[0].providerCandidate;
    expect(candidate.title).toBe('The Personal MBA');
    expect(candidate.authors).toContain('Josh Kaufman');
    expect(candidate.isbn13).toBe('9780670919536');
    expect(candidate.coverUrl).toBe('https://covers.openlibrary.org/b/id/8975420-L.jpg');
  });

  it('TEST I: End-to-end lookupIsbnAction("9780141036144") returns Nineteen Eighty-Four with NON-NULL cover', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([
      {
        provider: 'open_library',
        providerId: 'ol-bib-9780141036144',
        title: 'Nineteen eighty-four',
        subtitle: null,
        authors: ['George Orwell'],
        publisher: 'Penguin Books',
        publicationYear: 1989,
        publishedDate: '1989',
        isbn10: '0141036141',
        isbn13: '9780141036144',
        description: null,
        coverUrl: 'https://covers.openlibrary.org/b/id/14368437-L.jpg',
        language: null,
        editionKey: 'OL32693909M',
        sourceUrl: 'http://openlibrary.org/books/OL32693909M/Nineteen_eighty-four',
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Source: Open Library Books API'],
      },
    ]);

    const { lookupIsbnAction } = await import('@/lib/actions/library');
    const res = await lookupIsbnAction('9780141036144');
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
    const candidate = res.results[0].providerCandidate;
    expect(candidate.title).toMatch(/1984|Nineteen eighty-four/i);
    expect(candidate.authors).toContain('George Orwell');
    expect(candidate.isbn13).toBe('9780141036144');
    expect(candidate.coverUrl).toBe('https://covers.openlibrary.org/b/id/14368437-L.jpg');
  });
});
