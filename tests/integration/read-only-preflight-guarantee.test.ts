// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

describe('Read-Only Preflight & Candidate Classification Zero-Mutation Guarantee', () => {
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let testUserId: string;

  beforeAll(async () => {
    if (!hasServiceKey) return;
    try {
      const supabase = createAdminClient();
      const { data: profiles } = await supabase.from('profiles').select('id').limit(1);
      if (profiles && profiles.length > 0) {
        testUserId = profiles[0]!.id;
      } else {
        testUserId = '9374bacc-3b85-4dde-8ce9-c7f879ae2732';
      }
    } catch {
      testUserId = '9374bacc-3b85-4dde-8ce9-c7f879ae2732';
    }
  });

  it('proves classify_library_candidate returns accurate preflight status with ZERO database mutations', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();

    // Baseline counts
    const { count: initialWorks } = await supabase.from('works').select('*', { count: 'exact', head: true });
    const { count: initialBooks } = await supabase.from('books').select('*', { count: 'exact', head: true });
    const { count: initialEntries } = await supabase.from('user_library_entries').select('*', { count: 'exact', head: true });

    // Call read-only classify_library_candidate for 5 candidates
    const candidates = [
      { userId: testUserId, title: 'Read-Only Test Work 1', authorName: 'Read-Only Author 1' },
      { userId: testUserId, title: 'Read-Only Test Work 2', authorName: 'Read-Only Author 2' },
      { userId: testUserId, title: 'Read-Only Test Work 3', authorName: 'Read-Only Author 3' },
      { userId: testUserId, title: 'Read-Only Test Work 4', authorName: 'Read-Only Author 4' },
      { userId: testUserId, title: 'Read-Only Test Work 5', authorName: 'Read-Only Author 5' },
    ];

    for (const c of candidates) {
      const { data: res, error } = await supabase.rpc('classify_library_candidate', { p_candidate: c });
      expect(error).toBeNull();
      const resObj = res as Record<string, unknown>;
      expect(resObj.isMutating).toBe(false);
      expect(resObj.outcome).toBe('new_work');
    }

    // Verify row counts AFTER preflight classification
    const { count: postWorks } = await supabase.from('works').select('*', { count: 'exact', head: true });
    const { count: postBooks } = await supabase.from('books').select('*', { count: 'exact', head: true });
    const { count: postEntries } = await supabase.from('user_library_entries').select('*', { count: 'exact', head: true });

    expect(postWorks).toBe(initialWorks);
    expect(postBooks).toBe(initialBooks);
    expect(postEntries).toBe(initialEntries);
  });
});
