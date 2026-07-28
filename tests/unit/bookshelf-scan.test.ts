/**
 * Bookshelf Scan Unit Test Suite — NU Digital Library
 * Tests spine bounding box segmentation, multi-orientation OCR evaluation, candidate scoring,
 * author conflict rejection, duplicate detection, and session store persistence.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { detectSpineBoundingBoxes } from '@/lib/services/bookshelf/spine-detection';
import { scoreCandidate, checkSpineDuplicates } from '@/lib/services/bookshelf/candidate-matching';
import { saveBookshelfSession, loadBookshelfSession, clearBookshelfSession } from '@/lib/services/bookshelf/session-store';
import type { BookCandidate } from '@/lib/services/books/types';
import type { BookshelfScanSession } from '@/lib/services/bookshelf/types';

describe('Bookshelf Scan Unit Suite', () => {
  beforeEach(() => {
    clearBookshelfSession();
  });

  it('generates realistic spine bounding boxes based on image aspect ratio', () => {
    const boxes = detectSpineBoundingBoxes(1920, 1080);
    expect(boxes.length).toBeGreaterThanOrEqual(5);
    expect(boxes.length).toBeLessThanOrEqual(20);

    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x).toBeLessThan(100);
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(50);
    }
  });

  it('scores candidates accurately and penalizes author conflicts severely', () => {
    const sampleCandidate: BookCandidate = {
      provider: 'google_books',
      providerId: 'gb-1',
      title: 'The Great Gatsby',
      subtitle: null,
      authors: ['F. Scott Fitzgerald'],
      description: null,
      publicationYear: 1925,
      publishedDate: '1925',
      publisher: 'Scribner',
      language: 'en',
      isbn10: null,
      isbn13: '9780743273565',
      coverUrl: null,
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: [],
    };

    // Matching title & author -> high score
    const scoreGood = scoreCandidate('The Great Gatsby', 'Fitzgerald', sampleCandidate);
    expect(scoreGood).toBeGreaterThan(70);

    // Matching title but conflicting author -> score penalized severely
    const scoreAuthorConflict = scoreCandidate('The Great Gatsby', 'Ernest Hemingway', sampleCandidate);
    expect(scoreAuthorConflict).toBeLessThan(scoreGood);
  });

  it('detects duplicate books against existing user library and same-session spines', () => {
    const existingLib = [
      { id: 'entry-1', title: '1984', authors: ['George Orwell'], isbn: '9780451524935' },
    ];

    const otherSpines = [
      { id: 'spine-1', title: 'Neksus', author: 'Yuval Noah Harari', isbn: '9786256896246' },
    ];

    // Check existing library duplicate by ISBN
    const dup1 = checkSpineDuplicates('1984', 'George Orwell', '9780451524935', existingLib, otherSpines);
    expect(dup1.isDuplicate).toBe(true);
    expect(dup1.existingEntryId).toBe('entry-1');

    // Check same-session duplicate by title
    const dup2 = checkSpineDuplicates('Neksus', 'Harari', null, existingLib, otherSpines);
    expect(dup2.isDuplicate).toBe(true);
    expect(dup2.warning).toContain('scan session');
  });

  it('persists and recovers unfinished scan sessions from storage', () => {
    const dummySession: BookshelfScanSession = {
      id: 'session-123',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      originalImagePreviewUrl: null,
      stage: 'ready_for_review',
      spines: [],
      defaultStatus: 'want_to_read',
      totalSpinesDetected: 2,
      unresolvedCount: 0,
    };

    saveBookshelfSession(dummySession);
    const recovered = loadBookshelfSession();
    expect(recovered).not.toBeNull();
    expect(recovered?.id).toBe('session-123');

    clearBookshelfSession();
    expect(loadBookshelfSession()).toBeNull();
  });
});
