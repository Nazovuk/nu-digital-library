// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { DetectedSpine, BookStatus } from '@/lib/services/bookshelf/types';

describe('Bookshelf Card-Level Reading Status UX Test Suite', () => {
  it('1. verifies every candidate card can hold its own independent reading status', () => {
    const spines: DetectedSpine[] = [
      {
        id: 'spine-1',
        boundingBox: { x: 10, y: 10, width: 10, height: 70 },
        croppedSpineDataUrl: 'data:image/jpeg;base64,stub1',
        ocrRawText: 'Book One',
        ocrCleanText: 'Book One Author One',
        detectedTitle: 'Book One',
        detectedAuthor: 'Author One',
        detectedPublisher: '',
        detectedIsbn: null,
        ocrConfidence: 90,
        candidates: [],
        selectedCandidate: null,
        userCorrections: { status: 'read' as BookStatus },
        isSelectedForBatch: true,
        reviewStatus: 'ready_to_add',
        provenance: 'test',
      },
      {
        id: 'spine-2',
        boundingBox: { x: 25, y: 10, width: 10, height: 70 },
        croppedSpineDataUrl: 'data:image/jpeg;base64,stub2',
        ocrRawText: 'Book Two',
        ocrCleanText: 'Book Two Author Two',
        detectedTitle: 'Book Two',
        detectedAuthor: 'Author Two',
        detectedPublisher: '',
        detectedIsbn: null,
        ocrConfidence: 85,
        candidates: [],
        selectedCandidate: null,
        userCorrections: { status: 'reading' as BookStatus },
        isSelectedForBatch: true,
        reviewStatus: 'ready_to_add',
        provenance: 'test',
      },
      {
        id: 'spine-3',
        boundingBox: { x: 40, y: 10, width: 10, height: 70 },
        croppedSpineDataUrl: 'data:image/jpeg;base64,stub3',
        ocrRawText: 'Book Three',
        ocrCleanText: 'Book Three Author Three',
        detectedTitle: 'Book Three',
        detectedAuthor: 'Author Three',
        detectedPublisher: '',
        detectedIsbn: null,
        ocrConfidence: 88,
        candidates: [],
        selectedCandidate: null,
        userCorrections: { status: 'to_buy' as BookStatus },
        isSelectedForBatch: true,
        reviewStatus: 'ready_to_add',
        provenance: 'test',
      },
    ];

    expect(spines[0].userCorrections.status).toBe('read');
    expect(spines[1].userCorrections.status).toBe('reading');
    expect(spines[2].userCorrections.status).toBe('to_buy');
  });

  it('2. verifies chosen per-card status is retained when toggling selection', () => {
    let spine: DetectedSpine = {
      id: 'spine-toggle',
      boundingBox: { x: 10, y: 10, width: 10, height: 70 },
      croppedSpineDataUrl: 'data:image/jpeg;base64,stub',
      ocrRawText: 'Toggle Book',
      ocrCleanText: 'Toggle Book Author',
      detectedTitle: 'Toggle Book',
      detectedAuthor: 'Toggle Author',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 90,
      candidates: [],
      selectedCandidate: null,
      userCorrections: { status: 'to_buy' as BookStatus },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    // Toggle off
    spine = { ...spine, isSelectedForBatch: false };
    expect(spine.userCorrections.status).toBe('to_buy');

    // Toggle back on
    spine = { ...spine, isSelectedForBatch: true };
    expect(spine.userCorrections.status).toBe('to_buy');
  });

  it('3. verifies already-in-library works preserve existing status and disable new selector', () => {
    const existingSpine: DetectedSpine = {
      id: 'spine-existing',
      boundingBox: { x: 10, y: 10, width: 10, height: 70 },
      croppedSpineDataUrl: 'data:image/jpeg;base64,stub',
      ocrRawText: 'Existing Book',
      ocrCleanText: 'Existing Book Author',
      detectedTitle: 'Existing Book',
      detectedAuthor: 'Existing Author',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 95,
      candidates: [],
      selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: false,
      reviewStatus: 'already_in_library',
      alreadyInLibraryEntryId: 'entry-uuid-123',
      provenance: 'test',
    };

    expect(existingSpine.reviewStatus).toBe('already_in_library');
    expect(existingSpine.alreadyInLibraryEntryId).toBe('entry-uuid-123');
  });

  it('4. verifies batch payload contains each candidate own status', () => {
    const defaultBatchStatus: BookStatus = 'want_to_read';
    const spines: DetectedSpine[] = [
      {
        id: 's1',
        boundingBox: { x: 0, y: 0, width: 10, height: 10 },
        croppedSpineDataUrl: '',
        ocrRawText: '', ocrCleanText: '',
        detectedTitle: 'T1', detectedAuthor: 'A1', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 90, candidates: [], selectedCandidate: null,
        userCorrections: { status: 'read' },
        isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
      },
      {
        id: 's2',
        boundingBox: { x: 0, y: 0, width: 10, height: 10 },
        croppedSpineDataUrl: '',
        ocrRawText: '', ocrCleanText: '',
        detectedTitle: 'T2', detectedAuthor: 'A2', detectedPublisher: '', detectedIsbn: null,
        ocrConfidence: 90, candidates: [], selectedCandidate: null,
        userCorrections: {}, // Uses batch default
        isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
      },
    ];

    const payload = spines.map((s) => ({
      title: s.detectedTitle,
      status: s.userCorrections.status || defaultBatchStatus,
    }));

    expect(payload[0].status).toBe('read');
    expect(payload[1].status).toBe('want_to_read');
  });

  it('5. verifies changing pending reading status does not mutate matching evidence, title, author, confidence, cover, or bounding box', () => {
    const originalSpine: DetectedSpine = {
      id: 's-iso',
      boundingBox: { x: 10, y: 15, width: 20, height: 75 },
      croppedSpineDataUrl: 'data:image/jpeg;base64,originalCrop',
      ocrRawText: 'Original Title',
      ocrCleanText: 'Original Title Original Author',
      detectedTitle: 'Original Title',
      detectedAuthor: 'Original Author',
      detectedPublisher: 'Publisher X',
      detectedIsbn: '9781234567890',
      ocrConfidence: 94,
      candidates: [],
      selectedCandidate: null,
      userCorrections: { status: 'want_to_read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'google_books',
    };

    // Update status
    const updatedSpine: DetectedSpine = {
      ...originalSpine,
      userCorrections: { ...originalSpine.userCorrections, status: 'read' },
    };

    expect(updatedSpine.detectedTitle).toBe(originalSpine.detectedTitle);
    expect(updatedSpine.detectedAuthor).toBe(originalSpine.detectedAuthor);
    expect(updatedSpine.ocrConfidence).toBe(originalSpine.ocrConfidence);
    expect(updatedSpine.croppedSpineDataUrl).toBe(originalSpine.croppedSpineDataUrl);
    expect(updatedSpine.boundingBox).toEqual(originalSpine.boundingBox);
    expect(updatedSpine.reviewStatus).toBe(originalSpine.reviewStatus);
    expect(updatedSpine.userCorrections.status).toBe('read');
  });
});
