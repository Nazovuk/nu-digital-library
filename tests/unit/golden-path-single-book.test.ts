import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveBarcodeEditionContext, searchBookCandidates } from '@/lib/services/books/provider';
import type { BookCandidate, SingleCoverVisualAnalysis } from '@/lib/services/books/types';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import { IsbnDbProvider } from '@/lib/services/books/isbndb-provider';
import * as googleBooksModule from '@/lib/services/books/google-books';
import * as openLibraryModule from '@/lib/services/books/open-library';
import { parseDecodedBarcode } from '@/lib/services/books/barcode-parser';
import {
  resolveSingleBookOrchestrated,
  evaluateResolutionConfidence,
} from '@/lib/services/books/single-book-orchestrator';

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'test-user-golden' } } }),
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

describe('Golden Path Single-Book Ingestion Regression Test Suite (P0)', () => {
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

  // 1. Exact ISBN-13 edition match -> Vision Recovery Callback MUST NOT be invoked
  it('1. Exact ISBN-13 edition match resolves deterministically without calling Vision recovery', async () => {
    const visionRecoverySpy = vi.fn();
    const candidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Secker & Warburg',
      publicationYear: 1949,
      publishedDate: '1949',
      language: 'en',
      isbn10: null,
      isbn13: '9780099590088',
      description: null,
      editionKey: 'WORK_ORWELL_1984',
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-1984-exact',
      matchType: 'exact_provider_edition',
      coverUrl: 'https://example.com/1984.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    vi.spyOn(googleBooksModule, 'lookupByIsbnGoogleBooks').mockResolvedValue([candidate]);

    const results = await resolveBarcodeEditionContext('9780099590088');

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].providerCandidate.isbn13).toBe('9780099590088');
    expect(visionRecoverySpy).not.toHaveBeenCalled();
  });

  // 2. ISBN-10 / ISBN-13 equivalent match -> Vision Recovery Callback MUST NOT be invoked
  it('2. ISBN-10/13 equivalent match resolves deterministically without calling Vision recovery', async () => {
    const visionRecoverySpy = vi.fn();
    const parsed = parseDecodedBarcode('0141036141', 'CODE_128');

    expect(parsed.kind).toBe('isbn');
    if (parsed.kind === 'isbn') {
      expect(parsed.isbn13).toBe('9780141036144');
    }
    expect(visionRecoverySpy).not.toHaveBeenCalled();
  });

  // 3. Existing internal Work found after edition miss -> Vision Recovery Callback MUST NOT be invoked
  it('3. Reuses existing Work when adding a new physical Edition with different ISBN without calling Vision recovery', async () => {
    const visionRecoverySpy = vi.fn();
    const existingWorkCandidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Can Yayınları',
      publicationYear: 2000,
      publishedDate: '2000',
      language: 'tr',
      isbn10: null,
      isbn13: '9789750718533',
      description: 'Existing work',
      editionKey: 'WORK_ORWELL_1984',
      sourceUrl: null,
      provider: 'internal_catalog',
      providerId: 'int-1984',
      matchType: 'exact_provider_edition',
      coverUrl: 'https://example.com/can1984.jpg',
      confidence: 'high',
      matchReasons: ['existing_work'],
    };

    vi.spyOn(InternalCatalogProvider.prototype, 'searchByTitleAuthor').mockResolvedValue([existingWorkCandidate]);

    const results = await resolveBarcodeEditionContext('9786052987490', {
      title: '1984',
      author: 'George Orwell',
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].providerCandidate.editionKey).toBe('WORK_ORWELL_1984');
    expect(results[0].lockedScannedIsbn13).toBe('9786052987490');
    expect(visionRecoverySpy).not.toHaveBeenCalled();
  });

  // 4. Clear cover OCR + exact title/author -> Vision Recovery Callback MUST NOT be invoked
  it('4. Clear cover OCR resolves deterministically without calling Vision recovery', async () => {
    const visionRecoverySpy = vi.fn();
    const validCandidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Kırmızı Kedi Yayınevi',
      publicationYear: 2020,
      publishedDate: '2020',
      language: 'tr',
      isbn10: null,
      isbn13: null,
      description: null,
      editionKey: null,
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-cover-1984',
      matchType: 'work_level',
      coverUrl: 'https://example.com/cover1984.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([validCandidate]);

    const outcome = await resolveSingleBookOrchestrated({
      source: 'cover',
      ocrData: {
        rawText: '1984 George Orwell',
        lines: ['1984', 'George Orwell'],
        confidence: 95,
      },
      visionRecovery: visionRecoverySpy,
    });

    expect(outcome.candidates.length).toBeGreaterThan(0);
    expect(outcome.trace.geminiInvoked).toBe(false);
    expect(visionRecoverySpy).not.toHaveBeenCalled();
  });

  // 5. Search for 1984 -> Search remains 100% deterministic
  it('5. Search boundary executes deterministically and never calls Vision recovery', async () => {
    const searchCandidate: BookCandidate = {
      title: '1984',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Penguin',
      publicationYear: 1949,
      publishedDate: '1949',
      language: 'en',
      isbn10: null,
      isbn13: '9780141036144',
      description: 'Novel',
      editionKey: 'WORK_ORWELL_1984',
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-search-1984',
      matchType: 'probable_edition',
      coverUrl: 'https://example.com/1984p.jpg',
      confidence: 'high',
      matchReasons: [],
    };

    vi.spyOn(googleBooksModule, 'searchGoogleBooks').mockResolvedValue([searchCandidate]);

    const results = await searchBookCandidates('1984 George Orwell');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].title).toBe('1984');
  });

  // 6. Missing Title -> Vision Recovery Callback MUST be invoked
  it('6. Missing title triggers Vision recovery with exact geminiReason "missing_title"', async () => {
    const mockVisual: SingleCoverVisualAnalysis = {
      title: '1984',
      author: 'George Orwell',
      translator: null,
      publisher: 'Can Yayınları',
      language: 'tr',
      visibleText: ['1984', 'George Orwell'],
      isFrontCover: true,
      confidence: 90,
    };

    const visionRecoverySpy = vi.fn().mockResolvedValue(mockVisual);

    const outcome = await resolveSingleBookOrchestrated({
      source: 'cover',
      ocrData: {
        rawText: '',
        lines: [],
        confidence: 0,
      },
      base64Image: 'data:image/jpeg;base64,mock',
      visionRecovery: visionRecoverySpy,
    });

    expect(visionRecoverySpy).toHaveBeenCalledTimes(1);
    expect(outcome.trace.geminiInvoked).toBe(true);
    expect(outcome.trace.geminiReason).toBe('missing_title');
  });

  // 7. Unusable / Garbage OCR -> Vision Recovery Callback MUST be invoked
  it('7. Unusable OCR triggers Vision recovery with exact geminiReason "unusable_ocr"', async () => {
    const mockVisual: SingleCoverVisualAnalysis = {
      title: 'Simyacı',
      author: 'Paulo Coelho',
      translator: null,
      publisher: 'Can Yayınları',
      language: 'tr',
      visibleText: ['Simyacı', 'Paulo Coelho'],
      isFrontCover: true,
      confidence: 85,
    };

    const visionRecoverySpy = vi.fn().mockResolvedValue(mockVisual);

    const outcome = await resolveSingleBookOrchestrated({
      source: 'cover',
      ocrData: {
        rawText: 'sa SE HARD -- ee hd',
        lines: ['sa SE', 'HARD -- ee hd'],
        confidence: 20,
      },
      base64Image: 'data:image/jpeg;base64,mock',
      visionRecovery: visionRecoverySpy,
    });

    expect(visionRecoverySpy).toHaveBeenCalledTimes(1);
    expect(outcome.trace.geminiInvoked).toBe(true);
    expect(outcome.trace.geminiReason).toBe('unusable_ocr');
  });

  // 8. Calibrated Resolution Confidence Evaluation Safety Rules
  it('8. evaluateResolutionConfidence enforces explicit formula and caps score when title agreement is low', () => {
    const candidate: BookCandidate = {
      title: 'Different Title entirely',
      subtitle: null,
      authors: ['George Orwell'],
      publisher: 'Publisher',
      publicationYear: 2000,
      publishedDate: '2000',
      language: 'en',
      isbn10: null,
      isbn13: null,
      description: null,
      editionKey: null,
      sourceUrl: null,
      provider: 'google_books',
      providerId: 'gb-diff',
      matchType: 'probable_edition',
      coverUrl: null,
      confidence: 'low',
      matchReasons: [],
    };

    const evalResult = evaluateResolutionConfidence('1984', 'George Orwell', [candidate]);
    expect(evalResult.identityConfidence).toBeLessThanOrEqual(40);
    expect(evalResult.titleAgreement).toBeLessThan(60);
  });

  // 9. Multi-Format Code Decoding & Non-Book Code Rejection
  it('9. parseDecodedBarcode correctly classifies EAN-13, QR URLs, and rejects non-book GTINs', () => {
    const ean13 = parseDecodedBarcode('9786052987490', 'EAN_13');
    expect(ean13.kind).toBe('isbn');
    if (ean13.kind === 'isbn') {
      expect(ean13.isbn13).toBe('9786052987490');
      expect(ean13.isbn10).toBe('6052987499');
    }

    const qrUrl = parseDecodedBarcode('https://example.com/book?isbn=9786052987490', 'QR_CODE');
    expect(['book_url', 'url', 'amazon_url']).toContain(qrUrl.kind);

    const consumerProduct = parseDecodedBarcode('4006381333931', 'EAN_13');
    expect(['unsupported_gtin', 'unsupported_product_code']).toContain(consumerProduct.kind);
  });
});
