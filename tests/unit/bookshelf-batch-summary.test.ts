// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import type { DetectedSpine, BookStatus, BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Bookshelf Batch Summary & State Unification Test Suite', () => {
  function createMockCandidate(id: string, title: string, coverUrl?: string): BookshelfCandidate {
    return {
      title,
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      authors: ['Test Author'],
      provider: 'google_books',
      providerId: `gb-${id}`,
      matchType: 'probable_edition',
      coverUrl: coverUrl || 'https://covers.openlibrary.org/b/id/12345-L.jpg',
      score: 95,
      publisher: 'Test Publisher',
      publicationYear: 2024,
      language: 'en',
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };
  }

  function createMockSpine(id: string, title: string, status?: BookStatus, coverUrl?: string): DetectedSpine {
    const cand = createMockCandidate(id, title, coverUrl);
    return {
      id,
      boundingBox: { x: 10, y: 10, width: 15, height: 70 },
      croppedSpineDataUrl: 'data:image/png;base64,stub',
      ocrRawText: title,
      ocrCleanText: title,
      detectedTitle: title,
      detectedAuthor: 'Test Author',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 95,
      candidates: [cand],
      selectedCandidate: cand,
      userCorrections: status ? { status } : {},
      isSelectedForBatch: true,
      reviewStatus: 'ready_to_add',
      provenance: 'test',
    };
  }

  it('1. verifies five selected cards set to Read produce a modal summary of five Read candidates', () => {
    const spines = [
      createMockSpine('s1', 'Book 1', 'read'),
      createMockSpine('s2', 'Book 2', 'read'),
      createMockSpine('s3', 'Book 3', 'read'),
      createMockSpine('s4', 'Book 4', 'read'),
      createMockSpine('s5', 'Book 5', 'read'),
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary.totalSelected).toBe(5);
    expect(summary.newWorksCount).toBe(5);
    expect(summary.statusGroupedCounts.read).toBe(5);
    expect(summary.statusGroupedCounts.want_to_read).toBe(0);
    expect(summary.confirmedBooks.every((b) => b.status === 'read')).toBe(true);
  });

  it('2. verifies mixed per-card statuses produce an accurate grouped modal summary', () => {
    const spines = [
      createMockSpine('s1', 'Book 1', 'read'),
      createMockSpine('s2', 'Book 2', 'read'),
      createMockSpine('s3', 'Book 3', 'reading'),
      createMockSpine('s4', 'Book 4', 'want_to_read'),
      createMockSpine('s5', 'Book 5', 'to_buy'),
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary.statusGroupedCounts.read).toBe(2);
    expect(summary.statusGroupedCounts.reading).toBe(1);
    expect(summary.statusGroupedCounts.want_to_read).toBe(1);
    expect(summary.statusGroupedCounts.to_buy).toBe(1);
  });

  it('3. verifies modal summary and submitted payload use the exact same pure source', () => {
    const spines = [
      createMockSpine('s1', 'Book 1', 'read'),
      createMockSpine('s2', 'Book 2', 'reading'),
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary.confirmedBooks[0].status).toBe(summary.items[0].status);
    expect(summary.confirmedBooks[1].status).toBe(summary.items[1].status);
  });

  it('4. verifies changing one card status changes only that card and modal summary', () => {
    const spines = [
      createMockSpine('s1', 'Book 1', 'read'),
      createMockSpine('s2', 'Book 2', 'reading'),
    ];

    const summary1 = buildBatchPayloadAndSummary(spines, 'want_to_read');
    expect(summary1.statusGroupedCounts.read).toBe(1);

    // Modify s1 to to_buy
    spines[0].userCorrections.status = 'to_buy';
    const summary2 = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary2.statusGroupedCounts.read).toBe(0);
    expect(summary2.statusGroupedCounts.to_buy).toBe(1);
    expect(summary2.statusGroupedCounts.reading).toBe(1);
  });

  it('5. verifies no selected candidate falls back to a stale global batch status', () => {
    const spines = [
      createMockSpine('s1', 'Book 1', 'read'),
    ];

    const summary = buildBatchPayloadAndSummary(spines, 'want_to_read');

    expect(summary.confirmedBooks[0].status).toBe('read');
    expect(summary.confirmedBooks[0].status).not.toBe('want_to_read');
  });
});
