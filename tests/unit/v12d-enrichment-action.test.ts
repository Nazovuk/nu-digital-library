// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  collect: vi.fn(),
  mirror: vi.fn(),
  rpc: vi.fn(),
  remove: vi.fn(),
  revalidatePath: vi.fn(),
  entryResult: { data: null as unknown, error: null as unknown },
  authorResult: { data: null as unknown, error: null as unknown },
}));

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));

vi.mock('@/lib/services/books/metadata-enrichment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/books/metadata-enrichment')>();
  return { ...actual, collectMetadataEnrichmentEvidence: mocks.collect };
});

vi.mock('@/lib/services/books/provider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/books/provider')>();
  return { ...actual, mirrorProviderCoverToStorage: mocks.mirror };
});

function createQuery(result: () => unknown) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.order = vi.fn(() => Promise.resolve(result()));
  query.maybeSingle = vi.fn(() => Promise.resolve(result()));
  return query;
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: '10000000-0000-4000-8000-000000000001' } } })) },
    from: vi.fn((table: string) => table === 'user_library_entries'
      ? createQuery(() => mocks.entryResult)
      : createQuery(() => mocks.authorResult)),
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    rpc: mocks.rpc,
    storage: { from: vi.fn(() => ({ remove: mocks.remove })) },
  })),
}));

import { enrichBookMetadataAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';

const candidate: BookCandidate = {
  title: 'İnsan Sonrası',
  subtitle: 'Eleştirel Bir Giriş',
  authors: ['Rosi Braidotti'],
  description: 'Posthuman düşüncenin kapsamını açıklayan gerçek bir sağlayıcı açıklaması.',
  publicationYear: 2014,
  publishedDate: '2014',
  publisher: 'Kolektif Kitap',
  language: 'tr',
  isbn10: null,
  isbn13: '9786055029272',
  coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
  provider: 'google_books',
  providerId: 'google-insan',
  editionKey: null,
  sourceUrl: 'https://books.google.test/google-insan',
  confidence: 'high',
  matchType: 'exact_isbn',
  matchReasons: ['Exact ISBN match'],
  subjects: ['Fiction / Science Fiction / General'],
};

function setOwnedEntry(overrides: Record<string, unknown> = {}) {
  mocks.entryResult.data = {
    id: '40000000-0000-4000-8000-000000000001',
    user_id: '10000000-0000-4000-8000-000000000001',
    work_id: '20000000-0000-4000-8000-000000000001',
    book_id: '30000000-0000-4000-8000-000000000001',
    preferred_edition_id: '30000000-0000-4000-8000-000000000001',
    preferred_edition: {
      id: '30000000-0000-4000-8000-000000000001',
      work_id: '20000000-0000-4000-8000-000000000001',
      title: 'İnsan Sonrası',
      subtitle: null,
      description: null,
      publisher: null,
      publication_year: null,
      language: null,
      primary_isbn: '9786055029272',
      cover_url: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
      cover_source: 'open_library',
      cover_storage_path: null,
      ...overrides,
    },
  };
  mocks.entryResult.error = null;
  mocks.authorResult.data = [{ author_order: 1, author: { name: 'Rosi Braidotti' } }];
  mocks.authorResult.error = null;
}

describe('V1.2D enrichment server action boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setOwnedEntry();
    mocks.collect.mockResolvedValue([
      { provider: 'google_books', status: 'available', candidates: [candidate] },
      { provider: 'open_library', status: 'available', candidates: [] },
      { provider: 'isbndb', status: 'skipped', candidates: [] },
    ]);
    mocks.rpc.mockResolvedValue({
      data: { changedFields: ['subtitle', 'description', 'publisher', 'publication_year', 'language'], genresAdded: 1 },
      error: null,
    });
    mocks.remove.mockResolvedValue({ error: null });
  });

  it('persists evidence-backed fields through the atomic owner-scoped RPC', async () => {
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toMatchObject({ success: true, status: 'updated', genresAdded: 1 });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    const [, payload] = mocks.rpc.mock.calls[0];
    expect(payload).toMatchObject({
      p_user_id: '10000000-0000-4000-8000-000000000001',
      p_entry_id: '40000000-0000-4000-8000-000000000001',
      p_expected_book_id: '30000000-0000-4000-8000-000000000001',
      p_expected_work_id: '20000000-0000-4000-8000-000000000001',
      p_publisher: 'Kolektif Kitap',
      p_publication_year: 2014,
      p_language: 'tr',
    });
    expect(Object.keys(payload)).not.toEqual(expect.arrayContaining([
      'status', 'rating', 'notes', 'quotes', 'categories', 'primary_isbn', 'preferred_edition_id', 'title', 'authors',
    ]));
  });

  it('does not perform a meaningless write when no reliable improvements exist', async () => {
    setOwnedEntry({
      subtitle: 'Existing subtitle',
      description: 'An existing genuine description with enough detail.',
      publisher: 'Kolektif Kitap',
      publication_year: 2014,
      language: 'tr',
    });
    mocks.collect.mockResolvedValue([
      { provider: 'google_books', status: 'available', candidates: [{ ...candidate, subjects: [] }] },
      { provider: 'open_library', status: 'available', candidates: [] },
    ]);
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toMatchObject({ success: false, status: 'no_improvements' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('reports all-provider failure as unavailable instead of false success', async () => {
    mocks.collect.mockResolvedValue([
      { provider: 'google_books', status: 'unavailable', candidates: [] },
      { provider: 'open_library', status: 'unavailable', candidates: [] },
      { provider: 'isbndb', status: 'skipped', candidates: [] },
    ]);
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toEqual({
      success: false,
      status: 'unavailable',
      changedFields: [],
      genresAdded: 0,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('fails closed when the owner entry cannot be verified', async () => {
    mocks.entryResult.data = null;
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toMatchObject({ success: false, status: 'error' });
    expect(mocks.collect).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('does not expose persistence diagnostics to the user', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'raw rpc relation failure' } });
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toMatchObject({ success: false, status: 'error', error: 'Metadata could not be saved.' });
    expect(result.error).not.toContain('rpc');
  });

  it('removes a mirrored cover when a concurrent canonical update makes it a no-op', async () => {
    setOwnedEntry({ cover_url: 'http://broken.example.test/cover.jpg' });
    mocks.mirror.mockResolvedValue({
      success: true,
      publicUrl: 'https://project.supabase.co/storage/v1/object/public/book-covers/user/new.jpg',
      storagePath: 'user/new.jpg',
    });
    mocks.rpc.mockResolvedValue({ data: { changedFields: [], genresAdded: 0 }, error: null });
    const result = await enrichBookMetadataAction('40000000-0000-4000-8000-000000000001');
    expect(result).toMatchObject({ success: false, status: 'no_improvements' });
    expect(mocks.remove).toHaveBeenCalledWith(['user/new.jpg']);
  });
});
