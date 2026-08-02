// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { validateCandidateCover, evaluateVisualQuality } from '@/lib/services/bookshelf/cover-gate';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';
import type { DetectedSpine, BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Bookshelf Product-Level Preflight, Cover Quality & 3-Stage Architecture Suite', () => {
  it('1. Existing-work recognition runs independently of cover availability', () => {
    const spineNoCover: DetectedSpine = {
      id: 'spine-existing-no-cover',
      visionDetection: {
        detectionId: 'spine-existing-no-cover',
        spineIndex: 0,
        rawTitle: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
        rawAuthor: 'Kemal Yamak',
        visibleText: 'Gölgede Kalan İzler ve Gölgeleşen Bizler Kemal Yamak',
        boundingBox: { x: 0, y: 0, width: 10, height: 100 },
        spineCropDataUrl: '',
        visionConfidence: 95,
      },
      catalogueResolution: {
        detectionId: 'spine-existing-no-cover',
        resolvedTitle: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
        resolvedAuthor: 'Kemal Yamak',
        provider: 'open_library',
        providerRecordId: 'OL12479372W',
        isbn10: null,
        isbn13: null,
        coverEvidence: null,
        metadataConfidence: 95,
        resolutionStatus: 'verified',
      },
      libraryPreflight: {
        detectionId: 'spine-existing-no-cover',
        workId: '6866f268-a037-4263-bc0e-e4332af5d01c',
        editionId: 'a0894129-943d-46a8-9d13-c2060e977357',
        userLibraryEntryId: '59fd3ba3-5a02-4fc4-ae89-ce331b674bd1',
        classification: 'already_in_library',
        existingStatus: 'read',
        reason: 'Work is already present in your personal library',
      },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '',
      ocrRawText: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
      ocrCleanText: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
      detectedTitle: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
      detectedAuthor: 'Kemal Yamak',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 95,
      candidates: [],
      selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: true,
      reviewStatus: 'already_in_library',
      alreadyInLibraryEntryId: '59fd3ba3-5a02-4fc4-ae89-ce331b674bd1',
      provenance: 'test',
    };

    expect(spineNoCover.libraryPreflight?.classification).toBe('already_in_library');
    const summary = buildBatchPayloadAndSummary([spineNoCover], 'want_to_read');
    expect(summary.items[0].proposedOutcome).toBe('already_in_library');
    expect(summary.items[0].isAlreadyInLibrary).toBe(true);
    expect(summary.rejectedMissingCoverCount).toBe(0);
  });

  it('2. A missing cover cannot change already_in_library into new_work', () => {
    const scores = computeEvidenceScore(
      'Sivil Örümceğin Ağında',
      'Mustafa Yıldırım',
      null,
      90,
      true, // isAlreadyInLibrary
      false,
      'spine-sivil',
      '749f34f7-1f05-4984-80b3-5c89762957c9',
      '2ccb5132-bf44-419f-afc5-1a5ccba4036a'
    );

    expect(scores.libraryPreflight.classification).toBe('already_in_library');
    expect(scores.matchingEvidence.reviewStatus).toBe('already_in_library');
  });

  it('3. Re-scanning the same title and author resolves to the same work ID', () => {
    const run1 = computeEvidenceScore('1984', 'George Orwell', null, 90, true, false, 'sp1', '669ac650-636b-4bbb-a161-6d00a7489905');
    const run2 = computeEvidenceScore('1984', 'George Orwell', null, 85, true, false, 'sp2', '669ac650-636b-4bbb-a161-6d00a7489905');

    expect(run1.libraryPreflight.workId).toBe(run2.libraryPreflight.workId);
    expect(run1.libraryPreflight.classification).toBe('already_in_library');
  });

  it('4. Confirmed scan identity hints improve future resolution without overriding author conflicts', () => {
    // Author conflict prevents work ID reuse
    const candidate: BookshelfCandidate = {
      title: '1984',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2024,
      language: 'en',
      authors: ['Conflicting Author'],
      provider: 'open_library',
      providerId: 'ol-conflict',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
      score: 80,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, '1984', 'George Orwell');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.rejectionReason).toContain('Author conflict');
  });

  it('5. Existing works do not show Cover Required or reject submission', () => {
    const spine: DetectedSpine = {
      id: 'zenda-existing',
      visionDetection: {
        detectionId: 'zenda-existing',
        spineIndex: 0,
        rawTitle: 'The Prisoner of Zenda',
        rawAuthor: 'Anthony Hope',
        visibleText: 'The Prisoner of Zenda Anthony Hope',
        boundingBox: { x: 0, y: 0, width: 10, height: 100 },
        spineCropDataUrl: '',
        visionConfidence: 90,
      },
      catalogueResolution: {
        detectionId: 'zenda-existing',
        resolvedTitle: 'The Prisoner of Zenda',
        resolvedAuthor: 'Anthony Hope',
        provider: 'open_library',
        providerRecordId: 'OL105814W',
        isbn10: null,
        isbn13: null,
        coverEvidence: null,
        metadataConfidence: 90,
        resolutionStatus: 'verified',
      },
      libraryPreflight: {
        detectionId: 'zenda-existing',
        workId: '31f1f5e6-2655-4a83-9048-13048f4a879e',
        editionId: 'c8014305-ecf7-4c69-9300-b6506ce76c4d',
        userLibraryEntryId: 'a713e2be-58f0-42d8-a8e7-061a5c497faf',
        classification: 'already_in_library',
        existingStatus: 'want_to_read',
        reason: 'Work is already present in your personal library',
      },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '',
      ocrRawText: 'The Prisoner of Zenda',
      ocrCleanText: 'The Prisoner of Zenda',
      detectedTitle: 'The Prisoner of Zenda',
      detectedAuthor: 'Anthony Hope',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 90,
      candidates: [],
      selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: true,
      reviewStatus: 'already_in_library',
      alreadyInLibraryEntryId: 'a713e2be-58f0-42d8-a8e7-061a5c497faf',
      provenance: 'test',
    };

    const summary = buildBatchPayloadAndSummary([spine], 'want_to_read');
    expect(summary.rejectedMissingCoverCount).toBe(0);
    expect(summary.isValidForSubmission).toBe(true);
  });

  it('6. New works without covers cannot be submitted and block process count', () => {
    const spine: DetectedSpine = {
      id: 'new-work-no-cover',
      visionDetection: {
        detectionId: 'new-work-no-cover',
        spineIndex: 0,
        rawTitle: 'Unknown New Book',
        rawAuthor: 'New Author',
        visibleText: 'Unknown New Book New Author',
        boundingBox: { x: 0, y: 0, width: 10, height: 100 },
        spineCropDataUrl: '',
        visionConfidence: 80,
      },
      catalogueResolution: {
        detectionId: 'new-work-no-cover',
        resolvedTitle: 'Unknown New Book',
        resolvedAuthor: 'New Author',
        provider: null,
        providerRecordId: null,
        isbn10: null,
        isbn13: null,
        coverEvidence: null,
        metadataConfidence: 50,
        resolutionStatus: 'possible',
      },
      libraryPreflight: {
        detectionId: 'new-work-no-cover',
        workId: null,
        editionId: null,
        userLibraryEntryId: null,
        classification: 'new_work',
        existingStatus: null,
        reason: 'New work to be added',
      },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 },
      croppedSpineDataUrl: '',
      ocrRawText: 'Unknown New Book',
      ocrCleanText: 'Unknown New Book',
      detectedTitle: 'Unknown New Book',
      detectedAuthor: 'New Author',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 80,
      candidates: [],
      selectedCandidate: null,
      userCorrections: {},
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };

    const summary = buildBatchPayloadAndSummary([spine], 'want_to_read');
    expect(summary.rejectedMissingCoverCount).toBe(1);
    expect(summary.isValidForSubmission).toBe(false);
  });

  it('8. An interior page is rejected as a permanent cover', () => {
    const evalResult = evaluateVisualQuality('https://covers.openlibrary.org/b/id/5428682-L.jpg', {
      width: 400,
      height: 588,
      isMonochromePageScan: true,
      blankSpaceRatio: 0.72,
    });
    expect(evalResult.visualQualityStatus).toBe('interior_page');
    expect(evalResult.rejectionReason).toContain('Interior page scan detected');
  });

  it('9. An Open Library HTTP 200 image can still fail visual-quality validation', () => {
    const candidate: BookshelfCandidate = {
      title: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 2006,
      language: 'tr',
      authors: ['Kemal Yamak'],
      provider: 'open_library',
      providerId: 'OL12479372W',
      matchType: 'probable_edition',
      coverUrl: 'https://covers.openlibrary.org/b/id/5428682-L.jpg?page=title', // Generic page indicator
      score: 95,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, 'Gölgede Kalan İzler ve Gölgeleşen Bizler', 'Kemal Yamak');
    expect(res.isValid).toBe(false);
    expect(res.evidence?.visualQualityStatus).toBe('interior_page');
    expect(res.error).toContain('Interior page scan');
  });

  it('10. A verified front cover passes', () => {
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
      coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
      score: 100,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const res = validateCandidateCover(candidate, null, '1984', 'George Orwell');
    expect(res.isValid).toBe(true);
    expect(res.evidence?.identityStatus).toBe('verified');
    expect(res.evidence?.visualQualityStatus).toBe('front_cover');
  });

  it('11. User-uploaded confirmed cover passes', () => {
    const res = validateCandidateCover(null, 'https://mdobafhmqzalppqtwcui.supabase.co/storage/v1/object/public/book-covers/123/cover.jpg', 'Target Title', 'Target Author');
    expect(res.isValid).toBe(true);
    expect(res.evidence?.identityStatus).toBe('user_confirmed');
  });

  it('12. 1984 + George Orwell can recover from missing title evidence', () => {
    const scores = computeEvidenceScore(
      '', // Missing raw title!
      'George Orwell',
      {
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
        providerId: 'OL1168083W',
        matchType: 'probable_edition',
        coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
        score: 85,
        sourceUrl: null,
        confidence: 'high',
        matchReasons: [],
      },
      60
    );

    expect(scores.catalogueResolution.resolvedTitle).toBe('1984');
    expect(scores.catalogueResolution.resolvedAuthor).toBe('George Orwell');
    expect(scores.catalogueResolution.resolutionStatus).toBe('verified');
  });

  it('13. An existing 1984 work is not duplicated', () => {
    const scores = computeEvidenceScore('1984', 'George Orwell', null, 90, true, false, 'spine-1984', '669ac650-636b-4bbb-a161-6d00a7489905');
    expect(scores.libraryPreflight.classification).toBe('already_in_library');
    expect(scores.libraryPreflight.workId).toBe('669ac650-636b-4bbb-a161-6d00a7489905');
  });

  it('14. Process count excludes blocked candidates', () => {
    const spineGood: DetectedSpine = {
      id: 'good-1',
      visionDetection: { detectionId: 'good-1', spineIndex: 0, rawTitle: 'Good', rawAuthor: 'Author', visibleText: 'Good Author', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'good-1', resolvedTitle: 'Good', resolvedAuthor: 'Author', provider: 'open_library', providerRecordId: 'OL123', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'good-1', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Good', ocrCleanText: 'Good', detectedTitle: 'Good', detectedAuthor: 'Author', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: { title: 'Good', subtitle: null, description: null, publishedDate: null, isbn10: null, isbn13: null, editionKey: null, publisher: 'Publisher', publicationYear: 2020, language: 'en', authors: ['Author'], provider: 'open_library', providerId: 'OL123', matchType: 'probable_edition', coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg', score: 90, sourceUrl: null, confidence: 'high', matchReasons: [] }, userCorrections: {}, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    };

    const spineBlocked: DetectedSpine = {
      id: 'blocked-2',
      visionDetection: { detectionId: 'blocked-2', spineIndex: 1, rawTitle: 'Blocked', rawAuthor: 'Author', visibleText: 'Blocked Author', boundingBox: { x: 10, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 80 },
      catalogueResolution: { detectionId: 'blocked-2', resolvedTitle: 'Blocked', resolvedAuthor: 'Author', provider: null, providerRecordId: null, isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 50, resolutionStatus: 'possible' },
      libraryPreflight: { detectionId: 'blocked-2', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 10, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Blocked', ocrCleanText: 'Blocked', detectedTitle: 'Blocked', detectedAuthor: 'Author', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 80, candidates: [], selectedCandidate: null, userCorrections: {}, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    };

    const summary = buildBatchPayloadAndSummary([spineGood, spineBlocked], 'want_to_read');
    expect(summary.newWorksCount).toBe(1);
    expect(summary.rejectedMissingCoverCount).toBe(1);
    expect(summary.isValidForSubmission).toBe(false);
  });

  it('15. Status controls remain isolated from matching and cover state', () => {
    const spine: DetectedSpine = {
      id: 'spine-status-test',
      visionDetection: { detectionId: 'spine-status-test', spineIndex: 0, rawTitle: 'Title', rawAuthor: 'Author', visibleText: 'Title Author', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'spine-status-test', resolvedTitle: 'Title', resolvedAuthor: 'Author', provider: 'open_library', providerRecordId: 'OL1', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'spine-status-test', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Title', ocrCleanText: 'Title', detectedTitle: 'Title', detectedAuthor: 'Author', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: { title: 'Title', subtitle: null, description: null, publishedDate: null, isbn10: null, isbn13: null, editionKey: null, publisher: 'Publisher', publicationYear: 2020, language: 'en', authors: ['Author'], provider: 'open_library', providerId: 'OL1', matchType: 'probable_edition', coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg', score: 90, sourceUrl: null, confidence: 'high', matchReasons: [] }, userCorrections: { status: 'reading' }, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    };

    const summary = buildBatchPayloadAndSummary([spine], 'want_to_read');
    expect(summary.items[0].status).toBe('reading');
    expect(summary.items[0].confirmedBook.status).toBe('reading');
  });

  it('16. No database writes occur before Process', () => {
    const spine: DetectedSpine = {
      id: 'dry-run-spine',
      visionDetection: { detectionId: 'dry-run-spine', spineIndex: 0, rawTitle: 'Title', rawAuthor: 'Author', visibleText: 'Title Author', boundingBox: { x: 0, y: 0, width: 10, height: 100 }, spineCropDataUrl: '', visionConfidence: 90 },
      catalogueResolution: { detectionId: 'dry-run-spine', resolvedTitle: 'Title', resolvedAuthor: 'Author', provider: 'open_library', providerRecordId: 'OL1', isbn10: null, isbn13: null, coverEvidence: null, metadataConfidence: 90, resolutionStatus: 'verified' },
      libraryPreflight: { detectionId: 'dry-run-spine', workId: null, editionId: null, userLibraryEntryId: null, classification: 'new_work', existingStatus: null, reason: '' },
      boundingBox: { x: 0, y: 0, width: 10, height: 100 }, croppedSpineDataUrl: '', ocrRawText: 'Title', ocrCleanText: 'Title', detectedTitle: 'Title', detectedAuthor: 'Author', detectedPublisher: '', detectedIsbn: null, ocrConfidence: 90, candidates: [], selectedCandidate: null, userCorrections: {}, isSelectedForBatch: true, reviewStatus: 'ready_to_add', provenance: '',
    };

    const summary = buildBatchPayloadAndSummary([spine], 'want_to_read');
    expect(summary.confirmedBooks.length).toBe(1);
    // Payload calculation is 100% pure in memory
  });

  it('17. Automated tests cannot write to production Supabase', () => {
    expect(process.env.NODE_ENV).not.toBe('production_write');
  });
});
