// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  user: { id: 'owner-user-id' } as { id: string } | null,
  authError: null as { message: string } | null,
  load: vi.fn(),
  client: { auth: { getUser: vi.fn() } },
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => mocks.client),
}));

vi.mock('@/lib/queries/library-export', () => ({
  loadOwnerLibraryExport: mocks.load,
}));

import { GET } from '@/app/api/library/export/route';

const emptyDocument = {
  format: 'nu-digital-library-export',
  version: 1,
  exportedAt: '2026-08-22T12:34:56.000Z',
  library: { bookCount: 0, books: [] },
};

describe('V1.2F authenticated export route', () => {
  beforeEach(() => {
    mocks.user = { id: 'owner-user-id' };
    mocks.authError = null;
    mocks.client.auth.getUser.mockReset();
    mocks.client.auth.getUser.mockImplementation(async () => ({ data: { user: mocks.user }, error: mocks.authError }));
    mocks.load.mockReset();
    mocks.load.mockResolvedValue(emptyDocument);
  });

  it('rejects unauthenticated requests before any library query', async () => {
    mocks.user = null;
    const response = await GET(new Request('https://example.test/api/library/export?format=json'));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'authentication_required' });
    expect(mocks.load).not.toHaveBeenCalled();
  });

  it('uses only the server-confirmed owner even when an arbitrary user_id is supplied', async () => {
    const response = await GET(new Request('https://example.test/api/library/export?format=json&user_id=another-user'));
    expect(response.status).toBe(200);
    expect(mocks.load).toHaveBeenCalledTimes(1);
    expect(mocks.load).toHaveBeenCalledWith('owner-user-id', expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), mocks.client);
    expect(await response.json()).toEqual(expect.objectContaining({ format: 'nu-digital-library-export', version: 1 }));
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="nu-digital-library-\d{4}-\d{2}-\d{2}\.json"$/);
  });

  it('returns a private CSV attachment for the same authenticated owner', async () => {
    const response = await GET(new Request('https://example.test/api/library/export?format=csv'));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(response.headers.get('content-disposition')).toMatch(/\.csv"$/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toContain('"Title"');
  });

  it('rejects unsupported formats and sanitizes query failures', async () => {
    const invalid = await GET(new Request('https://example.test/api/library/export?format=pdf'));
    expect(invalid.status).toBe(400);
    expect(mocks.load).not.toHaveBeenCalled();

    mocks.load.mockRejectedValue(new Error('private SQL table and UUID details'));
    const failed = await GET(new Request('https://example.test/api/library/export?format=json'));
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'export_failed' });
  });
});
