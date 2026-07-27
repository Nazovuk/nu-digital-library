import { describe, it, expect } from 'vitest';
import { normalizeGoogleBook } from '@/lib/services/books/normalization';

describe('Server-Side Candidate Revalidation & Tampering Defense', () => {
  it('enforces canonical metadata normalization from provider volume items', () => {
    const rawGoogleItem = {
      id: 'vol-12345',
      volumeInfo: {
        title: 'Authentic Clean Code',
        subtitle: 'A Handbook of Agile Software Craftsmanship',
        authors: ['Robert C. Martin'],
        publisher: 'Prentice Hall',
        publishedDate: '2008-08-01',
        industryIdentifiers: [
          { type: 'ISBN_13', identifier: '9780132350884' },
          { type: 'ISBN_10', identifier: '0132350882' },
        ],
        imageLinks: {
          thumbnail: 'http://books.google.com/books/content?id=vol-12345&printsec=frontcover',
        },
      },
    };

    const candidate = normalizeGoogleBook(rawGoogleItem);
    expect(candidate).not.toBeNull();
    expect(candidate?.title).toBe('Authentic Clean Code');
    expect(candidate?.authors).toEqual(['Robert C. Martin']);
    expect(candidate?.isbn13).toBe('9780132350884');
    // HTTPS protocol enforcement on cover URL
    expect(candidate?.coverUrl).toBe('https://books.google.com/books/content?id=vol-12345&printsec=frontcover');
    expect(candidate?.provider).toBe('google_books');
    expect(candidate?.providerId).toBe('vol-12345');
  });
});
