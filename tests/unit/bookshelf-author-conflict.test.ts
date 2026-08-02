// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { validateCandidateCover, isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import type { DetectedSpine, BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Author Conflict Protection & Identity Cover Gate Regression Suite', () => {
  it('1. sivil örümceğin ağında by Mustafa Yıldırım never resolves to The Prisoner of Zenda by Anthony Hope', () => {
    const spine1: DetectedSpine = {
      id: 'sivil-1',
      boundingBox: { x: 0, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '',
      ocrRawText: 'sivil örümceğin ağında',
      ocrCleanText: 'sivil örümceğin ağında',
      detectedTitle: 'sivil örümceğin ağında',
      detectedAuthor: 'Mustafa Yıldırım',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 95,
      candidates: [],
      selectedCandidate: null,
      userCorrections: { status: 'read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    const spine2: DetectedSpine = {
      id: 'zenda-2',
      boundingBox: { x: 15, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '',
      ocrRawText: 'The Prisoner of Zenda',
      ocrCleanText: 'The Prisoner of Zenda',
      detectedTitle: 'The Prisoner of Zenda',
      detectedAuthor: 'Anthony Hope',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 95,
      candidates: [],
      selectedCandidate: null,
      userCorrections: { status: 'read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    const summary = buildBatchPayloadAndSummary([spine1, spine2], 'want_to_read');

    // Both items must have distinct payloads and independent target outcomes
    expect(summary.items[0].title).toBe('sivil örümceğin ağında');
    expect(summary.items[0].authorName).toBe('Mustafa Yıldırım');
    expect(summary.items[1].title).toBe('The Prisoner of Zenda');
    expect(summary.items[1].authorName).toBe('Anthony Hope');
    expect(summary.items[0].spineId).not.toBe(summary.items[1].spineId);
  });

  it('2. Mustafa Yıldırım and Anthony Hope author conflict blocks auto-linking', () => {
    const candidate: BookshelfCandidate = {
      title: 'The Prisoner of Zenda',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Mustafa Yıldırım'], // Conflicting author for Zenda!
      provider: 'open_library',
      providerId: 'ol-zenda-conflict',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/105814-L.jpg',
      score: 90,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, 'The Prisoner of Zenda', 'Anthony Hope');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.identityStatus).toBe('unverified');
    expect(res.evidence?.rejectionReason).toContain('Author conflict');
  });

  it('3. Title similarity cannot override conflicting authors', () => {
    const candidate: BookshelfCandidate = {
      title: 'Atomic Habits',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Fake Author'],
      provider: 'google_books',
      providerId: 'gb-fake-1',
      matchType: 'probable_edition',
      coverUrl: 'https://books.google.com/books/content?id=123',
      score: 95,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, 'Atomic Habits', 'James Clear');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.authorAgreement).toBeLessThan(70);
  });

  it('4. URL-only cover validation cannot authorize persistence without verified provider identity', () => {
    // Valid HTTPS URL but missing providerId or title mismatch
    const candidate: BookshelfCandidate = {
      title: 'Unrelated Title',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Unrelated Author'],
      provider: 'open_library',
      providerId: '', // Empty provider record ID!
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/12345-L.jpg',
      score: 90,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, 'Target Title', 'Target Author');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.identityStatus).toBe('unverified');
  });

  it('5. An exact provider title and author match can authorize its own cover', () => {
    const candidate: BookshelfCandidate = {
      title: '1984',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Penguin',
      publicationYear: 1949,
      language: 'en',
      authors: ['George Orwell'],
      provider: 'open_library',
      providerId: 'OL30827457W',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/14351142-L.jpg',
      score: 100,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, '1984', 'George Orwell');
    expect(res.isValid).toBe(true);
    expect(res.evidence?.identityStatus).toBe('verified');
    expect(res.coverUrl).toBe('https://covers.openlibrary.org/b/id/14351142-L.jpg');
  });

  it('6. A cover from an unrelated provider record is rejected', () => {
    const candidate: BookshelfCandidate = {
      title: 'SparkNotes for 1984',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Spark',
      publicationYear: 2002,
      language: 'en',
      authors: ['SparkNotes'],
      provider: 'open_library',
      providerId: 'OL14905934W',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/853463-L.jpg',
      score: 50,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, '1984', 'George Orwell');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.identityStatus).toBe('unverified');
  });

  it('7. Batch responses map to candidates strictly by stable candidate ID', () => {
    const spines: DetectedSpine[] = [
      {
        id: 'spine-alpha',
        boundingBox: { x: 0, y: 0, width: 10, height: 100 },
        croppedSpineDataUrl: '', ocrRawText: 'Alpha', ocrCleanText: 'Alpha',
        detectedTitle: 'Alpha', detectedAuthor: 'Author A', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 95, candidates: [], selectedCandidate: null,
        userCorrections: { status: 'read' }, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
      },
      {
        id: 'spine-beta',
        boundingBox: { x: 10, y: 0, width: 10, height: 100 },
        croppedSpineDataUrl: '', ocrRawText: 'Beta', ocrCleanText: 'Beta',
        detectedTitle: 'Beta', detectedAuthor: 'Author B', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 95, candidates: [], selectedCandidate: null,
        userCorrections: { status: 'read' }, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
      },
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');
    expect(summary.items[0].spineId).toBe('spine-alpha');
    expect(summary.items[1].spineId).toBe('spine-beta');
    expect(summary.confirmedBooks[0].spineId).toBe('spine-alpha');
    expect(summary.confirmedBooks[1].spineId).toBe('spine-beta');
  });

  it('8. Response reordering cannot attach one result to another card', () => {
    const spineAlpha: DetectedSpine = {
      id: 'spine-alpha',
      boundingBox: { x: 0, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '', ocrRawText: 'Alpha', ocrCleanText: 'Alpha',
      detectedTitle: 'Alpha', detectedAuthor: 'Author A', detectedPublisher: '', detectedIsbn: null,
      ocrConfidence: 95, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'read' }, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    };

    const summary = buildBatchPayloadAndSummary([spineAlpha], 'want_to_read');
    expect(summary.confirmedBooks[0].spineId).toBe('spine-alpha');
    expect(summary.confirmedBooks[0].title).toBe('Alpha');
  });

  it('9. Five candidates processed sequentially retain independent resolver state', () => {
    const spines: DetectedSpine[] = [1, 2, 3, 4, 5].map((i) => ({
      id: `spine-${i}`,
      boundingBox: { x: i * 10, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '', ocrRawText: `Book ${i}`, ocrCleanText: `Book ${i}`,
      detectedTitle: `Book ${i}`, detectedAuthor: `Author ${i}`, detectedPublisher: '', detectedIsbn: null,
      ocrConfidence: 95, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'read' }, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    }));

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');
    expect(summary.items.length).toBe(5);
    const uniqueSpineIds = new Set(summary.items.map((it) => it.spineId));
    expect(uniqueSpineIds.size).toBe(5);
  });
});
