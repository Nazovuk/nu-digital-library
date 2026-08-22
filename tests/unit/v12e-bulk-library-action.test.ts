// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bulkOrganizeLibraryEntriesAction,
  bulkRemoveLibraryEntriesAction,
} from '@/lib/actions/library';

const mocks = vi.hoisted(() => ({
  user: { id: '12000000-0000-4000-8000-000000000001' } as { id: string } | null,
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
    rpc: mocks.rpc,
  }),
}));

const entryIds = [
  '42000000-0000-4000-8000-000000000001',
  '42000000-0000-4000-8000-000000000002',
];

describe('V1.2E bulk Library server action', () => {
  beforeEach(() => {
    mocks.user = { id: '12000000-0000-4000-8000-000000000001' };
    mocks.rpc.mockReset();
    mocks.revalidatePath.mockReset();
  });

  it('rejects empty, duplicate, malformed and oversized selections before persistence', async () => {
    const hundredOne = Array.from({ length: 101 }, (_, index) => `42000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
    for (const ids of [[], [entryIds[0], entryIds[0]], ['not-a-uuid'], hundredOne]) {
      const result = await bulkOrganizeLibraryEntriesAction({ entryIds: ids, action: 'delete' });
      expect(result).toEqual({ success: false, status: 'error', affectedCount: 0, error: 'invalid_selection' });
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('requires authenticated identity', async () => {
    mocks.user = null;
    const result = await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'delete' });
    expect(result.error).toBe('authentication');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('requires a Category for Category actions and a status for status actions', async () => {
    expect((await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'add_category' })).error).toBe('invalid_selection');
    expect((await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'change_status' })).error).toBe('invalid_selection');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('calls one RPC for Category add and returns the truthful affected count', async () => {
    mocks.rpc.mockResolvedValue({ data: { action: 'add_category', affectedCount: 1 }, error: null });
    const result = await bulkOrganizeLibraryEntriesAction({
      entryIds,
      action: 'add_category',
      categoryId: '62000000-0000-4000-8000-000000000001',
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('bulk_organize_library_entries', {
      p_entry_ids: entryIds,
      p_action: 'add_category',
      p_category_id: '62000000-0000-4000-8000-000000000001',
      p_status: undefined,
    });
    expect(result).toEqual({ success: true, status: 'success', action: 'add_category', affectedCount: 1 });
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/library');
  });

  it('returns a truthful no-change state for idempotent operations', async () => {
    mocks.rpc.mockResolvedValue({ data: { action: 'remove_category', affectedCount: 0 }, error: null });
    const result = await bulkOrganizeLibraryEntriesAction({
      entryIds,
      action: 'remove_category',
      categoryId: '62000000-0000-4000-8000-000000000001',
    });
    expect(result.status).toBe('no_change');
    expect(result.affectedCount).toBe(0);
  });

  it.each(['want_to_read', 'reading', 'read', 'to_buy'] as const)('passes only the requested status for %s', async (status) => {
    mocks.rpc.mockResolvedValue({ data: { action: 'change_status', affectedCount: 2 }, error: null });
    const result = await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'change_status', status });
    expect(mocks.rpc).toHaveBeenCalledWith('bulk_organize_library_entries', {
      p_entry_ids: entryIds,
      p_action: 'change_status',
      p_category_id: undefined,
      p_status: status,
    });
    expect(result.affectedCount).toBe(2);
  });

  it('maps authorization and persistence details to safe error states', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'arbitrary internal details' } });
    const unauthorized = await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'delete' });
    expect(unauthorized.error).toBe('invalid_selection');

    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'table and SQL details' } });
    const database = await bulkOrganizeLibraryEntriesAction({ entryIds, action: 'delete' });
    expect(database.error).toBe('database');
    expect(JSON.stringify(database)).not.toContain('table and SQL details');
  });

  it('routes legacy bulk delete callers through the same exact-count RPC boundary', async () => {
    mocks.rpc.mockResolvedValue({ data: { action: 'delete', affectedCount: 2 }, error: null });
    const result = await bulkRemoveLibraryEntriesAction(entryIds);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ success: true, removedCount: 2, error: undefined });
  });
});
