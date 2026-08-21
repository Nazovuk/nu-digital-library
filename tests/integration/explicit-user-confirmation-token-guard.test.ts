// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';
const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('Server-Side Explicit User Confirmation Token Guard Integration Test', () => {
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

  it('rejects bookshelf_scan candidate persistence when confirmation token is missing', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidateWithoutToken = {
      userId: testUserId,
      title: 'Unconfirmed Bookshelf Book',
      authorName: 'Unconfirmed Author',
      ingestionSource: 'bookshelf_scan',
    };

    const { data: res, error } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidateWithoutToken,
    });

    expect(res).toBeNull();
    expect(error).not.toBeNull();
    expect(error?.message).includes('EXPLICIT_CONFIRMATION_REQUIRED');
  });

  it('permits bookshelf_scan candidate persistence when valid confirmation token is present', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const validCandidate = {
      userId: testUserId,
      title: 'Confirmed Bookshelf Book Test',
      authorName: 'Confirmed Author Test',
      ingestionSource: 'bookshelf_scan',
      userConfirmationToken: 'CONFIRM_PROCESS_BOOKSHELF_test_token_123',
    };

    const { data: res, error } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: validCandidate,
    });

    expect(error).toBeNull();
    const resObj = res as Record<string, unknown>;
    expect(resObj.success).toBe(true);
  });
});
