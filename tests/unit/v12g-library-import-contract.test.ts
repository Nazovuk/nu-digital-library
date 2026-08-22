// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { createLibraryExportDocument, type LibraryExportSourceBook } from '@/lib/export/library-export';
import {
  LIBRARY_IMPORT_MAX_BYTES,
  parseLibraryImport,
} from '@/lib/import/library-import';

const exportedAt = '2026-08-22T18:00:00.000Z';

function source(overrides: Partial<LibraryExportSourceBook> = {}): LibraryExportSourceBook {
  return {
    title: 'İnsan Sonrası',
    subtitle: null,
    authors: ['Rosi Braidotti'],
    edition: {
      isbn13: '9786055029272', isbn10: null, publisher: 'Kolektif Kitap', publicationYear: 2014,
      language: 'tr', description: null, coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
    },
    status: 'read',
    addedAt: '2026-08-01T10:00:00.000Z',
    startedAt: '2026-08-02',
    readAt: '2026-08-20',
    rating: 5,
    categories: ['Felsefe'],
    genres: ['Philosophy'],
    isShared: true,
    notes: [{ body: 'Özel not', createdAt: '2026-08-03T10:00:00.000Z', updatedAt: '2026-08-03T10:00:00.000Z' }],
    quotes: [{ text: 'Özel alıntı', location: 's. 42', createdAt: '2026-08-04T10:00:00.000Z', updatedAt: '2026-08-04T10:00:00.000Z' }],
    ...overrides,
  };
}

function raw(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    ...createLibraryExportDocument([source()], exportedAt),
    ...overrides,
  });
}

describe('V1.2G safe import contract', () => {
  it('accepts a valid V1.2F JSON version 1 round trip', () => {
    const parsed = parseLibraryImport(raw());
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.value.totalBooks).toBe(1);
    expect(parsed.value.books[0]).toEqual(expect.objectContaining({
      title: 'İnsan Sonrası', authors: ['Rosi Braidotti'], status: 'read', rating: 5,
      startedAt: '2026-08-02', readAt: '2026-08-20', importedSharedState: true,
    }));
    expect(parsed.value.books[0].edition.isbn13).toBe('9786055029272');
  });

  it('rejects a wrong marker and unsupported version distinctly', () => {
    expect(parseLibraryImport(raw({ format: 'another-export' }))).toEqual({ success: false, error: 'unsupported_file' });
    expect(parseLibraryImport(raw({ version: 2 }))).toEqual({ success: false, error: 'unsupported_version' });
  });

  it('rejects malformed JSON, oversized input and non-object roots', () => {
    expect(parseLibraryImport('{broken')).toEqual({ success: false, error: 'invalid_json' });
    expect(parseLibraryImport(' '.repeat(LIBRARY_IMPORT_MAX_BYTES + 1))).toEqual({ success: false, error: 'file_too_large' });
    expect(parseLibraryImport('[]')).toEqual({ success: false, error: 'invalid_structure' });
  });

  it('accepts an empty portable library', () => {
    const document = createLibraryExportDocument([], exportedAt);
    const parsed = parseLibraryImport(JSON.stringify(document));
    expect(parsed).toEqual({ success: true, value: { exportedAt, totalBooks: 0, books: [], invalidItems: [] } });
  });

  it('normalizes valid ISBN-10 to canonical ISBN-13 and rejects bad checksums', () => {
    const isbn10Document = createLibraryExportDocument([source({
      edition: { ...source().edition, isbn13: null, isbn10: '0-306-40615-2' },
    })], exportedAt);
    const valid = parseLibraryImport(JSON.stringify(isbn10Document));
    expect(valid.success && valid.value.books[0].edition.isbn13).toBe('9780306406157');

    const invalidObject = JSON.parse(raw()) as { library: { books: Array<{ edition: { isbn13: string } }> } };
    invalidObject.library.books[0].edition.isbn13 = '9780306406158';
    const invalid = parseLibraryImport(JSON.stringify(invalidObject));
    expect(invalid.success && invalid.value.invalidItems).toHaveLength(1);
  });

  it('classifies malformed entries without blocking other safe books', () => {
    const document = createLibraryExportDocument([source(), source({ title: 'Second Book', addedAt: '2026-07-01T00:00:00.000Z' })], exportedAt) as unknown as {
      library: { bookCount: number; books: Array<Record<string, unknown>> };
    };
    document.library.books[1].rating = 9;
    const parsed = parseLibraryImport(JSON.stringify(document));
    expect(parsed.success && parsed.value.books).toHaveLength(1);
    expect(parsed.success && parsed.value.invalidItems[0]).toEqual(expect.objectContaining({ sourceIndex: 1, title: 'Second Book' }));
  });

  it('rejects internal IDs, owner identifiers, credentials and tokens as unexpected fields', () => {
    for (const field of ['id', 'entryId', 'workId', 'userId', 'shareToken', 'accessToken', 'apiKey']) {
      const document = JSON.parse(raw()) as { library: { books: Array<Record<string, unknown>> } };
      document.library.books[0][field] = 'forbidden-value';
      const parsed = parseLibraryImport(JSON.stringify(document));
      expect(parsed.success && parsed.value.invalidItems).toHaveLength(1);
    }
  });

  it('rejects prototype-pollution-like keys anywhere in the payload', () => {
    const unsafe = raw().replace('"title":"İnsan Sonrası"', '"__proto__":{"polluted":true},"title":"İnsan Sonrası"');
    expect(parseLibraryImport(unsafe)).toEqual({ success: false, error: 'invalid_structure' });
  });

  it('rejects malformed lifecycle dates, read-without-date, invalid rating and excessive annotation text', () => {
    const mutations: Array<(book: Record<string, unknown>) => void> = [
      (book) => { book.startedAt = '22/08/2026'; },
      (book) => { book.readAt = null; },
      (book) => { book.rating = 0; },
      (book) => { (book.notes as Array<Record<string, unknown>>)[0].body = 'x'.repeat(10_001); },
      (book) => { (book.quotes as Array<Record<string, unknown>>)[0].text = 'x'.repeat(5_001); },
    ];
    for (const mutate of mutations) {
      const document = JSON.parse(raw()) as { library: { books: Array<Record<string, unknown>> } };
      mutate(document.library.books[0]);
      const parsed = parseLibraryImport(JSON.stringify(document));
      expect(parsed.success && parsed.value.invalidItems).toHaveLength(1);
    }
  });

  it('deduplicates Categories, Notes and Quotes deterministically within one file', () => {
    const duplicate = source();
    duplicate.categories = [' Felsefe ', 'felsefe', 'Favoriler'];
    duplicate.notes = [duplicate.notes[0], { ...duplicate.notes[0], body: '  Özel   not  ' }];
    duplicate.quotes = [duplicate.quotes[0], { ...duplicate.quotes[0], text: ' Özel   alıntı ', location: ' s. 42 ' }];
    const parsed = parseLibraryImport(JSON.stringify(createLibraryExportDocument([duplicate], exportedAt)));
    expect(parsed.success && parsed.value.books[0].categories).toEqual(['Felsefe', 'Favoriler']);
    expect(parsed.success && parsed.value.books[0].notes).toHaveLength(1);
    expect(parsed.success && parsed.value.books[0].quotes).toHaveLength(1);
  });

  it('keeps Genres and shared state informational while sanitizing unsafe covers', () => {
    const parsed = parseLibraryImport(JSON.stringify(createLibraryExportDocument([source({
      edition: { ...source().edition, coverUrl: 'https://example.test/a.jpg?token=secret' },
      genres: ['Uploaded Arbitrary Genre'], isShared: true,
    })], exportedAt)));
    expect(parsed.success && parsed.value.books[0].genres).toEqual(['Uploaded Arbitrary Genre']);
    expect(parsed.success && parsed.value.books[0].importedSharedState).toBe(true);
    expect(parsed.success && parsed.value.books[0].edition.coverUrl).toBeNull();
  });
});
