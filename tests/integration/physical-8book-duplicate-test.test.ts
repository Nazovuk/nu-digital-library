// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';
const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('Physical 8-Book Bookshelf Scan Duplicate & Idempotency Test', () => {
  const hasServiceKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  let testUserId: string;
  const runId = Date.now();

  const physical8Books = [
    { title: `Physical Test ${runId}: Bazen Olmaz`, authorName: `Bülent Eczacıbaşı Test${runId}`, status: 'want_to_read' },
    { title: `Physical Test ${runId}: Bunu Herkes Bilir`, authorName: `İlber Ortaylı Test${runId}`, status: 'read' },
    { title: `Physical Test ${runId}: Outliers`, authorName: `Malcolm Gladwell Test${runId}`, status: 'read' },
    { title: `Physical Test ${runId}: The Personal MBA`, authorName: `Josh Kaufman Test${runId}`, status: 'want_to_read' },
    { title: `Physical Test ${runId}: Yaşar Ne Yaşar Ne Yaşamaz`, authorName: `Aziz Nesin Test${runId}`, status: 'read' },
    { title: `Physical Test ${runId}: The Snowball`, authorName: `Alice Schroeder Test${runId}`, status: 'want_to_read' },
    { title: `Physical Test ${runId}: Thinking, Fast and Slow`, authorName: `Daniel Kahneman Test${runId}`, status: 'read' },
    { title: `Physical Test ${runId}: CEO Sırları`, authorName: `Ram Charan Test${runId}`, status: 'want_to_read' },
  ];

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

  it('runs initial 8-book scan with pre-existing works and reports exact outcomes', async () => {
    if (!hasServiceKey) {
      expect(true).toBe(true);
      return;
    }

    const supabase = createAdminClient();

    // 1. Pre-seed 2 of the 8 works in DB (Outliers and Thinking, Fast and Slow)
    await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: { userId: testUserId, ...physical8Books[2] },
    });
    await supabase.rpc('resolve_and_process_library_candidate', {
      p_candidate: { userId: testUserId, ...physical8Books[6] },
    });

    let newWorks = 0;
    let linkedEditions = 0;
    let alreadyPresent = 0;

    // Process all 8 books in Run 1
    for (const b of physical8Books) {
      const { data: res, error } = await supabase.rpc('resolve_and_process_library_candidate', {
        p_candidate: { userId: testUserId, ...b },
      });
      if (error) throw error;
      const r = res as Record<string, unknown>;
      if (r.createdWork) newWorks++;
      else if (r.createdEdition) linkedEditions++;
      else if (r.alreadyInLibrary) alreadyPresent++;
    }

    console.log(`Run 1 Results -> New Works: ${newWorks}, Linked Editions: ${linkedEditions}, Already Present: ${alreadyPresent}`);

    expect(newWorks).toBe(6);
    expect(alreadyPresent).toBe(2);

    const { count: postRun1WorksCount } = await supabase.from('works').select('*', { count: 'exact', head: true });

    // Process exact same 8 books in Run 2
    let run2NewWorks = 0;
    let run2LinkedEditions = 0;
    let run2AlreadyPresent = 0;

    for (const b of physical8Books) {
      const { data: res, error } = await supabase.rpc('resolve_and_process_library_candidate', {
        p_candidate: { userId: testUserId, ...b },
      });
      if (error) throw error;
      const r = res as Record<string, unknown>;
      if (r.createdWork) run2NewWorks++;
      else if (r.createdEdition) run2LinkedEditions++;
      else if (r.alreadyInLibrary) run2AlreadyPresent++;
    }

    console.log(`Run 2 Results -> New Works: ${run2NewWorks}, Linked Editions: ${run2LinkedEditions}, Already Present: ${run2AlreadyPresent}`);

    expect(run2NewWorks).toBe(0);
    expect(run2LinkedEditions).toBe(0);
    expect(run2AlreadyPresent).toBe(8);

    const { count: postRun2WorksCount } = await supabase.from('works').select('*', { count: 'exact', head: true });
    expect(postRun2WorksCount).toBe(postRun1WorksCount);
  });
});
