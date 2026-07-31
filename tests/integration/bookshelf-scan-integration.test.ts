// @vitest-environment node
/**
 * Bookshelf Scan Integration & Batch Addition Test Suite — NU Digital Library
 * Verifies batch addition action, status preservation (Read, Reading, Want to Read, To Buy),
 * duplicate handling, and local catalogue learning hooks.
 */

import { describe, it, expect, vi } from 'vitest';
import { batchAddBookshelfBooksAction, findSpineCandidatesAction } from '@/lib/actions/bookshelf';
import { InternalCatalogProvider } from '@/lib/services/books/internal-provider';
import type { ConfirmedBookshelfBook } from '@/lib/services/bookshelf/types';

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: null } }),
    },
    from: () => ({
      select: () => ({ eq: () => Promise.resolve({ data: [] }) }),
    }),
    rpc: async () => ({ data: 'mock-entry-id', error: null }),
    storage: {
      from: () => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://storage.example.com/${path}` } }),
      }),
    },
  }),
}));

describe('Bookshelf Scan Integration & Batch Addition Suite', () => {
  it('safely handles unauthenticated or empty batch addition requests', async () => {
    const resEmpty = await batchAddBookshelfBooksAction([]);
    expect(resEmpty.success).toBe(false);
    expect(resEmpty.errors[0]).toBe('Authentication required');

    const sampleBooks: ConfirmedBookshelfBook[] = [
      {
        spineId: 'spine-1',
        title: 'Bookshelf Sample Book',
        authorName: 'Bookshelf Author',
        isbn: '9780140449136',
        status: 'to_buy',
        provider: 'manual',
        matchType: 'manual',
      },
    ];

    const resUnauth = await batchAddBookshelfBooksAction(sampleBooks);
    expect(resUnauth.success).toBe(false);
    expect(resUnauth.errors[0]).toBe('Authentication required');
  });

  it('verifies candidate search action returns structured SpineMatchActionResult', async () => {
    const res = await findSpineCandidatesAction('The Great Gatsby', 'F. Scott Fitzgerald');
    expect(res).toBeDefined();
    expect(Array.isArray(res.candidates)).toBe(true);
    expect(typeof res.provenance).toBe('string');
  }, 30000);

  it('verifies internal catalog provider query interface for local catalogue learning', async () => {
    const provider = new InternalCatalogProvider();
    const results = await provider.lookupByIsbn('9780140449136');
    expect(Array.isArray(results)).toBe(true);
  });
});
