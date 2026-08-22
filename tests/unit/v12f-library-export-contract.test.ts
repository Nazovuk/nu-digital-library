import { describe, expect, it } from 'vitest';
import {
  LIBRARY_EXPORT_CSV_HEADERS,
  LIBRARY_EXPORT_MARKER,
  createLibraryExportDocument,
  libraryExportFilename,
  safePortableCoverUrl,
  serializeLibraryExportCsv,
  type LibraryExportSourceBook,
} from '@/lib/export/library-export';

const exportedAt = '2026-08-22T12:34:56.000Z';

function source(overrides: Partial<LibraryExportSourceBook> = {}): LibraryExportSourceBook {
  return {
    title: 'İnsan, "Sonrası"',
    subtitle: 'Çağdaş düşünce — София',
    authors: ['Rosi Braidotti', 'Émile Zola'],
    edition: {
      isbn13: '9786056492556',
      isbn10: null,
      publisher: 'Kolektif Kitap',
      publicationYear: 2021,
      language: 'tr',
      description: 'Gerçek açıklama.',
      coverUrl: 'https://covers.openlibrary.org/b/id/123-L.jpg',
    },
    status: 'reading',
    addedAt: '2026-08-22T10:00:00.000Z',
    startedAt: null,
    readAt: null,
    rating: 5,
    categories: ['Felsefe', 'Çok Sevilenler'],
    genres: ['Philosophy', 'Science Fiction'],
    isShared: true,
    notes: [
      { body: 'İkinci not', createdAt: '2026-08-22T12:00:00.000Z', updatedAt: '2026-08-22T12:05:00.000Z' },
      { body: 'İlk not, satır\nsonu', createdAt: '2026-08-21T12:00:00.000Z', updatedAt: '2026-08-21T12:00:00.000Z' },
    ],
    quotes: [
      { text: '“Taşınabilir hakikat.”', location: 's. 42', createdAt: '2026-08-21T13:00:00.000Z', updatedAt: '2026-08-21T13:00:00.000Z' },
      { text: 'Втори цитат', location: null, createdAt: '2026-08-22T13:00:00.000Z', updatedAt: '2026-08-22T13:00:00.000Z' },
    ],
    ...overrides,
  };
}

describe('V1.2F portable JSON export contract', () => {
  it('creates the explicit versioned shape with truthful complete personal data', () => {
    const document = createLibraryExportDocument([source()], exportedAt);
    expect(document.format).toBe(LIBRARY_EXPORT_MARKER);
    expect(document.version).toBe(1);
    expect(document.exportedAt).toBe(exportedAt);
    expect(document.library.bookCount).toBe(1);
    expect(document.library.books[0]).toEqual(expect.objectContaining({
      title: 'İnsan, "Sonrası"',
      authors: ['Rosi Braidotti', 'Émile Zola'],
      status: 'reading',
      addedAt: '2026-08-22T10:00:00.000Z',
      startedAt: null,
      readAt: null,
      rating: 5,
      categories: ['Çok Sevilenler', 'Felsefe'],
      genres: ['Philosophy', 'Science Fiction'],
      isShared: true,
    }));
    expect(document.library.books[0].edition).toEqual(expect.objectContaining({
      isbn13: '9786056492556', isbn10: null, publisher: 'Kolektif Kitap', publicationYear: 2021, language: 'tr',
    }));
    expect(document.library.books[0].notes.map((note) => note.body)).toEqual(['İlk not, satır\nsonu', 'İkinci not']);
    expect(document.library.books[0].quotes[0]).toEqual(expect.objectContaining({ text: '“Taşınabilir hakikat.”', location: 's. 42' }));
  });

  it('keeps an empty library valid and preserves explicit nulls', () => {
    expect(createLibraryExportDocument([], exportedAt)).toEqual({
      format: LIBRARY_EXPORT_MARKER,
      version: 1,
      exportedAt,
      library: { bookCount: 0, books: [] },
    });
    const unrated = createLibraryExportDocument([source({ rating: null })], exportedAt);
    expect(unrated.library.books[0].rating).toBeNull();
  });

  it('orders books and annotations deterministically without exposing IDs or security fields', () => {
    const unsafe = source({ title: 'Alpha' }) as LibraryExportSourceBook & Record<string, unknown>;
    unsafe.id = 'entry-uuid-secret';
    unsafe.userId = 'user-uuid-secret';
    unsafe.shareToken = 'share-token-secret';
    unsafe.metadataEvidence = { id: 'evidence-uuid-secret' };
    unsafe.refreshToken = 'refresh-token-secret';
    unsafe.session = { accessToken: 'session-access-secret' };
    unsafe.apiCredential = 'provider-api-secret';
    unsafe.rawOcrEvidence = 'raw-ocr-secret';
    (unsafe.notes[0] as unknown as Record<string, unknown>).id = 'note-uuid-secret';
    const document = createLibraryExportDocument([
      source({ title: 'Zulu', addedAt: '2026-08-21T00:00:00.000Z' }),
      unsafe,
    ], exportedAt);
    const serialized = JSON.stringify(document);
    expect(document.library.books.map((book) => book.title)).toEqual(['Alpha', 'Zulu']);
    for (const forbidden of [
      'entry-uuid-secret', 'user-uuid-secret', 'share-token-secret', 'evidence-uuid-secret',
      'note-uuid-secret', 'refresh-token-secret', 'session-access-secret', 'provider-api-secret', 'raw-ocr-secret',
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(serialized).not.toMatch(/"(?:id|userId|shareToken|metadataEvidence|refreshToken|session|apiCredential|rawOcrEvidence)"/);
  });

  it('exports only durable safe HTTPS cover URLs', () => {
    expect(safePortableCoverUrl('https://covers.openlibrary.org/b/id/123-L.jpg')).toContain('covers.openlibrary.org');
    expect(safePortableCoverUrl('https://example.supabase.co/storage/v1/object/public/book-covers/a.jpg')).toContain('/object/public/');
    expect(safePortableCoverUrl('https://example.supabase.co/storage/v1/object/sign/private/a.jpg?token=secret')).toBeNull();
    expect(safePortableCoverUrl('https://example.test/a.jpg#access_token=secret')).toBeNull();
    expect(safePortableCoverUrl('https://example.test/a.jpg?api_key=secret')).toBeNull();
    expect(safePortableCoverUrl('https://user:password@example.com/a.jpg')).toBeNull();
    expect(safePortableCoverUrl('http://127.0.0.1/a.jpg')).toBeNull();
    expect(safePortableCoverUrl('data:image/png;base64,secret')).toBeNull();
  });
});

describe('V1.2F spreadsheet CSV contract', () => {
  it('uses the exact summary headers, UTF-8 BOM, proper quoting and semicolon arrays', () => {
    const csv = serializeLibraryExportCsv(createLibraryExportDocument([source()], exportedAt));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(LIBRARY_EXPORT_CSV_HEADERS.map((header) => `"${header}"`).join(','));
    expect(csv).toContain('"İnsan, ""Sonrası"""');
    expect(csv).toContain('"Rosi Braidotti; Émile Zola"');
    expect(csv).toContain('"Çok Sevilenler; Felsefe"');
    expect(csv).toContain('"Philosophy; Science Fiction"');
    expect(csv).toContain('"2","2"');
  });

  it('is header-only for an empty library and excludes private annotation bodies and internals', () => {
    const emptyCsv = serializeLibraryExportCsv(createLibraryExportDocument([], exportedAt));
    expect(emptyCsv.split('\r\n').filter(Boolean)).toHaveLength(1);
    const csv = serializeLibraryExportCsv(createLibraryExportDocument([source()], exportedAt));
    expect(csv).not.toContain('İlk not, satır');
    expect(csv).not.toContain('Taşınabilir hakikat');
    expect(csv).not.toMatch(/(?:entry_id|work_id|user_id|share_token|metadata_enrichment)/i);
  });

  it('uses human-readable filenames without owner identity', () => {
    expect(libraryExportFilename('json', exportedAt)).toBe('nu-digital-library-2026-08-22.json');
    expect(libraryExportFilename('csv', exportedAt)).toBe('nu-digital-library-2026-08-22.csv');
  });
});
