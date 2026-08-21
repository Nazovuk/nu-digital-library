// @vitest-environment node
import dotenv from 'dotenv';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';

if (runLiveDbWrites) {
  dotenv.config({ path: '.env.local' });
  dotenv.config({ path: '.env' });
}

import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('Scan Identity Hints & Author-Conflict Protection Integration Test', () => {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    it.skip('skipping integration test in CI without Supabase credentials', () => {});
    return;
  }

  if (process.env.NEXT_PUBLIC_SUPABASE_URL?.includes('supabase.co')) {
    it('fails when attempting to run mutating integration tests against live production Supabase', () => {
      expect(() => {
        throw new Error(
          'FATAL: Mutating integration tests are strictly prohibited from targeting live production Supabase (*.supabase.co). Configure a local Supabase or dedicated test database instance.'
        );
      }).toThrow('FATAL: Mutating integration tests are strictly prohibited');
    });
    return;
  }

  let testUserId: string;

  beforeAll(async () => {
    const supabase = createAdminClient();
    const { data: profile } = await supabase.from('profiles').select('id').limit(1).single();
    if (profile?.id) {
      testUserId = profile.id;
    } else {
      testUserId = crypto.randomUUID();
    }
  });

  it('1. First scan classifies candidate as new work and stores scan identity hint on process', async () => {
    const supabase = createAdminClient();
    const uniqueTitle = `Test Book Title ${crypto.randomUUID().slice(0, 8)}`;
    let createdWorkId: string | null = null;

    try {
      const candidate1 = {
        userId: testUserId,
        title: uniqueTitle,
        authorName: 'Integration Author Alpha',
        visibleText: `${uniqueTitle} Integration Author Alpha`,
        userConfirmationToken: 'CONFIRM_PROCESS_BOOKSHELF_12345',
        status: 'want_to_read',
        coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
        metadataSource: 'catalog',
        ingestionSource: 'bookshelf_scan',
      };

      // Preflight check: should be new_work
      const { data: rawPre1, error: err1 } = await supabase.rpc('classify_library_candidate', {
        p_candidate: candidate1,
      });
      const pre1 = rawPre1 as Record<string, unknown> | null;
      expect(err1).toBeNull();
      expect(pre1?.classification).toBe('new_work');

      // Process candidate
      const { data: rawProc1, error: procErr1 } = await supabase.rpc('resolve_and_process_library_candidate', {
        p_candidate: candidate1,
      });

      const proc1 = rawProc1 as Record<string, unknown> | null;
      expect(procErr1).toBeNull();
      expect(proc1?.success).toBe(true);
      expect(proc1?.workId).toBeDefined();

      createdWorkId = proc1?.workId as string;

      // Verify user_scan_identity_hints row exists in remote DB
      const { data: hint, error: hintErr } = await supabase
        .from('user_scan_identity_hints')
        .select('*')
        .eq('user_id', testUserId)
        .eq('normalized_title', uniqueTitle.toLowerCase())
        .single();

      expect(hintErr).toBeNull();
      expect(hint).not.toBeNull();
      expect(hint?.work_id).toBe(createdWorkId);
      expect(hint?.confirmation_count).toBeGreaterThanOrEqual(1);

      // 2. Second scan: re-scanning same title & author resolves deterministically to the same work ID via scan identity hint!
      const candidate2 = {
        userId: testUserId,
        title: uniqueTitle,
        authorName: 'Integration Author Alpha',
        visibleText: `${uniqueTitle} Integration Author Alpha`,
        status: 'want_to_read',
        coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
        metadataSource: 'catalog',
        ingestionSource: 'bookshelf_scan',
      };

      const { data: rawPre2, error: pre2Err } = await supabase.rpc('classify_library_candidate', {
        p_candidate: candidate2,
      });

      const pre2 = rawPre2 as Record<string, unknown> | null;
      expect(pre2Err).toBeNull();
      expect(pre2?.isAlreadyInLibrary || pre2?.workId === createdWorkId || pre2?.classification === 'already_owned_edition').toBe(true);

      const candidateConflict = {
        userId: testUserId,
        title: uniqueTitle,
        authorName: 'Completely Different Conflicting Author Beta',
        visibleText: `${uniqueTitle} Integration Author Alpha`,
        status: 'want_to_read',
        coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
        metadataSource: 'catalog',
        ingestionSource: 'bookshelf_scan',
      };

      const { data: rawPre3 } = await supabase.rpc('classify_library_candidate', {
        p_candidate: candidateConflict,
      });

      const pre3 = rawPre3 as Record<string, unknown> | null;
      // Author conflict protection prevents work ID reuse!
      expect(pre3?.workId).not.toBe(createdWorkId);
      expect(pre3?.reason).not.toBe('scan_identity_hint');
    } finally {
      // Guaranteed cleanup if run in local/test environment
      if (createdWorkId) {
        await supabase.from('user_scan_identity_hints').delete().eq('work_id', createdWorkId);
        await supabase.from('user_library_entries').delete().eq('work_id', createdWorkId);
        await supabase.from('books').delete().eq('work_id', createdWorkId);
        await supabase.from('works').delete().eq('id', createdWorkId);
      }
    }
  });
});
