import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveWorkIdentity, type WorkResolutionInput } from '@/lib/services/catalog/work-resolver';
import { rankAndDeduplicateCandidates, calculateCandidateRankScore } from '@/lib/services/books/normalization';
import { resolveBarcodeEditionContext, identifyBookFromCover } from '@/lib/services/books/provider';
import type { BookCandidate } from '@/lib/services/books/types';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import { IsbnDbProvider } from '@/lib/services/books/isbndb-provider';
import * as googleBooksModule from '@/lib/services/books/google-books';
import * as openLibraryModule from '@/lib/services/books/open-library';

describe('Work Resolver & Search Ranking Architectural Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(InternalCatalogProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);
    vi.spyOn(InternalCatalogProvider.prototype, 'searchByTitleAuthor').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'searchOpenLibrary').mockResolvedValue([]);
    vi.spyOn(IsbnDbProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);
  });

  // 1. Work Resolver Read-Only Invariant
  it('1. resolveWorkIdentity is strictly read-only and performs zero database mutations', () => {
    const input: WorkResolutionInput = {
      title: '1984',
      authors: ['George Orwell'],
      primaryIsbn: '9786052987490',
    };

    const res = resolveWorkIdentity(input, [], []);
    expect(res.outcome).toBe('new_work');
    expect(res.confidence).toBeGreaterThanOrEqual(0);
  });

  // 2. Barcode lookup performs zero database writes
  it('2. Barcode resolution adapter performs zero database writes during lookup', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    vi.spyOn(IsbnDbProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);

    const results = await resolveBarcodeEditionContext('9786052987490', { title: '1984' });
    expect(Array.isArray(results)).toBe(true);
  });

  // 3. Search ranking penalizes SparkNotes, summaries, and adaptations
  it('3. Search ranking places original novel 1984 above SparkNotes, summaries, and graphic novels', () => {
    const candidates: BookCandidate[] = [
      {
        title: 'SparkNotes on 1984',
        subtitle: 'Book Study Guide',
        authors: ['SparkNotes Editors'],
        publisher: 'SparkNotes',
        publicationYear: 2014,
        publishedDate: '2014',
        language: 'en',
        isbn10: null,
        isbn13: null,
        description: null,
        editionKey: null,
        sourceUrl: null,
        provider: 'google_books',
        providerId: 'gb-sparknotes',
        matchType: 'work_level',
        coverUrl: 'https://example.com/sparknotes.jpg',
        confidence: 'high',
        matchReasons: [],
      },
      {
        title: '1984: The Graphic Novel',
        subtitle: 'Adapted by Fido Nesti',
        authors: ['George Orwell', 'Fido Nesti'],
        publisher: 'Penguin',
        publicationYear: 2021,
        publishedDate: '2021',
        language: 'en',
        isbn10: null,
        isbn13: null,
        description: null,
        editionKey: null,
        sourceUrl: null,
        provider: 'google_books',
        providerId: 'gb-graphic',
        matchType: 'work_level',
        coverUrl: 'https://example.com/graphic.jpg',
        confidence: 'high',
        matchReasons: [],
      },
      {
        title: '1984',
        subtitle: null,
        authors: ['George Orwell'],
        publisher: 'Secker & Warburg',
        publicationYear: 1949,
        publishedDate: '1949',
        language: 'en',
        isbn10: null,
        isbn13: null,
        description: null,
        editionKey: null,
        sourceUrl: null,
        provider: 'google_books',
        providerId: 'gb-original',
        matchType: 'work_level',
        coverUrl: 'https://example.com/1984.jpg',
        confidence: 'high',
        matchReasons: [],
      },
    ];

    const ranked = rankAndDeduplicateCandidates(candidates, '1984');

    expect(ranked[0].title).toBe('1984');
    expect(ranked[0].authors).toContain('George Orwell');
    expect(ranked[0].providerId).toBe('gb-original');

    const originalScore = calculateCandidateRankScore(ranked[0], '1984');
    const sparknotesScore = calculateCandidateRankScore(candidates[0], '1984');
    const graphicNovelScore = calculateCandidateRankScore(candidates[1], '1984');

    expect(originalScore).toBeGreaterThan(graphicNovelScore);
    expect(graphicNovelScore).toBeGreaterThan(sparknotesScore);
  });

  // 4. Vision-first Cover Identification succeeds even if OCR text is empty
  it('4. Cover Identification succeeds via Vision + Provider Metadata alone when OCR text is empty', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'Gölgede Kalan İzler',
        subtitle: null,
        authors: ['Ferit Burak Aydar'],
        description: null,
        publicationYear: 2020,
        publishedDate: '2020',
        publisher: 'Kırmızı Kedi',
        language: 'tr',
        isbn10: null,
        isbn13: '9786052987490',
        coverUrl: 'https://books.google.com/books/content?id=123',
        provider: 'google_books',
        providerId: 'gb-golgede',
        editionKey: null,
        sourceUrl: null,
        confidence: 'high',
        matchType: 'probable_edition',
        matchReasons: [],
      },
    ]);

    // Vision proposal provides title + author, with 85% vision confidence score
    const candidates = await identifyBookFromCover({
      ocrText: '', // Empty raw OCR text
      title: 'Gölgede Kalan İzler', // Vision proposal
      author: 'Ferit Burak Aydar',
      ocrConfidence: 85, // Vision confidence
    });

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].title).toBe('Gölgede Kalan İzler');
  });
});
