import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  sanitizeDescription,
  normalizeGoogleBook,
  normalizeOpenLibraryBook,
  rankAndDeduplicateCandidates,
} from '@/lib/services/books/normalization';
import { lookupByIsbnGoogleBooks } from '@/lib/services/books/google-books';
import type { BookCandidate } from '@/lib/services/books/types';

describe('Metadata Normalization & Provider Services', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  it('sanitizes HTML tags and unescapes entities from descriptions', () => {
    const raw = '<p>A <strong>classic</strong> novel &amp; masterpiece by &quot;Author&quot;.</p>';
    const sanitized = sanitizeDescription(raw);
    expect(sanitized).toBe('A classic novel & masterpiece by "Author".');
  });

  it('normalizes Google Books volume items accurately', () => {
    const item = {
      id: 'gbook123',
      volumeInfo: {
        title: 'Clean Code',
        subtitle: 'A Handbook of Agile Software Craftsmanship',
        authors: ['Robert C. Martin'],
        publisher: 'Prentice Hall',
        publishedDate: '2008-08-01',
        description: '<p>Even bad code can function...</p>',
        industryIdentifiers: [
          { type: 'ISBN_10', identifier: '0132350882' },
          { type: 'ISBN_13', identifier: '9780132350884' },
        ],
        imageLinks: {
          thumbnail: 'http://books.google.com/books/content?id=gbook123&printsec=frontcover&img=1',
        },
      },
    };

    const norm = normalizeGoogleBook(item, '9780132350884');
    expect(norm).not.toBeNull();
    expect(norm?.title).toBe('Clean Code');
    expect(norm?.authors).toEqual(['Robert C. Martin']);
    expect(norm?.isbn13).toBe('9780132350884');
    expect(norm?.publicationYear).toBe(2008);
    expect(norm?.coverUrl).toBe('https://books.google.com/books/content?id=gbook123&printsec=frontcover&img=1');
    expect(norm?.confidence).toBe('high');
    expect(norm?.provider).toBe('google_books');
  });

  it('normalizes Open Library search doc items accurately', () => {
    const doc = {
      key: '/works/OL123W',
      title: 'Design Patterns',
      author_name: ['Erich Gamma', 'Richard Helm'],
      first_publish_year: 1994,
      publisher: ['Addison-Wesley'],
      isbn: ['9780201633610', '0201633612'],
      cover_i: 123456,
    };

    const norm = normalizeOpenLibraryBook(doc, '9780201633610');
    expect(norm).not.toBeNull();
    expect(norm?.title).toBe('Design Patterns');
    expect(norm?.authors).toEqual(['Erich Gamma', 'Richard Helm']);
    expect(norm?.publicationYear).toBe(1994);
    expect(norm?.coverUrl).toBe('https://covers.openlibrary.org/b/id/123456-L.jpg');
    expect(norm?.confidence).toBe('high');
    expect(norm?.provider).toBe('open_library');
  });

  it('skips Google Books cleanly without error when GOOGLE_BOOKS_API_KEY is unconfigured', async () => {
    delete process.env.GOOGLE_BOOKS_API_KEY;
    const results = await lookupByIsbnGoogleBooks('9780132350884');
    expect(results).toEqual([]);
  });

  it('ranks and deduplicates candidates by ISBN and confidence', () => {
    const candidate1: BookCandidate = {
      title: 'Refactoring',
      subtitle: null,
      authors: ['Martin Fowler'],
      description: null,
      publicationYear: 1999,
      publishedDate: '1999',
      publisher: null,
      language: 'en',
      isbn10: '0201485672',
      isbn13: '9780201485677',
      coverUrl: null,
      provider: 'open_library',
      providerId: 'ol1',
      editionKey: null,
      sourceUrl: null,
      confidence: 'medium',
      matchType: 'probable_edition',
      matchReasons: [],
    };

    const candidate2: BookCandidate = {
      title: 'Refactoring',
      subtitle: null,
      authors: ['Martin Fowler'],
      description: 'Improving code design...',
      publicationYear: 1999,
      publishedDate: '1999',
      publisher: 'Addison-Wesley',
      language: 'en',
      isbn10: '0201485672',
      isbn13: '9780201485677',
      coverUrl: 'https://books.google.com/cover.jpg',
      provider: 'google_books',
      providerId: 'gb1',
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: [],
    };

    const ranked = rankAndDeduplicateCandidates([candidate1, candidate2]);
    expect(ranked.length).toBe(1);
    expect(ranked[0].provider).toBe('google_books');
    expect(ranked[0].confidence).toBe('high');
  });
});
