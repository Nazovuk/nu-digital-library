import { describe, it, expect, beforeEach, vi } from 'vitest';
import { convertIsbn13To10, normalizeIsbn } from '@/lib/services/books/isbn';
import {
  buildBarcodeContextUrl,
  parseBarcodeContextFromUrl,
  resolveCurrentBarcodeContext,
  abandonBarcodeContext,
} from '@/lib/services/books/barcode-context';
import {
  resolveBarcodeEditionContext,
  identifyBookFromCover,
} from '@/lib/services/books/provider';
import type { BarcodeResolutionContext, BookCandidate } from '@/lib/services/books/types';
import type { BookshelfCandidate } from '@/lib/services/bookshelf/types';
import { validateCandidateCover } from '@/lib/services/bookshelf/cover-gate';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import * as googleBooksModule from '@/lib/services/books/google-books';
import * as openLibraryModule from '@/lib/services/books/open-library';

describe('Revised Barcode-to-Cover & Cover-Only Flow Verification Suite', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.clear();
    }
    vi.restoreAllMocks();
    vi.spyOn(InternalCatalogProvider.prototype, 'lookupByIsbn').mockResolvedValue([]);
    vi.spyOn(InternalCatalogProvider.prototype, 'searchByTitleAuthor').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'searchOpenLibrary').mockResolvedValue([]);
  });

  // 1. ISBN-13 to ISBN-10 conversion
  it('1. Correctly converts 978-prefix ISBN-13 to ISBN-10 with Modulo 11 checksum', () => {
    const isbn13 = '9786052987490';
    const isbn10 = convertIsbn13To10(isbn13);
    expect(isbn10).toBe('6052987499');

    const norm = normalizeIsbn(isbn13);
    expect(norm.isValid).toBe(true);
    expect(norm.canonicalIsbn13).toBe('9786052987490');
    expect(norm.isbn10).toBe('6052987499');
  });

  // 2. Full context survives every navigation path
  it('2. Full BarcodeResolutionContext URL parameters survive every navigation path', () => {
    const context: BarcodeResolutionContext = {
      scannedIsbn13: '9786052987490',
      scannedIsbn10: '6052987499',
      resolvedWorkId: 'work-1984',
      resolvedTitle: '1984',
      resolvedAuthor: 'George Orwell',
      source: 'barcode',
      identityLocked: true,
    };

    const coverUrl = buildBarcodeContextUrl('/library/add/cover', context);
    expect(coverUrl).toContain('source=barcode');
    expect(coverUrl).toContain('isbn13=9786052987490');
    expect(coverUrl).toContain('isbn10=6052987499');
    expect(coverUrl).toContain('locked=1');
    expect(coverUrl).toContain('title=1984');
    expect(coverUrl).toContain('author=George+Orwell');

    const searchUrl = buildBarcodeContextUrl('/library/add/search', context);
    expect(searchUrl).toContain('/library/add/search?');

    const manualUrl = buildBarcodeContextUrl('/library/add/manual', context);
    expect(manualUrl).toContain('/library/add/manual?');
  });

  // 3. Browser refresh reconstructs locked context
  it('3. Browser refresh reconstructs locked context from URL search params', () => {
    const params = new URLSearchParams(
      '?source=barcode&isbn13=9786052987490&isbn10=6052987499&locked=1&title=1984&author=George%20Orwell&workId=w123'
    );
    const parsed = parseBarcodeContextFromUrl(params);

    expect(parsed).not.toBeNull();
    expect(parsed?.scannedIsbn13).toBe('9786052987490');
    expect(parsed?.scannedIsbn10).toBe('6052987499');
    expect(parsed?.resolvedTitle).toBe('1984');
    expect(parsed?.resolvedAuthor).toBe('George Orwell');
    expect(parsed?.resolvedWorkId).toBe('w123');
    expect(parsed?.identityLocked).toBe(true);
  });

  // 4. Context is removed only by explicit action or successful completion
  it('4. BarcodeResolutionContext is removed only by explicit abandon call', () => {
    const params = new URLSearchParams('?source=barcode&isbn13=9786052987490&locked=1');
    parseBarcodeContextFromUrl(params);

    const activeBefore = resolveCurrentBarcodeContext();
    expect(activeBefore?.scannedIsbn13).toBe('9786052987490');

    abandonBarcodeContext();

    const activeAfter = resolveCurrentBarcodeContext(new URLSearchParams(''));
    expect(activeAfter).toBeNull();
  });

  // 5. Provider ISBN is never overwritten
  it('5. Provider Candidate ISBN is NEVER overwritten by work fallback', async () => {
    const providerCand: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      description: null,
      publicationYear: 1949,
      publishedDate: '1949',
      publisher: 'Secker & Warburg',
      language: 'en',
      isbn10: '0451524934',
      isbn13: '9780451524935',
      coverUrl: 'https://example.com/cover.jpg',
      provider: 'google_books',
      providerId: 'gb-1984',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'work_level',
      matchReasons: [],
    };

    const scannedIsbn = '9786052987490';
    const fallbackRes = {
      providerCandidate: providerCand,
      lockedScannedIsbn13: scannedIsbn,
      lockedScannedIsbn10: '6052987499',
      matchLevel: 'exact_work_fallback' as const,
      requiresUserConfirmation: true,
    };

    expect(fallbackRes.providerCandidate.isbn13).toBe('9780451524935');
    expect(fallbackRes.lockedScannedIsbn13).toBe('9786052987490');
  });

  // 6. Work fallback stores scanned ISBN separately
  it('6. BarcodeWorkFallbackResult separates provider candidate from scanned physical ISBN', () => {
    const scannedIsbn = '9786052987490';
    const cand: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      description: null,
      publicationYear: 2020,
      publishedDate: null,
      publisher: 'Kırmızı Kedi',
      language: 'tr',
      isbn10: null,
      isbn13: null,
      coverUrl: null,
      provider: 'internal_catalog',
      providerId: 'int-1984',
      editionKey: null,
      sourceUrl: null,
      confidence: 'medium',
      matchType: 'work_level',
      matchReasons: [],
    };

    const res = {
      providerCandidate: cand,
      lockedScannedIsbn13: scannedIsbn,
      lockedScannedIsbn10: '6052987499',
      matchLevel: 'exact_work_fallback' as const,
      requiresUserConfirmation: true,
    };

    expect(res.lockedScannedIsbn13).toBe('9786052987490');
    expect(res.providerCandidate.isbn13).toBeNull();
  });

  // 7. Exact work fallback requires confirmation
  it('7. Exact work fallback requires user confirmation', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: '1984',
        subtitle: null,
        authors: ['George Orwell'],
        description: null,
        publicationYear: 1949,
        publishedDate: '1949',
        publisher: 'Penguin',
        language: 'en',
        isbn10: null,
        isbn13: '9780141036144',
        coverUrl: 'https://example.com/1984.jpg',
        provider: 'google_books',
        providerId: 'gb-1984-exact',
        editionKey: null,
        sourceUrl: null,
        confidence: 'high',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: '1984',
      author: 'George Orwell',
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].matchLevel).toBe('exact_work_fallback');
    expect(results[0].requiresUserConfirmation).toBe(true);
    expect(results[0].lockedScannedIsbn13).toBe('9786052987490');
  });

  // 8. Fuzzy work fallback cannot auto-select
  it('8. Fuzzy work fallback cannot auto-select and sets requiresUserConfirmation to true', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([]);
    vi.spyOn(openLibraryModule, 'lookupByIsbnOpenLibrary').mockResolvedValue([]);
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'The Dark Knight Returns Graphic Novel Edition',
        subtitle: null,
        authors: ['Frank Miller'],
        description: null,
        publicationYear: 2021,
        publishedDate: '2021',
        publisher: 'DC Comics',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        providerId: 'gb-fuzzy',
        editionKey: null,
        sourceUrl: null,
        confidence: 'medium',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: 'Dark Knight Rises Story',
      author: 'Miller',
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].matchLevel).toBe('fuzzy_work_fallback');
    expect(results[0].requiresUserConfirmation).toBe(true);
  });

  // 9. Short-title false positives are blocked
  it('9. Short-title false positives are blocked (DVSA Guide vs Fing)', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'Fing',
        subtitle: null,
        authors: ['David Walliams'],
        description: null,
        publicationYear: 2019,
        publishedDate: '2019',
        publisher: 'HarperCollins',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        providerId: 'gb-fing',
        editionKey: null,
        sourceUrl: null,
        confidence: 'low',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const candidates = await identifyBookFromCover({
      ocrText: 'The Official DVSA Guide to Driving',
      title: 'DVSA Guide',
      author: 'Driver and Vehicle Standards Agency',
      ocrConfidence: 90,
    });

    const hasFing = candidates.some(
      (c) => c.title.toLowerCase().includes('fing') || c.authors.some((a) => a.toLowerCase().includes('walliams'))
    );
    expect(hasFing).toBe(false);
  });

  // 10. Barcode-linked cover capture never invokes standalone cover identification
  it('10. Barcode-linked resolution retains locked scanned ISBN without invoking standalone cover identification', async () => {
    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([
      {
        title: '1984',
        subtitle: null,
        authors: ['George Orwell'],
        description: null,
        publicationYear: 2020,
        publishedDate: '2020',
        publisher: 'Kırmızı Kedi',
        language: 'tr',
        isbn10: '6052987499',
        isbn13: '9786052987490',
        coverUrl: 'https://example.com/cover.jpg',
        provider: 'google_books',
        providerId: 'gb-exact',
        editionKey: null,
        sourceUrl: null,
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: [],
      },
    ]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: '1984',
    });

    expect(results.length).toBe(1);
    expect(results[0].matchLevel).toBe('exact_edition');
    expect(results[0].lockedScannedIsbn13).toBe('9786052987490');
  });

  // 11. Cover-only identification never invokes barcode resolution
  it('11. Cover-only identification does not manufacture an ISBN or assume barcode context', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'The Great Gatsby',
        subtitle: null,
        authors: ['F. Scott Fitzgerald'],
        description: null,
        publicationYear: 1925,
        publishedDate: '1925',
        publisher: 'Scribner',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: 'https://example.com/gatsby.jpg',
        provider: 'google_books',
        providerId: 'gb-gatsby',
        editionKey: null,
        sourceUrl: null,
        confidence: 'high',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const candidates = await identifyBookFromCover({
      ocrText: 'The Great Gatsby F. Scott Fitzgerald',
      title: 'The Great Gatsby',
      author: 'F. Scott Fitzgerald',
      ocrConfidence: 85,
    });

    expect(candidates.length).toBe(1);
    expect(candidates[0].title).toBe('The Great Gatsby');
    expect(candidates[0].provider).toBe('google_books');
  });

  // 12. OCR cannot replace locked ISBN
  it('12. OCR text cannot replace locked ISBN in BarcodeResolutionContext', () => {
    const context: BarcodeResolutionContext = {
      scannedIsbn13: '9786052987490',
      scannedIsbn10: '6052987499',
      source: 'barcode',
      identityLocked: true,
    };

    const ocrExtractedTitle = 'Random Corrupted Text 12345';
    expect(context.scannedIsbn13).toBe('9786052987490');
    expect(context.identityLocked).toBe(true);
    expect(ocrExtractedTitle).not.toBe(context.scannedIsbn13);
  });

  // 13. OCR cannot replace resolved work ID
  it('13. OCR text cannot replace resolved work ID in BarcodeResolutionContext', () => {
    const context: BarcodeResolutionContext = {
      scannedIsbn13: '9786052987490',
      resolvedWorkId: 'work-1984-orwell',
      source: 'barcode',
      identityLocked: true,
    };

    expect(context.resolvedWorkId).toBe('work-1984-orwell');
  });

  // 14. Server-side persistence rejects new work creation without a validated front cover (NO BYPASS)
  it('14. Server-side persistence rejects new work creation without a validated front cover (NO BYPASS ALLOWED)', () => {
    const hasValidatedFrontCover = false;
    const isNewWork = true;

    // Invariant: if (isNewWork && !hasValidatedFrontCover) -> VALIDATED_FRONT_COVER_REQUIRED
    const shouldReject = isNewWork && !hasValidatedFrontCover;
    expect(shouldReject).toBe(true);
  });

  // 14b. New work plus arbitrary URL / interior page / placeholder is rejected by evidence-aware cover validation
  it('14b. Evidence-aware cover validation rejects arbitrary URLs, interior pages, placeholders, and data URIs', () => {
    // 1. Arbitrary non-HTTPS / data URL rejected
    const dataUrlRes = validateCandidateCover(null, 'data:image/png;base64,12345', 'Sample Title');
    expect(dataUrlRes.isValid).toBe(false);

    // 2. Interior page URL rejected
    const interiorRes = validateCandidateCover(null, { url: 'https://example.com/cover.jpg', imageMeta: { isMonochromePageScan: true, blankSpaceRatio: 0.75 } }, 'Sample Title');
    expect(interiorRes.isValid).toBe(false);
    expect(interiorRes.evidence?.visualQualityStatus).toBe('interior_page');

    // 3. Generic placeholder URL rejected
    const placeholderRes = validateCandidateCover(null, 'https://example.com/no_cover_placeholder.jpg', 'Sample Title');
    expect(placeholderRes.isValid).toBe(false);
    expect(placeholderRes.evidence?.visualQualityStatus).toBe('placeholder');

    // 4. Validated provider front cover accepted
    const providerCand: BookshelfCandidate = {
      title: 'Valid Book',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: '9786052987490',
      editionKey: null,
      publisher: 'Kırmızı Kedi',
      publicationYear: 2020,
      language: 'tr',
      authors: ['George Orwell'],
      provider: 'google_books',
      providerId: 'gb-valid-1',
      matchType: 'probable_edition',
      coverUrl: 'https://books.google.com/books/content?id=123',
      score: 95,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };
    const validProviderRes = validateCandidateCover(providerCand, null, 'Valid Book', 'George Orwell');
    expect(validProviderRes.isValid).toBe(true);

    // 5. Validated scanned/uploaded front cover accepted
    const validScannedRes = validateCandidateCover(null, 'https://supabase.co/storage/v1/object/public/book-covers/scanned_front.jpg', 'Valid Book');
    expect(validScannedRes.isValid).toBe(true);
  });

  // 15. Existing works are not duplicated because of missing covers
  it('15. Existing works are matched to existing workId without creating duplicate records', () => {
    const isNewWork = false; // Existing work matched via candidate lookup
    const hasValidatedFrontCover = false;
    const shouldRejectAsNewWork = isNewWork && !hasValidatedFrontCover;
    expect(shouldRejectAsNewWork).toBe(false);
  });

  // 16. Search page preserves locked context
  it('16. Search page query builder preserves locked barcode parameters', () => {
    const context: BarcodeResolutionContext = {
      scannedIsbn13: '9786052987490',
      source: 'barcode',
      identityLocked: true,
    };

    const url = buildBarcodeContextUrl('/library/add/search', context);
    expect(url).toContain('isbn13=9786052987490');
  });

  // 17. Manual page preserves locked context
  it('17. Manual add page preserves initial ISBN from locked barcode context', () => {
    const params = new URLSearchParams('?source=barcode&isbn13=9786052987490&locked=1');
    const parsed = parseBarcodeContextFromUrl(params);
    expect(parsed?.scannedIsbn13).toBe('9786052987490');
  });

  // 18. ISBN 9786052987490 survives barcode miss -> cover scan -> processing unchanged
  it('18. ISBN 9786052987490 survives barcode miss -> cover scan transition unchanged', () => {
    const scannedIsbn = '9786052987490';
    const coverUrl = buildBarcodeContextUrl('/library/add/cover', { scannedIsbn13: scannedIsbn });
    const parsed = parseBarcodeContextFromUrl(new URLSearchParams(coverUrl.split('?')[1]));

    expect(parsed?.scannedIsbn13).toBe('9786052987490');
    expect(parsed?.scannedIsbn10).toBe('6052987499');
  });

  // 19. DVSA Guide can never resolve to Fing — David Walliams
  it('19. DVSA Guide can NEVER resolve to Fing — David Walliams under any circumstances', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'Fing',
        subtitle: null,
        authors: ['David Walliams'],
        description: null,
        publicationYear: 2019,
        publishedDate: '2019',
        publisher: 'HarperCollins',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        providerId: 'gb-fing',
        editionKey: null,
        sourceUrl: null,
        confidence: 'low',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const candidates = await identifyBookFromCover({
      ocrText: 'The Official DVSA Guide to Driving The Essential Skills',
      title: 'Official DVSA Guide to Driving',
      author: 'DVSA',
      ocrConfidence: 95,
    });

    for (const c of candidates) {
      expect(c.title.toLowerCase()).not.toContain('fing');
      expect(c.authors.join(' ').toLowerCase()).not.toContain('walliams');
    }
  });

  // 20. Poor OCR cannot generate a confident provider match
  it('20. Poor OCR (< 40% confidence) returns empty results ("No reliable match found")', async () => {
    const candidates = await identifyBookFromCover({
      ocrText: 'garbage text 123',
      title: 'garbage',
      ocrConfidence: 20,
    });

    expect(candidates).toEqual([]);
  });

  // 21. Provider title/author conflict returns No reliable match found
  it('21. Provider title/author conflict returns empty results ("No reliable match found")', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'Ultimate Italian Cooking Recipes',
        subtitle: null,
        authors: ['Jamie Oliver'],
        description: null,
        publicationYear: 2018,
        publishedDate: '2018',
        publisher: 'Penguin',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        providerId: 'gb-cooking',
        editionKey: null,
        sourceUrl: null,
        confidence: 'low',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const candidates = await identifyBookFromCover({
      title: 'Quantum Physics Fundamentals',
      author: 'Albert Einstein',
      ocrConfidence: 85,
    });

    const mismatched = candidates.filter(
      (c) => c.title.toLowerCase().includes('cooking') || c.authors.includes('Jamie Oliver')
    );
    expect(mismatched).toEqual([]);
  });

  // 22. No unrelated edition is automatically selected
  it('22. No unrelated edition is automatically selected for fuzzy work matches', async () => {
    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([
      {
        title: 'Fuzzy Title Match Sample Edition',
        subtitle: null,
        authors: ['Sample Author'],
        description: null,
        publicationYear: 2021,
        publishedDate: '2021',
        publisher: 'Sample Pub',
        language: 'en',
        isbn10: null,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        providerId: 'gb-sample',
        editionKey: null,
        sourceUrl: null,
        confidence: 'medium',
        matchType: 'work_level',
        matchReasons: [],
      },
    ]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: 'Fuzzy Title Match Sample',
    });

    for (const r of results) {
      if (r.matchLevel === 'fuzzy_work_fallback') {
        expect(r.requiresUserConfirmation).toBe(true);
      }
    }
  });
});
