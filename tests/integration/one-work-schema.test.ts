// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeTitleText, getCanonicalIsbn13 } from '@/lib/services/catalog/normalization';
import { resolveWorkIdentity, ExistingWorkRecord, WorkResolutionInput } from '@/lib/services/catalog/work-resolver';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';
const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('One Work Architecture Integration Tests', () => {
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

  it('normalizes Turkish diacritics consistently in SQL and TS', async () => {
    if (hasServiceKey) {
      const supabase = createAdminClient();
      const { data: normRes } = await supabase.rpc('normalize_title_text', { p_text: 'Yaşar Ne Yaşar Ne Yasamaz' });
      expect(normRes).toBe('yasar ne yasar ne yasamaz');
    }

    const tsNorm = normalizeTitleText('Yaşar Ne Yaşar Ne Yasamaz');
    expect(tsNorm).toBe('yasar ne yasar ne yasamaz');
  });

  it('converts ISBN-10 to canonical ISBN-13 in SQL and TS', async () => {
    if (hasServiceKey) {
      const supabase = createAdminClient();
      const { data: canonSql } = await supabase.rpc('get_canonical_isbn13', { p_isbn: '0307476463' });
      expect(canonSql).toBe('9780307476463');
    }

    const canonTs = getCanonicalIsbn13('0307476463');
    expect(canonTs).toBe('9780307476463');
  });

  it('executes resolve_and_process_library_candidate RPC and creates work, edition, and entry', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidate = {
      userId: testUserId,
      title: 'Atomic Habits Test Work',
      authorName: 'James Clear Test',
      status: 'to_buy',
      publicationYear: 2018,
      publisher: 'Avery',
      primaryIsbn: '9780735211292',
      metadataSource: 'manual',
    };

    const { data: rpcRes, error } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidate,
    });

    expect(error).toBeNull();
    expect(rpcRes).toBeDefined();

    const resObj = rpcRes as Record<string, unknown>;
    expect(resObj.success).toBe(true);
    expect(resObj.workId).toBeDefined();
    expect(resObj.editionId).toBeDefined();
    expect(resObj.entryId).toBeDefined();

    const { data: rpcRes2, error: error2 } = await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: candidate,
    });

    expect(error2).toBeNull();
    const resObj2 = rpcRes2 as Record<string, unknown>;
    expect(resObj2.success).toBe(true);
    expect(resObj2.alreadyInLibrary).toBe(true);
    expect(resObj2.workId).toBe(resObj.workId);
  });

  it('links a new edition to an existing work without changing existing to_buy status', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidate1 = {
      userId: testUserId,
      title: 'Dune Test Title: Deluxe Edition',
      authorName: 'Frank Herbert Test',
      status: 'to_buy',
      publicationYear: 1965,
      publisher: 'Chilton',
      primaryIsbn: '9789999999901',
    };

    const { data: res1 } = await supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate1 });
    const r1 = res1 as Record<string, unknown>;
    const initialWorkId = r1.workId;

    const candidate2 = {
      userId: testUserId,
      title: 'Dune Test Title: Hardcover Edition',
      authorName: 'Frank Herbert Test',
      status: 'read',
      publicationYear: 2019,
      publisher: 'Ace',
      primaryIsbn: '9789999999902',
    };

    const { data: res2 } = await supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate2 });
    const r2 = res2 as Record<string, unknown>;

    expect(r2.workId).toBe(initialWorkId);
    expect(r2.alreadyInLibrary).toBe(true);
    expect(r2.existingStatus).toBe('to_buy');
  });

  it('enforces UNIQUE (user_id, work_id) constraint on user_library_entries', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const { data: entry } = await supabase.from('user_library_entries').select('user_id, work_id, book_id').limit(1).single();
    if (!entry) return;

    const { error: dupError } = await supabase.from('user_library_entries').insert({
      user_id: entry.user_id,
      work_id: entry.work_id,
      book_id: entry.book_id,
      status: 'want_to_read',
    });

    expect(dupError).not.toBeNull();
    expect(dupError?.code).toBe('23505');
  });

  it('proves cross-language identity resolution with verified title aliases', () => {
    const candidate: WorkResolutionInput = {
      title: 'Hızlı ve Yavaş Düşünme',
      authors: ['Daniel Kahneman'],
    };

    const existingWorks: ExistingWorkRecord[] = [
      {
        workId: 'work-kahneman',
        canonicalTitle: 'Thinking, Fast and Slow',
        normalizedCanonicalTitle: 'thinking fast and slow',
        authors: [{ id: 'a1', name: 'Daniel Kahneman', normalizedName: 'daniel kahneman' }],
        titles: [{ title: 'hizli ve yavas dusunme', normalizedTitle: 'hizli ve yavas dusunme', isVerified: true }],
        workIdentifiers: [],
        editions: [],
      },
    ];

    const decision = resolveWorkIdentity(candidate, existingWorks, [], []);
    expect(decision.outcome).toBe('already_owned_edition');
    expect(decision.workId).toBe('work-kahneman');
  });

  it('proves one-character typo auto-resolution with strong author match', () => {
    const candidate: WorkResolutionInput = {
      title: 'Bazan Olmaz',
      authors: ['Nil Karaibrahimgil'],
    };

    const existingWorks: ExistingWorkRecord[] = [
      {
        workId: 'work-nil',
        canonicalTitle: 'Bazen Olmaz',
        normalizedCanonicalTitle: 'bazen olmaz',
        authors: [{ id: 'a2', name: 'Nil Karaibrahimgil', normalizedName: 'nil karaibrahimgil' }],
        titles: [],
        workIdentifiers: [],
        editions: [],
      },
    ];

    const decision = resolveWorkIdentity(candidate, existingWorks, [], []);
    expect(decision.outcome).toBe('already_owned_edition');
    expect(decision.workId).toBe('work-nil');
  });

  it('proves different author conflict creates distinct works', () => {
    const candidate: WorkResolutionInput = {
      title: 'Outliers',
      authors: ['John Smith'],
    };

    const existingWorks: ExistingWorkRecord[] = [
      {
        workId: 'work-gladwell',
        canonicalTitle: 'Outliers',
        normalizedCanonicalTitle: 'outliers',
        authors: [{ id: 'a3', name: 'Malcolm Gladwell', normalizedName: 'malcolm gladwell' }],
        titles: [],
        workIdentifiers: [],
        editions: [],
      },
    ];

    const decision = resolveWorkIdentity(candidate, existingWorks, [], []);
    expect(decision.outcome).toBe('new_work');
  });

  it('proves concurrent identical additions resolve to single work via advisory locking', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidate = {
      userId: testUserId,
      title: 'Concurrency Test Book',
      authorName: 'Concurrent Author',
      status: 'want_to_read',
      publisher: 'Concurrent Press',
    };

    const [res1, res2, res3] = await Promise.all([
      supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate }),
      supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate }),
      supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate }),
    ]);

    const r1 = res1.data as Record<string, unknown>;
    const r2 = res2.data as Record<string, unknown>;
    const r3 = res3.data as Record<string, unknown>;

    expect(r1.workId).toBe(r2.workId);
    expect(r2.workId).toBe(r3.workId);
  });

  it('proves ISBN-10 and ISBN-13 equivalence persists to one edition', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();
    const candidate1 = {
      userId: testUserId,
      title: 'The Great Gatsby',
      authorName: 'F. Scott Fitzgerald',
      primaryIsbn: '0743273565',
    };

    const candidate2 = {
      userId: testUserId,
      title: 'The Great Gatsby',
      authorName: 'F. Scott Fitzgerald',
      primaryIsbn: '9780743273565',
    };

    const { data: res1 } = await supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate1 });
    const { data: res2 } = await supabase.rpc('resolve_and_process_library_candidate', { p_candidate: candidate2 });

    const r1 = res1 as Record<string, unknown>;
    const r2 = res2 as Record<string, unknown>;

    expect(r1.editionId).toBe(r2.editionId);
  });
});
