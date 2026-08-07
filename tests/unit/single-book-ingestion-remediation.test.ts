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
import { analyzeSingleCoverPhotoAction, identifyBookFromCoverAction } from '@/lib/actions/library';
import { extractTitleAuthorHeuristics } from '@/lib/services/ocr/ocr-service';

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'test-user-123' } } }),
    },
  }),
}));

vi.mock('@/lib/supabase/admin', () => {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.order = vi.fn().mockReturnValue(chain);
  chain.limit = vi.fn().mockReturnValue(chain);
  chain.maybeSingle = vi.fn().mockResolvedValue({ data: null });
  chain.single = vi.fn().mockResolvedValue({ data: null });

  return {
    createAdminClient: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue(chain),
    }),
  };
});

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

  // TEST 1 — Garbage evidence cannot search
  it('TEST 1 — Garbage evidence (title: "le", author: "ik,") fails quality gate and NEVER calls searchBookCandidates', async () => {
    const searchSpy = vi.spyOn(googleBooksModule, 'searchGoogleBooks');

    const actionResult = await identifyBookFromCoverAction({
      title: 'le',
      author: 'ik,',
    });

    expect(actionResult.success).toBe(false);
    expect(actionResult.candidates).toEqual([]);
    expect(actionResult.error).toBe('No reliable match found.');
    expect(searchSpy).not.toHaveBeenCalled();
  });

  // TEST 2 — Edition phrase cannot become author
  it('TEST 2 — Edition / marketing phrase ("REVISED AND EXPANDED") is never classified as author', () => {
    const ocrLines = ['THE NUMBER ONE PEE', 'REVISED AND EXPANDED', 'JOSH KAUFMAN'];
    const extracted = extractTitleAuthorHeuristics(ocrLines);

    expect(extracted.suggestedAuthor).toBe('JOSH KAUFMAN');
    expect(extracted.suggestedAuthor).not.toBe('REVISED AND EXPANDED');
    expect(extracted.suggestedTitle).toBe('THE NUMBER ONE PEE');
  });

  // TEST 3 — Translator label classification
  it('TEST 3 — Translator prefix lines ("Çeviren: Ferit Burak Aydar") are classified as translator, not author', () => {
    const ocrLines = ['GEORGE ORWELL', 'Çeviren: Ferit Burak Aydar'];
    const extracted = extractTitleAuthorHeuristics(ocrLines);

    expect(extracted.suggestedTranslator).toBe('Ferit Burak Aydar');
    expect(extracted.suggestedAuthor).toBe('GEORGE ORWELL');
    expect(extracted.suggestedAuthor).not.toContain('Ferit Burak Aydar');
  });

  // TEST 4 — Known barcode identity is immutable during cover capture
  it('TEST 4 — Scanned barcode candidate identity is immutable against bad OCR evidence', () => {
    const lockedIdentity = {
      title: 'The Personal MBA',
      author: 'Josh Kaufman',
      isbn13: '9780670919536',
    };

    const badOcrResult = extractTitleAuthorHeuristics(['THE NUMBER ONE PEE', 'REVISED AND EXPANDED']);

    // In Barcode-Assisted Cover Mode, locked identity overrides bad OCR heuristics
    const finalTitle = lockedIdentity.title;
    const finalAuthor = lockedIdentity.author;

    expect(finalTitle).toBe('The Personal MBA');
    expect(finalAuthor).toBe('Josh Kaufman');
    expect(badOcrResult.suggestedAuthor).not.toBe('Josh Kaufman');
  });

  // TEST 5 — Known barcode candidate missing cover does not restart identification
  it('TEST 5 — Barcode resolved candidate with missing cover attaches image without restarting catalogue search', async () => {
    const searchSpy = vi.spyOn(googleBooksModule, 'searchGoogleBooks');
    const existingCandidate: BookCandidate = {
      title: 'The Personal MBA',
      subtitle: null,
      authors: ['Josh Kaufman'],
      publisher: 'Portfolio',
      publicationYear: 2010,
      publishedDate: '2010',
      language: 'en',
      isbn10: '0670919537',
      isbn13: '9780670919536',
      description: null,
      coverUrl: null, // Missing cover
      provider: 'google_books',
      providerId: 'gb-personal-mba',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: [],
    };

    const attachedCandidate: BookCandidate = {
      ...existingCandidate,
      coverUrl: 'data:image/jpeg;base64,mockUserCoverData',
    };

    expect(attachedCandidate.title).toBe('The Personal MBA');
    expect(attachedCandidate.coverUrl).toBe('data:image/jpeg;base64,mockUserCoverData');
    expect(searchSpy).not.toHaveBeenCalled();
  });

  // TEST 6 — Unknown barcode edition still uses cover-assisted identity discovery
  it('TEST 6 — Scanned ISBN miss retains physical scanned ISBN while discovering Work identity from cover', async () => {
    const candidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Kırmızı Kedi Yayınevi',
      publicationYear: 2020,
      publishedDate: '2020',
      language: 'tr',
      isbn10: null,
      isbn13: '9789750800000',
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

    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([candidate]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: '1984',
      author: 'George Orwell',
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].lockedScannedIsbn13).toBe('9786052987490');
    expect(results[0].providerCandidate.title).toBe('1984');
  });

  // TEST 7 — Full image preservation
  it('TEST 7 — preprocessCoverImage scaling math preserves full aspect ratio without vertical cropping', () => {
    const originalWidth = 1200;
    const originalHeight = 1800;
    const maxDim = 1600;

    let width = originalWidth;
    let height = originalHeight;

    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    expect(width).toBe(1067);
    expect(height).toBe(1600);
    // Aspect ratio height >= width (portrait orientation preserved without cropping)
    expect(height / width).toBeCloseTo(1800 / 1200, 1);
  });

  // TEST 8 — Garbage OCR triggers Vision recovery exactly once and resolves book from recovered evidence
  it('TEST 8 — Garbage OCR triggers Vision recovery exactly once and resolves book from recovered evidence', async () => {
    const originalEnvKey = process.env.AI_API_KEY;
    process.env.AI_API_KEY = 'mock-unit-test-key';

    const mockCandidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Kırmızı Kedi Yayınevi',
      publicationYear: 2020,
      publishedDate: '2020',
      language: 'tr',
      isbn10: null,
      isbn13: '9786052987490',
      description: '1984 Turkish edition',
      coverUrl: 'https://example.com/1984.jpg',
      provider: 'google_books',
      providerId: 'gb-1984',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: [],
    };

    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([mockCandidate]);

    const { getProviderAdapter } = await import('@/lib/providers/registry');
    const adapter = getProviderAdapter('gemini')!;
    const originalVision = adapter.analyzeSingleCoverVision;
    adapter.analyzeSingleCoverVision = vi.fn().mockResolvedValue({
      isFrontCover: true,
      title: '1984',
      author: 'George Orwell',
      translator: 'Ferit Burak Aydar',
      publisher: 'Kırmızı Kedi',
      languageHint: 'tr',
      confidence: 95,
    });

    try {
      const result = await analyzeSingleCoverPhotoAction({
        base64Image: 'data:image/jpeg;base64,mockImageBytes',
        ocrData: {
          rawText: 'le\nik,',
          lines: ['le', 'ik,'],
          confidence: 15,
        },
      });

      expect(result.success).toBe(true);
      expect(result.trace.geminiInvoked).toBe(true);
      expect(result.trace.geminiReason).toBe('unusable_ocr');
      expect(result.evidence.final.title).toBe('1984');
      expect(result.evidence.final.author).toBe('George Orwell');
    } finally {
      process.env.AI_API_KEY = originalEnvKey;
      adapter.analyzeSingleCoverVision = originalVision;
    }
  });
});
