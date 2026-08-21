// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';
const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('One Work RPC & Schema Contract Test Suite', () => {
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

  it('executes resolve_and_process_library_candidate using schema-correct column mapping', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidate = {
      userId: testUserId,
      title: 'Contract Test Book Title',
      authorName: 'Contract Test Author',
      status: 'want_to_read',
      publicationYear: 2024,
      publisher: 'Contract Press',
      ingestionSource: 'manual',
    };

    const { data: res, error } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidate,
    });

    expect(error).toBeNull();
    expect(res).toBeDefined();

    const resObj = res as Record<string, unknown>;
    expect(resObj.success).toBe(true);
    expect(resObj.outcome).toBe('added_new_work');
    expect(resObj.workId).toBeDefined();
    expect(resObj.editionId).toBeDefined();
    expect(resObj.entryId).toBeDefined();

    // Verify user_owned_editions row exists with edition_id
    const { data: owned } = await supabase
      .from('user_owned_editions')
      .select('*')
      .eq('user_library_entry_id', resObj.entryId as string)
      .eq('edition_id', resObj.editionId as string);

    expect(owned).not.toBeNull();
    expect(owned?.length).toBe(1);

    // Re-running exact same candidate must return already_in_library idempotently
    const { data: res2, error: error2 } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidate,
    });

    expect(error2).toBeNull();
    const resObj2 = res2 as Record<string, unknown>;
    expect(resObj2.success).toBe(true);
    expect(resObj2.alreadyInLibrary).toBe(true);
    expect(resObj2.workId).toBe(resObj.workId);
  });
});
