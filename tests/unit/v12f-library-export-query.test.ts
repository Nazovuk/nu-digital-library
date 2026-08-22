// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import { loadOwnerLibraryExport } from '@/lib/queries/library-export';

type Result = { data: unknown[] | null; error: { code?: string } | null };

function fakeClient(responses: Record<string, Result>) {
  const filters: Array<{ table: string; kind: 'eq' | 'in'; column: string; value: unknown }> = [];
  const from = vi.fn((table: string) => {
    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => {
        filters.push({ table, kind: 'eq', column, value });
        return builder;
      },
      in: (column: string, value: unknown) => {
        filters.push({ table, kind: 'in', column, value });
        return builder;
      },
      order: () => builder,
      then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(responses[table] || { data: [], error: null }).then(resolve, reject),
    };
    return builder;
  });
  return { client: { from } as never, from, filters };
}

const responses: Record<string, Result> = {
  user_library_entries: {
    data: [{
      id: 'entry-internal-id', work_id: 'work-internal-id', status: 'read',
      added_at: '2026-08-22T10:00:00.000Z', started_at: '2026-08-01', read_at: '2026-08-20',
      rating: 4, is_shared: true,
      preferred_edition: {
        id: 'edition-internal-id', title: 'Taşınabilir Kitap', subtitle: null, description: null,
        cover_url: null, publisher: 'Yayınevi', publication_year: 2026, language: 'tr', primary_isbn: '9781234567897',
      },
      work: { canonical_title: 'Taşınabilir Kitap' },
    }],
    error: null,
  },
  work_authors: { data: [{ work_id: 'work-internal-id', author_order: 1, author: { name: 'Yazar' } }], error: null },
  user_library_entry_categories: { data: [{ entry_id: 'entry-internal-id', category: { name: 'Favoriler' } }], error: null },
  work_genres: { data: [{ work_id: 'work-internal-id', genre: { name: 'Felsefe' } }], error: null },
  library_notes: { data: [{ entry_id: 'entry-internal-id', body: 'Özel not', created_at: '2026-08-21T10:00:00Z', updated_at: '2026-08-21T11:00:00Z' }], error: null },
  library_quotes: { data: [{ entry_id: 'entry-internal-id', quote_text: 'Özel alıntı', location: 's. 8', created_at: '2026-08-21T12:00:00Z', updated_at: '2026-08-21T12:00:00Z' }], error: null },
  edition_identifiers: { data: [{ edition_id: 'edition-internal-id', identifier_type: 'isbn_10', identifier_value: '123456789X' }], error: null },
};

describe('V1.2F owner export batch query', () => {
  it('loads the complete private export in one entry query plus six batch queries', async () => {
    const fake = fakeClient(responses);
    const document = await loadOwnerLibraryExport('owner-user-id', '2026-08-22T12:00:00.000Z', fake.client);

    expect(fake.from).toHaveBeenCalledTimes(7);
    expect(fake.from.mock.calls.map(([table]) => table)).toEqual([
      'user_library_entries', 'work_authors', 'user_library_entry_categories', 'work_genres',
      'library_notes', 'library_quotes', 'edition_identifiers',
    ]);
    expect(fake.filters).toEqual(expect.arrayContaining([
      { table: 'user_library_entries', kind: 'eq', column: 'user_id', value: 'owner-user-id' },
      { table: 'library_notes', kind: 'eq', column: 'user_id', value: 'owner-user-id' },
      { table: 'library_quotes', kind: 'eq', column: 'user_id', value: 'owner-user-id' },
    ]));

    const book = document.library.books[0];
    expect(book).toEqual(expect.objectContaining({
      title: 'Taşınabilir Kitap', authors: ['Yazar'], status: 'read', startedAt: '2026-08-01',
      readAt: '2026-08-20', rating: 4, categories: ['Favoriler'], genres: ['Felsefe'], isShared: true,
    }));
    expect(book.edition).toEqual(expect.objectContaining({ isbn13: '9781234567897', isbn10: '123456789X' }));
    expect(book.notes[0].body).toBe('Özel not');
    expect(book.quotes[0]).toEqual(expect.objectContaining({ text: 'Özel alıntı', location: 's. 8' }));
    expect(JSON.stringify(document)).not.toMatch(/(?:entry-internal-id|work-internal-id|edition-internal-id)/);
  });

  it('returns a valid empty export without launching relation queries', async () => {
    const fake = fakeClient({ user_library_entries: { data: [], error: null } });
    const document = await loadOwnerLibraryExport('empty-owner', '2026-08-22T12:00:00.000Z', fake.client);
    expect(document.library).toEqual({ bookCount: 0, books: [] });
    expect(fake.from).toHaveBeenCalledTimes(1);
  });

  it('fails the whole export on any batch read failure', async () => {
    const fake = fakeClient({ ...responses, library_notes: { data: null, error: { code: '42501' } } });
    await expect(loadOwnerLibraryExport('owner-user-id', '2026-08-22T12:00:00.000Z', fake.client))
      .rejects.toThrow('library_export_query_failed');
  });
});
