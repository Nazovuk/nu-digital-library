// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLibraryExportDocument, type LibraryExportSourceBook } from '@/lib/export/library-export';
import { importLibraryBackupAction, previewLibraryImportAction } from '@/lib/actions/library-import';

const mocks = vi.hoisted(() => ({
  user: { id: '12000000-0000-4000-8000-000000000001' } as { id: string } | null,
  authError: null as { message: string } | null,
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user }, error: mocks.authError }) },
    rpc: mocks.rpc,
  }),
}));

function book(title = 'Safe Import Book'): LibraryExportSourceBook {
  return {
    title, subtitle: null, authors: ['Qualified Author'],
    edition: { isbn13: '9780306406157', isbn10: '0306406152', publisher: 'Publisher', publicationYear: 2020, language: 'en', description: null, coverUrl: null },
    status: 'want_to_read', addedAt: '2026-08-01T00:00:00.000Z', startedAt: null, readAt: null,
    rating: null, categories: [], genres: [], isShared: false, notes: [], quotes: [],
  };
}

function raw(books = [book()]) {
  return JSON.stringify(createLibraryExportDocument(books, '2026-08-22T18:00:00.000Z'));
}

describe('V1.2G owner import server actions', () => {
  beforeEach(() => {
    mocks.user = { id: '12000000-0000-4000-8000-000000000001' };
    mocks.authError = null;
    mocks.rpc.mockReset();
    mocks.revalidatePath.mockReset();
  });

  it('requires server-confirmed authentication before preview or import', async () => {
    mocks.user = null;
    expect(await previewLibraryImportAction(raw())).toEqual({ success: false, error: 'authentication' });
    expect(await importLibraryBackupAction(raw())).toEqual({ success: false, error: 'authentication' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('calls one read-only preview RPC with normalized portable fields and no owner identity', async () => {
    mocks.rpc.mockResolvedValue({ data: [{
      sourceIndex: 0, title: 'Safe Import Book', author: 'Qualified Author', isbn13: '9780306406157',
      status: 'new', reason: 'new_book', importedSharedState: false,
    }], error: null });
    const result = await previewLibraryImportAction(raw());
    expect(result.success && result.summary).toEqual({ total: 1, newBooks: 1, alreadyPresent: 0, willMerge: 0, reviewRequired: 0, invalid: 0 });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls[0][0]).toBe('preview_library_backup');
    const payload = JSON.stringify(mocks.rpc.mock.calls[0][1]);
    expect(payload).not.toMatch(/userId|owner|entryId|workId|shareToken|credential|accessToken/);
  });

  it('combines new, existing, merge, review and invalid items into truthful preview counts', async () => {
    const documents = [book('New'), book('Existing'), book('Merge'), book('Review'), book('Invalid')];
    const parsed = JSON.parse(raw(documents)) as { library: { books: Array<Record<string, unknown>> } };
    parsed.library.books[4].rating = 8;
    mocks.rpc.mockResolvedValue({ data: [
      { sourceIndex: 0, title: 'New', status: 'new' },
      { sourceIndex: 1, title: 'Existing', status: 'already_present' },
      { sourceIndex: 2, title: 'Merge', status: 'merge' },
      { sourceIndex: 3, title: 'Review', status: 'review_required', reason: 'ambiguous_work' },
    ], error: null });
    const result = await previewLibraryImportAction(JSON.stringify(parsed));
    expect(result.success && result.summary).toEqual({ total: 5, newBooks: 1, alreadyPresent: 1, willMerge: 1, reviewRequired: 1, invalid: 1 });
    expect(result.success && result.items.map((item) => item.status)).toEqual(['new', 'already_present', 'merge', 'review_required', 'invalid']);
  });

  it('does not call a database function for a valid empty backup', async () => {
    const result = await previewLibraryImportAction(raw([]));
    expect(result.success && result.summary.total).toBe(0);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('sanitizes preview database failures', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'private SQL and table details' } });
    expect(await previewLibraryImportAction(raw())).toEqual({ success: false, error: 'preview_unavailable' });
  });

  it('returns explicit import counts and revalidates owner surfaces after one atomic RPC', async () => {
    mocks.rpc.mockResolvedValue({ data: { items: [
      { sourceIndex: 0, title: 'Imported', status: 'imported' },
      { sourceIndex: 1, title: 'Merged', status: 'merged' },
      { sourceIndex: 2, title: 'Existing', status: 'already_present' },
      { sourceIndex: 3, title: 'Review', status: 'review_required' },
    ] }, error: null });
    const result = await importLibraryBackupAction(raw([book('Imported'), book('Merged'), book('Existing'), book('Review')]));
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls[0][0]).toBe('import_library_backup');
    expect(result.success && result.counts).toEqual({
      total: 4, imported: 1, merged: 1, alreadyPresent: 1, reviewRequired: 1, skipped: 1, failed: 0,
    });
    expect(result.success && result.status).toBe('partial');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/library');
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/profile');
  });

  it('never reports persistence failure as success or leaks provider details', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'private constraint and UUID detail' } });
    const result = await importLibraryBackupAction(raw());
    expect(result).toEqual({ success: false, error: 'import_failed' });
    expect(JSON.stringify(result)).not.toContain('private constraint');
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
