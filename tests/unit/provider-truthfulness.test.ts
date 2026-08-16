// @vitest-environment node
/**
 * Provider Truthfulness & Candidate Provenance Test Suite — NU Digital Library
 * Verifies that lookupBookByIsbn returns empty / unresolved_external when live production providers
 * do not contain a record for an ISBN (e.g. 9786056492556), avoiding false provider claims.
 * Ensures candidates retain provider ID, match type, confidence inputs, and source metadata.
 */

import { describe, it, expect } from 'vitest';
import { lookupBookByIsbn } from '@/lib/services/books/provider';
import { normalizeGoogleBook, normalizeOpenLibraryBook } from '@/lib/services/books/normalization';

describe('Provider Truthfulness & Provenance Integrity', () => {
  it('classifies 9786056492556 as unresolved_external when live providers return no exact ISBN record', async () => {
    const candidates = await lookupBookByIsbn('9786056492556');
    // Live providers return no exact record for 9786056492556; must return [] (unresolved_external)
    expect(Array.isArray(candidates)).toBe(true);
    expect(candidates.length).toBe(0);
  }, 60000);

  it('retains exact source provider, providerId, confidence, and matchType in normalized candidates', () => {
    const sampleGb = normalizeGoogleBook(
      {
        id: 'gb-test-id-123',
        volumeInfo: {
          title: 'Test Book',
          authors: ['Test Author'],
          publisher: 'Test Press',
          publishedDate: '2022',
          industryIdentifiers: [{ type: 'ISBN_13', identifier: '9786256896246' }],
        },
      },
      '9786256896246'
    );

    expect(sampleGb).not.toBeNull();
    if (sampleGb) {
      expect(sampleGb.provider).toBe('google_books');
      expect(sampleGb.providerId).toBe('gb-test-id-123');
      expect(sampleGb.matchType).toBe('exact_isbn');
      expect(sampleGb.confidence).toBe('high');
      expect(sampleGb.matchReasons).toContain('Source: Google Books API');
      expect(sampleGb.matchReasons).toContain('Exact ISBN match');
    }

    const sampleOl = normalizeOpenLibraryBook({
      key: '/works/OL12345W',
      title: 'Open Library Title',
      author_name: ['OL Author'],
      isbn: ['9789876543210'],
    });

    expect(sampleOl).not.toBeNull();
    if (sampleOl) {
      expect(sampleOl.provider).toBe('open_library');
      expect(sampleOl.providerId).toBe('OL12345W');
      expect(sampleOl.matchReasons).toContain('Source: Open Library Catalog');
    }
  });
});
