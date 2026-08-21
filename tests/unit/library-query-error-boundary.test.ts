import { beforeEach, describe, expect, it, vi } from 'vitest';

const createServerClient = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerClient,
}));

describe('getUserLibraryEntries database error boundary', () => {
  beforeEach(() => {
    vi.resetModules();
    createServerClient.mockReset();
  });

  it('does not convert a missing started_at column into an empty library', async () => {
    const databaseError = {
      code: '42703',
      message: 'column user_library_entries.started_at does not exist',
      details: null,
      hint: null,
    };

    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockResolvedValue({ data: null, error: databaseError });

    createServerClient.mockResolvedValue({
      from: vi.fn().mockReturnValue(query),
    });

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { getUserLibraryEntries } = await import('@/lib/queries/library');

    await expect(getUserLibraryEntries('owner-id')).rejects.toThrow('Library query failed (42703)');
    expect(consoleError).toHaveBeenCalledWith('Library query error:', databaseError);

    consoleError.mockRestore();
  });
});
