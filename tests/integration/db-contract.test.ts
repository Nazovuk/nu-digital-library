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
  cover_url: string | null;
  work_id: string;
}

interface EntryRow {
  id: string;
  user_id: string;
  work_id: string;
  book_id: string;
  preferred_edition_id: string | null;
  status: string;
}

const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('Database Contract & RPC Dependency Integration Test Suite', () => {
  let supabase: ReturnType<typeof createClient>;
  let hasLiveDb = false;

  beforeAll(() => {
    if (!supabaseUrl || !supabaseServiceKey) {
      console.log('[DB Contract Test] Skipping live DB integration test: Supabase URL or Service Role Key missing in environment.');
      hasLiveDb = false;
      return;
    }
    hasLiveDb = true;
    supabase = createClient(supabaseUrl, supabaseServiceKey);
  });

  it('verifies canonical title and author normalization helpers exist in PostgreSQL', async () => {
    if (!hasLiveDb) return;

    // 1. Test normalize_title_text
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: titleData, error: titleErr } = await (supabase.rpc as any)('normalize_title_text', {
      p_text: 'İnsan Sonrası!'
    });
    expect(titleErr).toBeNull();
    expect(titleData).toBe('insan sonrasi');

    // 2. Test normalize_author_name
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: authorData, error: authorErr } = await (supabase.rpc as any)('normalize_author_name', {
      p_text: 'Rosi Braidotti'
    });
    expect(authorErr).toBeNull();
    expect(authorData).toBe('rosi braidotti');

    // 3. Test get_canonical_isbn13
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: isbnData, error: isbnErr } = await (supabase.rpc as any)('get_canonical_isbn13', {
      p_isbn: '978-605-5029-27-2'
    });
    expect(isbnErr).toBeNull();
    expect(isbnData).toBe('9786055029272');
  });

  it('verifies add_identified_book_to_library RPC dependency tree & execution contract', async () => {
    if (!hasLiveDb) return;

    // 1. Get or create a test user
    const testEmail = 'db_contract_test@nudigitallibrary.test';
    const { data: usersData } = await supabase.auth.admin.listUsers();
    let testUser = usersData?.users?.find(u => u.email === testEmail);

    if (!testUser) {
      const { data: newUserData, error: createErr } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'TestPassword123!',
        email_confirm: true,
      });
      if (createErr) throw createErr;
      testUser = newUserData.user;
    }

    // Sign in as the test user to establish auth.uid() session
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: 'TestPassword123!',
    });
    expect(authErr).toBeNull();
    expect(authData.session).toBeDefined();

    // Create client bound to test user session
    const userSupabase = createClient(supabaseUrl!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: {
        headers: {
          Authorization: `Bearer ${authData.session!.access_token}`
        }
      }
    });

    const targetIsbn = '9780000009999';
    const coverUrl = 'https://covers.openlibrary.org/b/id/12130524-L.jpg';

    // Attempt RPC execution with DB Contract payload
    const { data, error } = await userSupabase.rpc('add_identified_book_to_library', {
      p_title: 'DB Contract Test İnsan Sonrası',
      p_author_name: 'Rosi Braidotti Integration Test',
      p_status: 'want_to_read',
      p_publication_year: 2014,
      p_isbn_13: targetIsbn,
      p_publisher: 'Kolektif Kitap',
      p_language: 'tur',
      p_cover_url: coverUrl,
      p_description: 'DB Contract validation for İnsan Sonrası',
    });

    expect(error).toBeNull();
    expect(data).toBeDefined();
    const res = data as unknown as RpcResult;
    expect(res.entryId).toBeDefined();
    expect(res.workId).toBeDefined();
    expect(res.editionId).toBeDefined();

    // Verify Work was created/resolved correctly
    const { data: workData, error: workErr } = await supabase
      .from('works')
      .select('id, canonical_title, normalized_canonical_title')
      .eq('id', res.workId)
      .single<WorkRow>();
    expect(workErr).toBeNull();
    expect(workData?.normalized_canonical_title).toBe('db contract test insan sonrasi');

    // Verify Book Edition was created/resolved correctly with preserved ISBN & cover
    const { data: bookData, error: bookErr } = await supabase
      .from('books')
      .select('id, title, primary_isbn, publisher, publication_year, cover_url, work_id')
      .eq('id', res.editionId)
      .single<BookRow>();
    expect(bookErr).toBeNull();
    expect(bookData?.primary_isbn).toBe(targetIsbn);
    expect(bookData?.cover_url).toBe(coverUrl);
    expect(bookData?.publisher).toBe('Kolektif Kitap');

    // Verify User Library Entry written with preferred_edition_id pointing to intended edition
    const { data: entryData, error: entryErr } = await supabase
      .from('user_library_entries')
      .select('id, user_id, work_id, book_id, preferred_edition_id, status')
      .eq('id', res.entryId)
      .single<EntryRow>();
    expect(entryErr).toBeNull();
    expect(entryData?.preferred_edition_id).toBe(res.editionId);
    expect(entryData?.status).toBe('want_to_read');

    // Verify Author Relation exists
    const { data: workAuthors } = await supabase
      .from('work_authors')
      .select('work_id, author_id')
      .eq('work_id', res.workId);
    expect(workAuthors?.length).toBeGreaterThan(0);

    // Clean up test entry, book, work, and author
    if (res.entryId) {
      await supabase.from('user_library_entries').delete().eq('id', res.entryId);
      await supabase.from('books').delete().eq('id', res.editionId);
      await supabase.from('work_authors').delete().eq('work_id', res.workId);
      await supabase.from('works').delete().eq('id', res.workId);
    }
  });
});
