/**
 * Optional ISBNdb Metadata Provider — NU Digital Library
 * Optional commercial ISBN provider for extended international and Turkish edition metadata.
 * Enabled only when ISBNDB_API_KEY environment variable is configured.
 */

import { normalizeIsbn } from './isbn';
import type { BookCandidate, BookMetadataProvider } from './types';
import { ProviderUnavailableError, type ProviderLookupOptions } from './provider-status';

export class IsbnDbProvider implements BookMetadataProvider {
  id = 'isbndb' as const;

  get enabled(): boolean {
    return !!process.env.ISBNDB_API_KEY;
  }

  async lookupByIsbn(
    isbn13: string,
    options: ProviderLookupOptions = {}
  ): Promise<BookCandidate[]> {
    if (!this.enabled) {
      return [];
    }

    const apiKey = process.env.ISBNDB_API_KEY;
    const norm = normalizeIsbn(isbn13);
    if (!norm.isValid || !norm.canonicalIsbn13) return [];

    try {
      const response = await fetch(`https://api2.isbndb.com/book/${norm.canonicalIsbn13}`, {
        headers: {
          Authorization: apiKey!,
          'User-Agent': 'NU-Digital-Library/1.0',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        if (response.status === 404) return [];
        console.warn(`[IsbnDb] HTTP ${response.status} looking up ISBN ${isbn13}`);
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError(
            'isbndb',
            response.status === 429 ? 'rate_limited' : 'http_error'
          );
        }
        return [];
      }

      const data = await response.json();
      const book = data.book;
      if (!book || !book.title) return [];

      const rawAuthors = Array.isArray(book.authors) ? book.authors : typeof book.authors === 'string' ? [book.authors] : [];
      const authors = rawAuthors.map((a: string) => String(a).trim()).filter(Boolean);

      return [
        {
          provider: 'isbndb',
          providerId: String(book.isbn13 || norm.canonicalIsbn13),
          title: String(book.title).trim(),
          subtitle: book.subtitle ? String(book.subtitle).trim() : null,
          authors: authors.length > 0 ? authors : ['Unknown Author'],
          description: book.synopsis ? String(book.synopsis).trim() : null,
          publicationYear: book.date_published ? parseInt(String(book.date_published).match(/\b(1\d\d\d|20\d\d)\b/)?.[1] || '0', 10) || null : null,
          publishedDate: book.date_published ? String(book.date_published) : null,
          publisher: book.publisher ? String(book.publisher).trim() : null,
          language: book.language ? String(book.language).toLowerCase() : null,
          isbn10: book.isbn || null,
          isbn13: book.isbn13 || norm.canonicalIsbn13,
          coverUrl: book.image || null,
          editionKey: null,
          sourceUrl: null,
          confidence: 'high',
          matchType: 'exact_isbn',
          matchReasons: ['Exact ISBN match in ISBNdb commercial database'],
          subjects: Array.isArray(book.subjects)
            ? book.subjects.map(String).map((subject: string) => subject.trim()).filter(Boolean)
            : [],
        },
      ];
    } catch (err) {
      console.warn('[IsbnDb] Exception during lookup:', err);
      if (options.throwOnUnavailable) {
        if (err instanceof ProviderUnavailableError) throw err;
        throw new ProviderUnavailableError(
          'isbndb',
          err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network'
        );
      }
      return [];
    }
  }

  async searchByTitleAuthor(input: {
    title: string;
    author?: string | null;
    language?: string | null;
  }, options: ProviderLookupOptions = {}): Promise<BookCandidate[]> {
    if (!this.enabled || !input.title.trim()) return [];

    const apiKey = process.env.ISBNDB_API_KEY;

    try {
      const q = encodeURIComponent(`${input.title} ${input.author || ''}`.trim());
      const response = await fetch(`https://api2.isbndb.com/books/${q}?page=1&pageSize=5`, {
        headers: {
          Authorization: apiKey!,
          'User-Agent': 'NU-Digital-Library/1.0',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError(
            'isbndb',
            response.status === 429 ? 'rate_limited' : 'http_error'
          );
        }
        return [];
      }

      const data = await response.json();
      const books = Array.isArray(data.books) ? data.books : [];

      return books.map((book: Record<string, unknown>) => {
        const rawAuthors = Array.isArray(book.authors) ? book.authors : typeof book.authors === 'string' ? [book.authors] : [];
        const authors = rawAuthors.map((a: unknown) => String(a).trim()).filter(Boolean);

        return {
          provider: 'isbndb',
          providerId: String(book.isbn13 || crypto.randomUUID()),
          title: String(book.title).trim(),
          subtitle: book.subtitle ? String(book.subtitle).trim() : null,
          authors: authors.length > 0 ? authors : ['Unknown Author'],
          description: book.synopsis ? String(book.synopsis).trim() : null,
          publicationYear: book.date_published ? parseInt(String(book.date_published).match(/\b(1\d\d\d|20\d\d)\b/)?.[1] || '0', 10) || null : null,
          publishedDate: book.date_published ? String(book.date_published) : null,
          publisher: book.publisher ? String(book.publisher).trim() : null,
          language: book.language ? String(book.language).toLowerCase() : null,
          isbn10: book.isbn || null,
          isbn13: book.isbn13 || null,
          coverUrl: book.image || null,
          editionKey: null,
          sourceUrl: null,
          confidence: 'medium',
          matchType: 'probable_edition',
          matchReasons: ['Matched via ISBNdb search'],
          subjects: Array.isArray(book.subjects)
            ? book.subjects.map(String).map((subject: string) => subject.trim()).filter(Boolean)
            : [],
        };
      });
    } catch (err) {
      console.warn('[IsbnDb] Exception during search:', err);
      if (options.throwOnUnavailable) {
        if (err instanceof ProviderUnavailableError) throw err;
        throw new ProviderUnavailableError(
          'isbndb',
          err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'network'
        );
      }
      return [];
    }
  }
}
