// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from '@/lib/services/books/open-library';
import { lookupByIsbnGoogleBooks } from '@/lib/services/books/google-books';
import { lookupBookByIsbn, searchBookCandidates } from '@/lib/services/books/provider';

describe('Live External Provider Integration Smoke Tests', () => {
  it('performs live exact ISBN lookup through Open Library', async () => {
    const candidates = await lookupByIsbnOpenLibrary('9780132350884');
    expect(Array.isArray(candidates)).toBe(true);
    if (candidates.length > 0) {
      const first = candidates[0];
      expect(first.provider).toBe('open_library');
      expect(first.title).toBeTruthy();
    }
  }, 60000);

  it('performs live title/author search through Open Library', async () => {
    const candidates = await searchOpenLibrary('Clean Code Robert Martin');
    expect(Array.isArray(candidates)).toBe(true);
    if (candidates.length > 0) {
      expect(candidates[0].title.toLowerCase()).toContain('clean code');
    }
  }, 60000);

  it('handles Google Books gracefully when key is absent or present', async () => {
    const candidates = await lookupByIsbnGoogleBooks('9780132350884');
    expect(Array.isArray(candidates)).toBe(true);
  }, 60000);

  it('orchestrates provider lookups and deduplicates candidates', async () => {
    const candidates = await lookupBookByIsbn('9780132350884');
    expect(Array.isArray(candidates)).toBe(true);
  }, 60000);

  it('returns empty candidate list cleanly for no-result queries', async () => {
    const candidates = await searchBookCandidates('xyznonexistentbook12345678999');
    expect(Array.isArray(candidates)).toBe(true);
    expect(candidates.length).toBe(0);
  }, 60000);
});
