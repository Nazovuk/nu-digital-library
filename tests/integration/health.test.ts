import { describe, it, expect, vi } from 'vitest';

// Mock Supabase server client
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    from: () => ({
      select: vi.fn().mockResolvedValue({ error: null }),
    }),
  }),
}));

describe('Health Check Route Integration', () => {
  it('returns status 200 and healthy state when database is connected', async () => {
    const { GET } = await import('../../src/app/api/health/route');
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.status).toBe('healthy');
    expect(data.database).toBe('connected');
    expect(data.timestamp).toBeDefined();
  });
});
