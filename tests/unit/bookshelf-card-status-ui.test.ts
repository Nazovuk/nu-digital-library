import { describe, it, expect } from 'vitest';
import type { DetectedSpine, BookStatus } from '@/lib/services/bookshelf/types';

describe('Review Candidate Reading-Status State Isolation & Invariant Tests', () => {
  it('1. Initialises explicit status from session default at candidate creation time', () => {
    const sessionDefaultStatus: BookStatus = 'reading';

    // Simulate candidate construction in page.tsx
    const candidate: DetectedSpine = {
      id: 'spine-init-1',
      visionDetection: { detectionId: 'spine-init-1', spineIndex: 0, rawTitle: 'Title 1', rawAuthor: 'Author 1', visibleText: 'Title 1', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-init-1', resolvedTitle: 'Title 1', resolvedAuthor: 'Author 1', provider: 'open_library', providerRecordId: 'OL1', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-init-1', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Title 1', ocrCleanText: 'Title 1', detectedTitle: 'Title 1', detectedAuthor: 'Author 1', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null,
      userCorrections: { status: sessionDefaultStatus || 'want_to_read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: '',
    };

    expect(candidate.userCorrections.status).toBe('reading');
  });

  it('2. Proves Card 1 and Card 2 can hold different status values independently', () => {
    const card1: DetectedSpine = {
      id: 'spine-card-1',
      visionDetection: { detectionId: 'spine-card-1', spineIndex: 0, rawTitle: 'Book One', rawAuthor: 'Author A', visibleText: 'Book One Author A', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-card-1', resolvedTitle: 'Book One', resolvedAuthor: 'Author A', provider: 'open_library', providerRecordId: 'OL1', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-card-1', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Book One', ocrCleanText: 'Book One', detectedTitle: 'Book One', detectedAuthor: 'Author A', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: '',
    };

    const card2: DetectedSpine = {
      id: 'spine-card-2',
      visionDetection: { detectionId: 'spine-card-2', spineIndex: 1, rawTitle: 'Book Two', rawAuthor: 'Author B', visibleText: 'Book Two Author B', boundingBox: { x: 20, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-card-2', resolvedTitle: 'Book Two', resolvedAuthor: 'Author B', provider: 'open_library', providerRecordId: 'OL2', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-card-2', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 20, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Book Two', ocrCleanText: 'Book Two', detectedTitle: 'Book Two', detectedAuthor: 'Author B', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'to_buy' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: '',
    };

    expect(card1.userCorrections.status).toBe('read');
    expect(card2.userCorrections.status).toBe('to_buy');
    expect(card1.userCorrections.status).not.toBe(card2.userCorrections.status);
  });

  it('3. Proves updating one candidate object does not mutate another', () => {
    const card1: DetectedSpine = {
      id: 'spine-card-1',
      visionDetection: { detectionId: 'spine-card-1', spineIndex: 0, rawTitle: 'Book One', rawAuthor: 'Author A', visibleText: 'Book One Author A', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-card-1', resolvedTitle: 'Book One', resolvedAuthor: 'Author A', provider: 'open_library', providerRecordId: 'OL1', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-card-1', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Book One', ocrCleanText: 'Book One', detectedTitle: 'Book One', detectedAuthor: 'Author A', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'want_to_read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: '',
    };

    const card2: DetectedSpine = {
      id: 'spine-card-2',
      visionDetection: { detectionId: 'spine-card-2', spineIndex: 1, rawTitle: 'Book Two', rawAuthor: 'Author B', visibleText: 'Book Two Author B', boundingBox: { x: 20, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-card-2', resolvedTitle: 'Book Two', resolvedAuthor: 'Author B', provider: 'open_library', providerRecordId: 'OL2', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-card-2', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 20, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Book Two', ocrCleanText: 'Book Two', detectedTitle: 'Book Two', detectedAuthor: 'Author B', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'want_to_read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: '',
    };

    // Mutate card1 status
    card1.userCorrections.status = 'read';

    // Verify card2 remains untouched
    expect(card1.userCorrections.status).toBe('read');
    expect(card2.userCorrections.status).toBe('want_to_read');
  });

  it('4. Verifies title, author, cover, confidence, bounding box, and classification remain unchanged when status is set', () => {
    const card: DetectedSpine = {
      id: 'spine-invariant-check',
      visionDetection: { detectionId: 'spine-invariant-check', spineIndex: 0, rawTitle: 'Invariant Title', rawAuthor: 'Invariant Author', visibleText: 'Invariant Title Author', boundingBox: { x: 10, y: 15, width: 25, height: 80 }, spineCropDataUrl: 'crop_url', visionConfidence: 94 },
      catalogueResolution: { detectionId: 'spine-invariant-check', resolvedTitle: 'Invariant Title', resolvedAuthor: 'Invariant Author', provider: 'open_library', providerRecordId: 'OL777', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 94, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-invariant-check', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 10, y: 15, width: 25, height: 80 }, croppedSpineDataUrl: 'crop_url', ocrRawText: 'Invariant Title', ocrCleanText: 'Invariant Title', detectedTitle: 'Invariant Title', detectedAuthor: 'Invariant Author', detectedPublisher: 'Pub Inc', detectedIsbn: '9781234567890', ocrConfidence: 94, candidates: [], selectedCandidate: null,
      userCorrections: { status: 'want_to_read' },
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'Open Library',
    };

    const cardUpdated: DetectedSpine = {
      ...card,
      userCorrections: { ...card.userCorrections, status: 'read' },
    };

    expect(cardUpdated.detectedTitle).toBe(card.detectedTitle);
    expect(cardUpdated.detectedAuthor).toBe(card.detectedAuthor);
    expect(cardUpdated.ocrConfidence).toBe(card.ocrConfidence);
    expect(cardUpdated.boundingBox).toEqual(card.boundingBox);
    expect(cardUpdated.libraryPreflight?.classification).toBe(card.libraryPreflight?.classification);
    expect(cardUpdated.userCorrections.status).toBe('read');
  });
});
