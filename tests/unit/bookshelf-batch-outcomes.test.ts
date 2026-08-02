// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import type { DetectedSpine, BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Bookshelf Batch Outcome Classification Test Suite', () => {
  it('1. classifies batch items into explicit outcomes (added_new_work, already_in_library, etc.)', () => {
    const cand1: BookshelfCandidate = {
      title: 'New Book 1',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher 1',
      publicationYear: 2024,
      language: 'en',
      authors: ['Author 1'],
      provider: 'open_library',
      providerId: 'ol-1',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/111-L.jpg',
      score: 95,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const spines: DetectedSpine[] = [
      {
        id: 's1',
        boundingBox: { x: 10, y: 10, width: 10, height: 70 },
        croppedSpineDataUrl: 'data:image/jpeg;base64,stub',
        ocrRawText: 'New Book 1', ocrCleanText: 'New Book 1',
        detectedTitle: 'New Book 1', detectedAuthor: 'Author 1', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 95,
        candidates: [cand1],
        selectedCandidate: cand1,
        userCorrections: { status: 'read' },
        isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
      },
      {
        id: 's2',
        boundingBox: { x: 25, y: 10, width: 10, height: 70 },
        croppedSpineDataUrl: 'data:image/jpeg;base64,stub',
        ocrRawText: 'Existing Book 2', ocrCleanText: 'Existing Book 2',
        detectedTitle: 'Existing Book 2', detectedAuthor: 'Author 2', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 95,
        candidates: [], selectedCandidate: null,
        userCorrections: {},
        isSelectedForBatch: true, reviewStatus: 'already_in_library', alreadyInLibraryEntryId: 'entry-2', provenance: '',
      },
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary.items[0].proposedOutcome).toBe('added_new_work');
    expect(summary.items[1].proposedOutcome).toBe('already_in_library');
    expect(summary.newWorksCount).toBe(1);
    expect(summary.existingWorksCount).toBe(1);
  });

  it('2. existing-library candidates preserve status and are not counted as new works', () => {
    const existingSpine: DetectedSpine = {
      id: 's-exist',
      boundingBox: { x: 10, y: 10, width: 10, height: 70 },
      croppedSpineDataUrl: '',
      ocrRawText: 'Existing Title', ocrCleanText: 'Existing Title',
      detectedTitle: 'Existing Title', detectedAuthor: 'Author', detectedPublisher: '', detectedIsbn: null,
      ocrConfidence: 95, candidates: [], selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: true, reviewStatus: 'already_in_library', alreadyInLibraryEntryId: 'entry-99', provenance: '',
    };

    const summary = buildBatchPayloadAndSummary([existingSpine], 'want_to_read');

    expect(summary.newWorksCount).toBe(0);
    expect(summary.existingWorksCount).toBe(1);
    expect(summary.statusGroupedCounts.read).toBe(0);
    expect(summary.statusGroupedCounts.want_to_read).toBe(0);
  });
});
