// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('@/lib/supabase/server', () => ({ createServerClient: vi.fn(async () => state.client) }));

import { getPublicSharedBookDetail, getUserLibraryDiscovery } from '@/lib/queries/library';

type QueryResult = { data: unknown; error: null | { code: string; message: string; details?: string; hint?: string } };

function queryBuilder(result: QueryResult) {
  const builder = {
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    maybeSingle: vi.fn(),
    then: (resolve: (value: QueryResult) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject),
  };
  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.in.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  builder.maybeSingle.mockResolvedValue(result);
  return builder;
}

function fixtureClient(mainResult?: QueryResult) {
  const entryId = '11111111-1111-4111-8111-111111111111';
  const workId = '22222222-2222-4222-8222-222222222222';
  const preferred = {
    id: '33333333-3333-4333-8333-333333333333', title: 'İnsan Sonrası', subtitle: 'Posthuman Futures',
    description: null, cover_url: null, publication_year: 2014, language: 'tr', publisher: 'Kolektif Kitap', primary_isbn: '9786055029272',
  };
  const results: Record<string, QueryResult> = {
    user_library_entries: mainResult || { data: [{ id: entryId, work_id: workId, status: 'want_to_read', started_at: null, read_at: null, added_at: '2026-08-22T10:00:00Z', updated_at: '2026-08-22T10:00:00Z', share_token: 'token', is_shared: false, rating: 5, preferred_edition: preferred, work: { id: workId, canonical_title: 'İnsan Sonrası', normalized_canonical_title: 'insan sonrasi' } }], error: null },
    work_authors: { data: [{ work_id: workId, author_order: 1, author: { id: 'author', name: 'Rosi Braidotti' } }], error: null },
    user_library_entry_categories: { data: [{ entry_id: entryId, category: { id: 'category', name: 'Philosophy', normalized_name: 'philosophy' } }], error: null },
    work_genres: { data: [{ work_id: workId, genre: { id: 'genre', name: 'Dystopian', normalized_name: 'dystopian' } }], error: null },
    library_notes: { data: [{ entry_id: entryId }], error: null },
    library_quotes: { data: [{ entry_id: entryId }], error: null },
  };
  const builders = new Map<string, ReturnType<typeof queryBuilder>>();
  const client = {
    from: vi.fn((table: string) => {
      const builder = queryBuilder(results[table]);
      builders.set(table, builder);
      return builder;
    }),
  };
  return { client, builders, entryId };
}

describe('V1.2C real Library query boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it('hydrates owner-private discovery metadata in bulk and applies every dimension once on the server', async () => {
    const fixture = fixtureClient();
    state.client = fixture.client;
    const result = await getUserLibraryDiscovery('owner', {
      status: 'want_to_read',
      search: 'insan',
      categoryId: 'category',
      genreId: 'genre',
      rating: '5',
      hasNotes: true,
      hasQuotes: true,
      includePrivateCategories: true,
    });

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({ id: fixture.entryId, rating: 5, has_notes: true, has_quotes: true });
    expect(fixture.client.from).toHaveBeenCalledTimes(6);
    expect(fixture.builders.get('user_library_entries')?.eq).toHaveBeenCalledWith('status', 'want_to_read');
    expect(fixture.builders.get('library_notes')?.select).toHaveBeenCalledWith('entry_id');
    expect(fixture.builders.get('library_quotes')?.select).toHaveBeenCalledWith('entry_id');
  });

  it('represents a genuine zero result as an empty discovery result', async () => {
    const fixture = fixtureClient({ data: [], error: null });
    state.client = fixture.client;
    await expect(getUserLibraryDiscovery('owner', { search: 'missing' })).resolves.toEqual({ entries: [], suggestion: null });
  });

  it('throws on the main data-query failure instead of masquerading as no results', async () => {
    const fixture = fixtureClient({ data: null, error: { code: 'PGRST200', message: 'relationship failure' } });
    state.client = fixture.client;
    await expect(getUserLibraryDiscovery('owner')).rejects.toThrow('Library query failed (PGRST200)');
  });

  it('throws on dependent author failures instead of rendering misleading cards', async () => {
    const fixture = fixtureClient();
    const originalFrom = fixture.client.from;
    fixture.client.from = vi.fn((table: string) => table === 'work_authors'
      ? queryBuilder({ data: null, error: { code: 'PGRST201', message: 'author query failed' } })
      : originalFrom(table));
    state.client = fixture.client;
    await expect(getUserLibraryDiscovery('owner')).rejects.toThrow('Library author query failed (PGRST201)');
  });

  it('hydrates public Book authors from the fixed-shape RPC without an anonymous work_authors query', async () => {
    const workId = '22222222-2222-4222-8222-222222222222';
    const row = {
      id: '11111111-1111-4111-8111-111111111111', user_id: 'owner-id', work_id: workId,
      status: 'read', started_at: null, read_at: null, added_at: '2026-08-23T10:00:00Z', updated_at: '2026-08-23T10:00:00Z',
      share_token: '33333333-3333-4333-8333-333333333333', is_shared: true, book_id: '44444444-4444-4444-8444-444444444444',
      title: 'Thinking, Fast and Slow', subtitle: null, description: null, cover_url: null, publication_year: 2011,
      language: 'en', publisher: 'Farrar, Straus and Giroux', primary_isbn: '9780374533557',
      author_names: ['Daniel Kahneman', 'Amos Tversky'],
    };
    const publicWorkGenres = queryBuilder({ data: [], error: null });
    const profile = queryBuilder({ data: { id: 'owner-id', username: 'owner', public_slug: 'owner', full_name: 'Owner', avatar_url: null, is_public: false }, error: null });
    const client = {
      rpc: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }) }),
      from: vi.fn((table: string) => table === 'profiles' ? profile : publicWorkGenres),
    };
    state.client = client;

    const result = await getPublicSharedBookDetail(row.share_token);

    expect(result?.entry.authors).toEqual([
      { id: `public-author-${workId}-0`, name: 'Daniel Kahneman' },
      { id: `public-author-${workId}-1`, name: 'Amos Tversky' },
    ]);
    expect(client.rpc).toHaveBeenCalledWith('get_public_shared_entry', { p_token: row.share_token });
    expect(client.from).not.toHaveBeenCalledWith('work_authors');
    expect(result?.entry).not.toHaveProperty('rating');
    expect(result?.entry).not.toHaveProperty('notes');
    expect(result?.entry).not.toHaveProperty('quotes');
  });

  it('keeps a genuine public RPC failure visible instead of returning an empty Book', async () => {
    const client = {
      rpc: vi.fn().mockReturnValue({ maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST204' } }) }),
      from: vi.fn(),
    };
    state.client = client;
    await expect(getPublicSharedBookDetail('33333333-3333-4333-8333-333333333333')).rejects.toThrow('Public book query failed (PGRST204)');
    expect(client.from).not.toHaveBeenCalled();
  });
});
