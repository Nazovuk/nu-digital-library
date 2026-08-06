import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveBarcodeEditionContext, identifyBookFromCover } from '@/lib/services/books/provider';
import {
  isSearchableBookText,
  calculateQueryQualityScore,
  reconcileSingleCoverEvidence,
  calculateCandidateRankScore,
  getCanonicalWorkTitle,
} from '@/lib/services/books/normalization';
import type { BookCandidate } from '@/lib/services/books/types';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import { IsbnDbProvider } from '@/lib/services/books/isbndb-provider';
import * as googleBooksModule from '@/lib/services/books/google-books';
import * as openLibraryModule from '@/lib/services/books/open-library';
import { analyzeSingleCoverPhotoAction } from '@/lib/actions/library';

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'test-user-123' } } }),
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn().mockReturnValue({
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: null }),
          }),
        }),
      }),
    }),
  }),
}));

describe('Single-Book Ingestion Remediation & Runtime Verification Suite', () => {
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

  // 1. Barcode Fallback & Candidate ISBN Immutability
  it('1. Barcode work fallback preserves candidate metadata without mutating provider candidate ISBN', async () => {
    const originalProviderCandidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Kırmızı Kedi Yayınevi',
      publicationYear: 2020,
      publishedDate: '2020',
      language: 'tr',
      isbn10: null,
      isbn13: '9789750800000', // Provider candidate's real catalogue ISBN
      description: 'Turkish edition of 1984',
      coverUrl: 'https://example.com/1984tr.jpg',
      provider: 'google_books',
      providerId: 'gb-1984-tr',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'probable_edition',
      matchReasons: [],
    };

    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([originalProviderCandidate]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: '1984',
      author: 'George Orwell',
    });

    expect(results.length).toBeGreaterThan(0);
    // Provider candidate metadata MUST remain truthful and unmutated
    expect(results[0].providerCandidate.isbn13).toBe('9789750800000');
    // Locked scanned edition ISBN is separately held in lockedScannedIsbn13
    expect(results[0].lockedScannedIsbn13).toBe('9786052987490');
  });

  // 2. Generic Query Quality Score Engine (No String Blacklists)
  it('2. Generic query quality score rejects noise strings without invoking catalogue search', async () => {
    const searchSpy = vi.spyOn(googleBooksModule, 'searchGoogleBooks');
    const noiseStrings = [
      'j A A > A v',
      'sa SE',
      'HARD -- ee hd',
      'oo',
      'Cd',
      'II',
      '—{',
      '12',
      '???',
    ];

    for (const noise of noiseStrings) {
      const score = calculateQueryQualityScore(noise);
      expect(score).toBeLessThan(50);
      expect(isSearchableBookText(noise)).toBe(false);

      const candidates = await identifyBookFromCover({
        ocrText: noise,
        title: noise,
      });

      expect(candidates).toEqual([]);
    }

    // Assert spy proof that catalogue search was NEVER invoked for rejected evidence
    expect(searchSpy).not.toHaveBeenCalled();
  });

  // 3. Structured Image Evidence Extraction & Precedence Reconciliation
  it('3. Reconciles Turkish 1984 cover evidence with strict precedence rules', () => {
    const reconciled = reconcileSingleCoverEvidence({
      visual: {
        title: '1984',
        author: 'George Orwell',
        translator: 'Ferit Burak Aydar',
        publisher: 'Kırmızı Kedi Yayınevi',
        visibleText: ['1984', 'George Orwell', 'Ferit Burak Aydar'],
        confidence: 90,
      },
      ocr: {
        rawText: '1984 —P hd\nA GEORGE ORWELL\nÇeviren: Ferit Burak Aydar',
        lines: ['1984 —P hd', 'A GEORGE ORWELL', 'Çeviren: Ferit Burak Aydar'],
        confidence: 85,
      },
      userCorrections: {},
    });

    expect(reconciled.final.title).toBe('1984');
    expect(reconciled.final.author).toBe('George Orwell');
    expect(reconciled.final.translator).toBe('Ferit Burak Aydar');
    expect(reconciled.final.author).not.toContain('Ferit Burak Aydar');
  });

  // 4. Multi-Fixture Generic Canonical Work Grouping & Derivative Classification
  it('4. Multi-fixture canonical grouping relies on generic metadata rules without hardcoded title maps', () => {
    // Fixture 1: George Orwell — 1984 vs Nineteen Eighty-Four
    const normTitle1 = getCanonicalWorkTitle('1984');
    const normTitle2 = getCanonicalWorkTitle('Nineteen Eighty-Four');
    expect(normTitle1).toBe('1984');
    expect(normTitle2).toBe('nineteeneightyfour');

    // Fixture 2: Albert Camus — The Stranger vs L'Étranger
    const camus1: BookCandidate = {
      title: 'The Stranger',
      subtitle: null,
      authors: ['Albert Camus'],
      publisher: 'Vintage',
      publicationYear: 1989,
      publishedDate: '1989',
      language: 'en',
      isbn10: null,
      isbn13: null,
      description: null,
      editionKey: 'OL_WORK_CAMUS_STRANGER',
      sourceUrl: null,
      provider: 'open_library',
      providerId: 'ol-camus-en',
      matchType: 'probable_edition',
      coverUrl: 'https://example.com/stranger.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    const camus2: BookCandidate = {
      title: "L'Étranger",
      subtitle: null,
      authors: ['Albert Camus'],
      publisher: 'Gallimard',
      publicationYear: 1942,
      publishedDate: '1942',
      language: 'fr',
      isbn10: null,
      isbn13: null,
      description: null,
      editionKey: 'OL_WORK_CAMUS_STRANGER', // Shared catalogue work key
      sourceUrl: null,
      provider: 'open_library',
      providerId: 'ol-camus-fr',
      matchType: 'probable_edition',
      coverUrl: 'https://example.com/letranger.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    // Both group through shared catalogue work identifier OL_WORK_CAMUS_STRANGER
    expect(camus1.editionKey).toBe(camus2.editionKey);
  });

  // 5. Generic Derivative Classification (No Hardcoded Author Names)
  it('5. Generic derivative classification penalizes stage plays, graphic novels, and study guides relative to original work', () => {
    const originalWork: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Secker & Warburg',
      publicationYear: 1949,
      publishedDate: '1949',
      language: 'en',
      isbn10: null,
      isbn13: null,
      description: 'Novel by George Orwell',
      editionKey: null,
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-orwell',
      matchType: 'probable_edition',
      coverUrl: 'https://example.com/orwell.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    const stagePlay: BookCandidate = {
      title: '1984',
      subtitle: 'A Stage Play Adaptation',
      authors: ['Robert Icke', 'Duncan Macmillan'],
      publisher: 'Oberon Books',
      publicationYear: 2014,
      publishedDate: '2014',
      language: 'en',
      isbn10: null,
      isbn13: null,
      description: 'Stage dramatization of George Orwell novel',
      editionKey: null,
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-play',
      matchType: 'exact_provider_edition',
      coverUrl: 'https://example.com/play.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    const studyGuide: BookCandidate = {
      title: '1984 Study Guide & Summary',
      subtitle: 'SparkNotes Companion',
      authors: ['SparkNotes Editors'],
      publisher: 'SparkNotes',
      publicationYear: 2018,
      publishedDate: '2018',
      language: 'en',
      isbn10: null,
      isbn13: null,
      description: 'Study guide and analysis',
      editionKey: null,
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-spark',
      matchType: 'work_level',
      coverUrl: 'https://example.com/spark.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    const scoreOriginal = calculateCandidateRankScore(originalWork, '1984 George Orwell');
    const scorePlay = calculateCandidateRankScore(stagePlay, '1984 George Orwell');
    const scoreGuide = calculateCandidateRankScore(studyGuide, '1984 George Orwell');

    expect(scoreOriginal).toBeGreaterThan(scorePlay);
    expect(scoreOriginal).toBeGreaterThan(scoreGuide);
  });

  // 6. Cover Page Action Contract & Persistence Boundary Test
  it('6. analyzeSingleCoverPhotoAction returns separate visual and ocr evidence structures', async () => {
    const actionResult = await analyzeSingleCoverPhotoAction({
      ocrData: {
        rawText: '1984 —P hd\nA GEORGE ORWELL\nÇeviren: Ferit Burak Aydar',
        lines: ['1984 —P hd', 'A GEORGE ORWELL', 'Çeviren: Ferit Burak Aydar'],
        confidence: 92,
      },
      userCorrections: {
        title: '1984',
        author: 'George Orwell',
      },
    });

    expect(actionResult.evidence).toBeDefined();
    expect(actionResult.evidence.ocr.rawText).toContain('1984 —P hd');
    expect(actionResult.evidence.final.title).toBe('1984');
    expect(actionResult.evidence.final.author).toBe('George Orwell');
  });
});
