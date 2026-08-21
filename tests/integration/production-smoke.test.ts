import { describe, it, expect, beforeAll } from 'vitest';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';

if (runLiveDbWrites) {
  dotenv.config({ path: '.env.local' });
  dotenv.config({ path: '.env' });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

interface RpcResult {
  entryId: string;
  workId: string;
  editionId: string;
  [key: string]: unknown;
}

interface WorkRow {
  id: string;
  canonical_title: string;
  normalized_canonical_title: string;
}

interface BookRow {
  id: string;
  title: string;
  primary_isbn: string | null;
  publisher: string | null;
  publication_year: number | null;
  language: string | null;
  cover_url: string | null;
}

interface EntryRow {
  id: string;
  user_id: string;
  work_id: string;
  book_id: string;
  preferred_edition_id: string | null;
  status: string;
}

interface AuthorRelationRow {
  work_id: string;
  author_id: string;
  author: {
    id: string;
    name: string;
  } | null;
}

const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('PHASE 5 — Real Production Write Smoke Test Suite', () => {
  let supabase: ReturnType<typeof createClient>;
  let hasLiveDb = false;

  const cleanupTestRecords = async () => {
    if (!hasLiveDb) return;
    const { data: testWorks } = await supabase
      .from('works')
      .select('id')
      .in('normalized_canonical_title', ['insan sonrasi', 'insan sonrasi integration test', 'war horse', 'db contract test insan sonrasi']);

    if (testWorks && testWorks.length > 0) {
      const workIds = (testWorks as Array<{ id: string }>).map((w) => w.id);
      await supabase.from('user_library_entries').delete().in('work_id', workIds);
      await supabase.from('books').delete().in('work_id', workIds);
      await supabase.from('work_authors').delete().in('work_id', workIds);
      await supabase.from('works').delete().in('id', workIds);
    }
  };

  beforeAll(async () => {
    if (!supabaseUrl || !supabaseServiceKey) {
      console.log('[Production Smoke Test] Skipping live DB smoke test: Supabase URL or Service Role Key missing in environment.');
      hasLiveDb = false;
      return;
    }
    hasLiveDb = true;
    supabase = createClient(supabaseUrl, supabaseServiceKey);
    await cleanupTestRecords();
  });

  it('performs end-to-end production write smoke test for İnsan Sonrası (Rosi Braidotti, 2014, 9786055029272)', async () => {
    if (!hasLiveDb) return;
    const testEmail = 'insan_sonrasi_smoke@nudigitallibrary.test';
    const { data: usersData } = await supabase.auth.admin.listUsers();
    let testUser = usersData?.users?.find(u => u.email === testEmail);

    if (!testUser) {
      const { data: newUserData, error: createErr } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'SmokeTestPassword123!',
        email_confirm: true,
      });
      if (createErr) throw createErr;
      testUser = newUserData.user;
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: 'SmokeTestPassword123!',
    });

    expect(authErr).toBeNull();
    expect(authData.session).toBeDefined();

    const userSupabase = createClient(supabaseUrl!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: {
        headers: {
          Authorization: `Bearer ${authData.session!.access_token}`
        }
      }
    });

    const payload = {
      p_title: 'İnsan Sonrası',
      p_author_name: 'Rosi Braidotti',
      p_status: 'want_to_read' as const,
      p_publication_year: 2014,
      p_isbn_13: '9786055029272',
      p_publisher: 'Kolektif Kitap',
      p_language: 'tur',
      p_cover_url: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
      p_description: null,
    };

    const { data: rpcRes, error: rpcErr } = await userSupabase.rpc('add_identified_book_to_library', payload);
    expect(rpcErr).toBeNull();
    expect(rpcRes).toBeDefined();

    const { entryId, workId, editionId } = rpcRes as unknown as RpcResult;
    expect(entryId).toBeDefined();
    expect(workId).toBeDefined();
    expect(editionId).toBeDefined();

    // Verify persisted record in Supabase
    const { data: entry } = await supabase
      .from('user_library_entries')
      .select('id, user_id, work_id, book_id, preferred_edition_id, status')
      .eq('id', entryId)
      .single<EntryRow>();

    const { data: work } = await supabase
      .from('works')
      .select('id, canonical_title, normalized_canonical_title')
      .eq('id', workId)
      .single<WorkRow>();

    const { data: book } = await supabase
      .from('books')
      .select('id, title, primary_isbn, publisher, publication_year, language, cover_url')
      .eq('id', editionId)
      .single<BookRow>();

    const { data: authorRelations } = await supabase
      .from('work_authors')
      .select('work_id, author_id, author:authors(id, name)')
      .eq('work_id', workId);

    // Assertions matching Phase 5 requirements
    expect(entry?.preferred_edition_id).toBe(editionId);
    expect(entry?.status).toBe('want_to_read');
    expect(work?.canonical_title).toBe('İnsan Sonrası');
    expect(work?.normalized_canonical_title).toBe('insan sonrasi');
    expect(book?.title).toBe('İnsan Sonrası');
    expect(book?.primary_isbn).toBe('9786055029272');
    expect(book?.publisher).toBe('Kolektif Kitap');
    expect(book?.publication_year).toBe(2014);
    expect(book?.cover_url).toBe('https://covers.openlibrary.org/b/id/12130524-L.jpg');
    expect((authorRelations as unknown as AuthorRelationRow[])?.some((ar) => ar.author?.name === 'Rosi Braidotti')).toBe(true);

    // Clean up
    if (entryId) {
      await supabase.from('user_library_entries').delete().eq('id', entryId);
      await supabase.from('books').delete().eq('id', editionId);
      await supabase.from('work_authors').delete().eq('work_id', workId);
      await supabase.from('works').delete().eq('id', workId);
    }
  });

  it('performs end-to-end production write smoke test for War Horse (Michael Morpurgo)', async () => {
    if (!hasLiveDb) return;
    const testEmail = 'war_horse_smoke@nudigitallibrary.test';
    const { data: usersData } = await supabase.auth.admin.listUsers();
    let testUser = usersData?.users?.find(u => u.email === testEmail);

    if (!testUser) {
      const { data: newUserData, error: createErr } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'SmokeTestPassword123!',
        email_confirm: true,
      });
      if (createErr) throw createErr;
      testUser = newUserData.user;
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: 'SmokeTestPassword123!',
    });

    expect(authErr).toBeNull();
    expect(authData.session).toBeDefined();

    const userSupabase = createClient(supabaseUrl!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: {
        headers: {
          Authorization: `Bearer ${authData.session!.access_token}`
        }
      }
    });

    const payload = {
      p_title: 'War Horse',
      p_author_name: 'Michael Morpurgo',
      p_status: 'want_to_read' as const,
      p_publication_year: 1982,
      p_isbn_13: '9780439796644',
      p_publisher: 'Scholastic',
      p_language: 'eng',
      p_cover_url: 'https://books.google.com/war_horse_cover.jpg',
      p_description: 'A young man and his horse during World War I.',
    };

    const { data: rpcRes, error: rpcErr } = await userSupabase.rpc('add_identified_book_to_library', payload);
    expect(rpcErr).toBeNull();
    expect(rpcRes).toBeDefined();

    const { entryId, workId, editionId } = rpcRes as unknown as RpcResult;
    expect(entryId).toBeDefined();

    const { data: book } = await supabase
      .from('books')
      .select('id, title, primary_isbn, publisher')
      .eq('id', editionId)
      .single<BookRow>();

    expect(book?.title).toBe('War Horse');
    expect(book?.primary_isbn).toBe('9780439796644');

    // Clean up
    if (entryId) {
      await supabase.from('user_library_entries').delete().eq('id', entryId);
      await supabase.from('books').delete().eq('id', editionId);
      await supabase.from('work_authors').delete().eq('work_id', workId);
      await supabase.from('works').delete().eq('id', workId);
    }
  });
});
