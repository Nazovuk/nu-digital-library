// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isValidLibraryCoverUrl, validateCandidateCover } from '@/lib/services/bookshelf/cover-gate';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import type { DetectedSpine, BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Bookshelf Strict Cover Gate Test Suite', () => {
  it('1. isValidLibraryCoverUrl strictly rejects base64 spine crops, whole-shelf crops, HTTP URLs, and empty values', () => {
    expect(isValidLibraryCoverUrl(null)).toBe(false);
    expect(isValidLibraryCoverUrl('')).toBe(false);
    expect(isValidLibraryCoverUrl('data:image/jpeg;base64,12345')).toBe(false); // Base64 crop rejected!
    expect(isValidLibraryCoverUrl('http://example.com/cover.jpg')).toBe(false); // Non-HTTPS rejected!
    expect(isValidLibraryCoverUrl('https://covers.openlibrary.org/b/id/12345-L.jpg')).toBe(true); // Valid HTTPS cover!
    expect(isValidLibraryCoverUrl('https://books.google.com/books/content?id=123')).toBe(true);
  });

  it('2. validateCandidateCover validates candidate cover sources properly', () => {
    const validCandidate: BookshelfCandidate = {
      title: 'Valid Book',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Author'],
      provider: 'open_library',
      providerId: 'ol-c1',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/12345-L.jpg',
      score: 90,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const resValid = validateCandidateCover(validCandidate);
    expect(resValid.isValid).toBe(true);
    expect(resValid.coverUrl).toBe('https://covers.openlibrary.org/b/id/12345-L.jpg');

    const invalidCandidate: BookshelfCandidate = {
      title: 'No Cover Book',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Author'],
      provider: 'google_books',
      providerId: 'gb-c2',
      matchType: 'probable_edition',
      coverUrl: null,
      score: 90,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const resInvalid = validateCandidateCover(invalidCandidate);
    expect(resInvalid.isValid).toBe(false);
    expect(resInvalid.coverUrl).toBeNull();
  });

  it('3. a new work without a validated cover is marked as rejected_missing_cover and blocks batch submission', () => {
    const coverlessSpine: DetectedSpine = {
      id: 'spine-coverless',
      boundingBox: { x: 10, y: 10, width: 15, height: 70 },
      croppedSpineDataUrl: 'data:image/jpeg;base64,spineCropData',
      ocrRawText: 'Coverless Book',
      ocrCleanText: 'Coverless Book',
      detectedTitle: 'Coverless Book',
      detectedAuthor: 'Author X',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 80,
      candidates: [],
      selectedCandidate: null, // No candidate cover!
      userCorrections: {},
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    const summary = buildBatchPayloadAndSummary([coverlessSpine], 'want_to_read');

    expect(summary.rejectedMissingCoverCount).toBe(1);
    expect(summary.items[0].proposedOutcome).toBe('rejected_missing_cover');
    expect(summary.isValidForSubmission).toBe(false);
    expect(summary.submissionError).toContain('requires a validated cover');
  });

  it('4. whole-shelf and spine crops cannot be saved as permanent candidateCoverUrl', () => {
    const spine: DetectedSpine = {
      id: 'spine-crop-test',
      boundingBox: { x: 10, y: 10, width: 15, height: 70 },
      croppedSpineDataUrl: 'data:image/jpeg;base64,wholeShelfCropBytes',
      ocrRawText: 'Test Book',
      ocrCleanText: 'Test Book',
      detectedTitle: 'Test Book',
      detectedAuthor: 'Author Y',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 90,
      candidates: [],
      selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    const summary = buildBatchPayloadAndSummary([spine], 'want_to_read');

    expect(summary.confirmedBooks[0].candidateCoverUrl).toBeNull();
  });

  it('5. User upload cover validation strictly enforces generic visual quality standards', () => {
    // 1. Interior page upload rejected
    const interiorPageUpload = {
      url: 'https://covers.openlibrary.org/b/id/5428682-L.jpg',
      imageMeta: { width: 400, height: 588, isMonochromePageScan: true, blankSpaceRatio: 0.72 },
    };
    const resInterior = validateCandidateCover(null, interiorPageUpload, 'Gölgede Kalan İzler');
    expect(resInterior.isValid).toBe(false);
    expect(resInterior.evidence?.visualQualityStatus).toBe('interior_page');
    expect(resInterior.error).toContain('Interior page scan detected');

    // 2. Generic placeholder upload rejected
    const placeholderUpload = 'https://example.com/images/blank_cover_placeholder.png';
    const resPlaceholder = validateCandidateCover(null, placeholderUpload, 'Some Title');
    expect(resPlaceholder.isValid).toBe(false);
    expect(resPlaceholder.evidence?.visualQualityStatus).toBe('placeholder');

    // 3. Document page scan URL rejected
    const pageScanUrl = 'https://example.com/books/title_page.jpg?page=1';
    const resPage = validateCandidateCover(null, pageScanUrl, 'Title Page Book');
    expect(resPage.isValid).toBe(false);
    expect(resPage.evidence?.visualQualityStatus).toBe('interior_page');

    // 4. Valid front cover upload accepted
    const validFrontUpload = 'https://supabase.co/storage/v1/object/public/book-covers/valid_front.jpg';
    const resValidFront = validateCandidateCover(null, validFrontUpload, 'Valid Book');
    expect(resValidFront.isValid).toBe(true);
    expect(resValidFront.evidence?.visualQualityStatus).toBe('front_cover');
  });
});
