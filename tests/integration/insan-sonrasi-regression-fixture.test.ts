// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { lookupBookByIsbn, searchBookCandidates } from '@/lib/services/books/provider';
import { isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';

const runLiveDbWrites = process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';

if (runLiveDbWrites) {
  dotenv.config({ path: '.env.local' });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

interface AuthorRelationRow {
  author_id: string;
  author: {
    id: string;
    name: string;
  } | null;
}

interface PreferredEditionJoinedRow {
  id: string;
  preferred_edition: {
    id: string;
    title: string;
    description: string | null;
    cover_url: string | null;
    primary_isbn: string | null;
    publisher: string | null;
    publication_year: number | null;
  } | null;
}

interface RpcResult {
  entryId: string;
  workId: string;
  editionId: string;
  alreadyInLibrary: boolean;
}

const describeLiveDbWrites = runLiveDbWrites ? describe : describe.skip;

describeLiveDbWrites('P0 Permanent Regression Fixtures — İnsan Sonrası & War Horse', () => {
  let supabase: ReturnType<typeof createClient>;
  let hasLiveDb = false;

  const cleanupTestRecords = async () => {
    if (!hasLiveDb) return;
    const { data: testWorks } = await supabase
      .from('works')
      .select('id')
      .in('normalized_canonical_title', ['insan sonrasi', 'war horse']);

    const workIds = (testWorks as Array<{ id: string }> || []).map((w) => w.id);

    // Also find orphaned test books by primary_isbn
    const { data: testBooks } = await supabase
      .from('books')
      .select('id, work_id')
      .in('primary_isbn', ['9786055029272', '9780439796644']);

    if (testBooks && testBooks.length > 0) {
      for (const tb of testBooks as Array<{ id: string; work_id: string | null }>) {
        if (tb.work_id && !workIds.includes(tb.work_id)) {
          workIds.push(tb.work_id);
        }
      }
    }

    if (workIds.length > 0) {
      await supabase.from('user_library_entries').delete().in('work_id', workIds);
      await supabase.from('books').delete().in('work_id', workIds);
      await supabase.from('work_authors').delete().in('work_id', workIds);
      await supabase.from('works').delete().in('id', workIds);
    }

    await supabase.from('books').delete().in('primary_isbn', ['9786055029272', '9780439796644']);
  };

  beforeAll(async () => {
    if (!supabaseUrl || !supabaseServiceKey) {
      console.log('[Insan Sonrasi Fixture] Skipping live DB integration test: credentials missing.');
      hasLiveDb = false;
      return;
    }
    hasLiveDb = true;
    supabase = createClient(supabaseUrl, supabaseServiceKey);
    await cleanupTestRecords();
  });

  it('verifies exact candidate resolution, confirmation payload, and persistence for İnsan Sonrası (9786055029272)', async () => {
    if (!hasLiveDb) return;

    // 1. RESOLVER STAGE
    const results = await lookupBookByIsbn('9786055029272');
    expect(results.length).toBeGreaterThan(0);

    const cand = results[0];
    expect(cand.title).toMatch(/İnsan Sonrası|Insan Sonrasi/i);
    expect(cand.authors).toContain('Rosi Braidotti');
    expect(cand.publisher).toBe('Kolektif Kitap');
    expect(cand.publicationYear).toBe(2014);
    expect(cand.isbn13).toBe('9786055029272');
    expect(cand.description).toBeNull();
    expect(cand.coverUrl).not.toBeNull();
    expect(isValidLibraryCoverUrl(cand.coverUrl)).toBe(true);

    // Verify HTTP resource returns valid image content
    const coverRes = await fetch(cand.coverUrl!);
    expect(coverRes.ok).toBe(true);
    expect(coverRes.headers.get('content-type')).toMatch(/^image\//);

    // 2. CONFIRMATION PAYLOAD CONSTRUCT
    const confirmationPayload = {
      candidate: cand,
      provider: cand.provider,
      providerId: cand.providerId,
      selectedIsbn: cand.isbn13,
      status: 'reading' as const,
      userCapturedCoverPath: null,
      candidateCoverUrl: cand.coverUrl,
      overrideTitle: cand.title,
      overrideAuthor: cand.authors[0],
    };

    expect(confirmationPayload.overrideAuthor).toBe('Rosi Braidotti');
    expect(confirmationPayload.candidateCoverUrl).toBe(cand.coverUrl);

    // 3. PERSISTENCE STAGE (Authenticated RPC Write)
    const testEmail = 'insan_sonrasi_fixture@nudigitallibrary.test';
    const { data: usersData } = await supabase.auth.admin.listUsers();
    let testUser = usersData?.users?.find((u) => u.email === testEmail);

    if (!testUser) {
      const { data: newUser } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'FixturePassword123!',
        email_confirm: true,
      });
      testUser = newUser.user!;
    } else {
      await supabase.auth.admin.updateUserById(testUser.id, { password: 'FixturePassword123!' });
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: 'FixturePassword123!',
    });
    expect(authErr).toBeNull();

    const userSupabase = createClient(supabaseUrl!, supabaseAnonKey!, {
      global: {
        headers: {
          Authorization: `Bearer ${authData.session!.access_token}`,
        },
      },
    });

    const rpcPayload = {
      p_title: confirmationPayload.overrideTitle,
      p_author_name: confirmationPayload.overrideAuthor,
      p_status: confirmationPayload.status,
      p_publication_year: cand.publicationYear,
      p_publisher: cand.publisher,
      p_isbn_13: confirmationPayload.selectedIsbn,
      p_cover_url: confirmationPayload.candidateCoverUrl,
      p_language: 'tur',
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rpcRes, error: rpcErr } = await (userSupabase.rpc as any)('add_identified_book_to_library', rpcPayload);
    expect(rpcErr).toBeNull();
    expect(rpcRes).toBeDefined();

    console.log('--- RPC RES ---', rpcRes);
    const { entryId, workId, editionId } = rpcRes as unknown as RpcResult;
    expect(entryId).toBeDefined();

    // 4. PERSISTED DATABASE EVIDENCE ASSERTIONS
    const { data: entry } = await userSupabase
      .from('user_library_entries')
      .select('id, status, work_id, book_id, preferred_edition_id')
      .eq('id', entryId)
      .single();

    expect(entry).not.toBeNull();
    expect(entry!.status).toBe('reading');

    const realWorkId = entry!.work_id;
    const realEditionId = entry!.book_id;
    expect(entry!.preferred_edition_id).toBe(realEditionId);

    const { data: work, error: workErr } = await userSupabase
      .from('works')
      .select('id, canonical_title')
      .eq('id', realWorkId)
      .single();

    if (workErr) console.warn('--- WORK ERR ---', workErr);
    expect(work).not.toBeNull();
    expect(work!.canonical_title).toMatch(/İnsan Sonrası|Insan Sonrasi/i);

    const { data: book } = await userSupabase
      .from('books')
      .select('id, title, primary_isbn, publisher, publication_year, cover_url')
      .eq('id', realEditionId)
      .single();

    expect(book).not.toBeNull();
    expect(book!.primary_isbn).toBe('9786055029272');
    expect(book!.publisher).toBe('Kolektif Kitap');
    expect(book!.publication_year).toBe(2014);
    expect(book!.cover_url).not.toBeNull();
    expect(isValidLibraryCoverUrl(book!.cover_url)).toBe(true);

    const { data: authorRelations } = await userSupabase
      .from('work_authors')
      .select('author_id, author:authors!inner(id, name)')
      .eq('work_id', realWorkId);

    expect(authorRelations).not.toBeNull();
    expect((authorRelations as unknown as AuthorRelationRow[])?.some((ar) => ar.author?.name === 'Rosi Braidotti')).toBe(true);

    // 5. LIBRARY CARD & BOOK DETAIL QUERY ASSERTIONS (Exercising exact schema query contract)
    const { data: userEntries } = await userSupabase
      .from('user_library_entries')
      .select(`
        id,
        work_id,
        status,
        read_at,
        added_at,
        updated_at,
        preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
          id,
          title,
          subtitle,
          description,
          cover_url,
          publication_year,
          language,
          publisher,
          primary_isbn
        ),
        work:works!inner (
          id,
          canonical_title,
          normalized_canonical_title
        )
      `)
      .eq('user_id', testUser.id);

    const entriesList = (userEntries || []) as unknown as PreferredEditionJoinedRow[];
    const cardEntry = entriesList.find((e) => e.id === entryId);
    expect(cardEntry).toBeDefined();
    const prefBook = cardEntry?.preferred_edition;
    expect(prefBook).toBeDefined();
    expect(prefBook!.cover_url).not.toBeNull();
    expect(isValidLibraryCoverUrl(prefBook!.cover_url)).toBe(true);
    expect(prefBook!.primary_isbn).toBe('9786055029272');
    expect(prefBook!.publisher).toBe('Kolektif Kitap');
    expect(prefBook!.publication_year).toBe(2014);
    expect(prefBook!.description).toBeNull();

    const { data: detailData } = await userSupabase
      .from('user_library_entries')
      .select(`
        id,
        work_id,
        status,
        read_at,
        added_at,
        updated_at,
        preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
          id,
          title,
          subtitle,
          description,
          cover_url,
          publication_year,
          language,
          publisher,
          primary_isbn
        ),
        work:works!inner (
          id,
          canonical_title,
          normalized_canonical_title
        )
      `)
      .eq('id', entryId)
      .eq('user_id', testUser.id)
      .single();

    expect(detailData).not.toBeNull();
    const detailRow = detailData as unknown as PreferredEditionJoinedRow & { preferred_edition: { description: string | null } };
    const detailPref = detailRow.preferred_edition;
    expect(detailPref).toBeDefined();
    expect(detailPref!.cover_url).not.toBeNull();
    expect(isValidLibraryCoverUrl(detailPref!.cover_url)).toBe(true);
    expect(detailPref!.primary_isbn).toBe('9786055029272');
    expect(detailPref!.publisher).toBe('Kolektif Kitap');
    expect(detailPref!.publication_year).toBe(2014);
    expect(detailPref!.description).toBeNull();

    // Clean up test entry
    if (entryId) {
      await userSupabase.from('user_library_entries').delete().eq('id', entryId);
      await supabase.from('books').delete().eq('id', realEditionId);
      await supabase.from('work_authors').delete().eq('work_id', realWorkId);
      await supabase.from('works').delete().eq('id', realWorkId);
    }
  }, 15000);

  it('verifies candidate preservation and persistence for search-selected War Horse (Michael Morpurgo)', async () => {
    if (!hasLiveDb) return;

    // 1. SEARCH STAGE
    const candidates = await searchBookCandidates('War Horse Michael Morpurgo');
    expect(candidates.length).toBeGreaterThan(0);

    const warHorseCand = candidates.find((c) => c.title.toLowerCase().includes('war horse')) || candidates[0];
    expect(warHorseCand.title).toMatch(/War Horse/i);
    expect(warHorseCand.authors.some((a) => a.toLowerCase().includes('morpurgo'))).toBe(true);

    // 2. CONFIRMATION STAGE
    const confirmationPayload = {
      candidate: warHorseCand,
      provider: warHorseCand.provider,
      providerId: warHorseCand.providerId,
      selectedIsbn: warHorseCand.isbn13 || '9780439796644',
      status: 'want_to_read' as const,
      userCapturedCoverPath: null,
      candidateCoverUrl: warHorseCand.coverUrl,
      overrideTitle: warHorseCand.title,
      overrideAuthor: warHorseCand.authors[0],
    };

    expect(confirmationPayload.overrideAuthor).toMatch(/Morpurgo/i);

    // 3. PERSISTENCE STAGE
    const testEmail = 'warhorse_fixture@nudigitallibrary.test';
    const { data: usersData } = await supabase.auth.admin.listUsers();
    let testUser = usersData?.users?.find((u) => u.email === testEmail);

    if (!testUser) {
      const { data: newUser } = await supabase.auth.admin.createUser({
        email: testEmail,
        password: 'FixturePassword123!',
        email_confirm: true,
      });
      testUser = newUser.user!;
    } else {
      await supabase.auth.admin.updateUserById(testUser.id, { password: 'FixturePassword123!' });
    }

    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: testEmail,
      password: 'FixturePassword123!',
    });
    expect(authErr).toBeNull();

    const userSupabase = createClient(supabaseUrl!, supabaseAnonKey!, {
      global: {
        headers: {
          Authorization: `Bearer ${authData.session!.access_token}`,
        },
      },
    });

    const rpcPayload = {
      p_title: confirmationPayload.overrideTitle,
      p_author_name: confirmationPayload.overrideAuthor,
      p_status: confirmationPayload.status,
      p_publication_year: warHorseCand.publicationYear,
      p_publisher: warHorseCand.publisher,
      p_isbn_13: confirmationPayload.selectedIsbn,
      p_cover_url: confirmationPayload.candidateCoverUrl,
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rpcRes, error: rpcErr } = await (userSupabase.rpc as any)('add_identified_book_to_library', rpcPayload);
    expect(rpcErr).toBeNull();
    expect(rpcRes).toBeDefined();

    const { entryId, workId, editionId } = rpcRes as unknown as RpcResult;

    const { data: entry } = await userSupabase
      .from('user_library_entries')
      .select('id, work_id, book_id')
      .eq('id', entryId)
      .single();

    expect(entry).not.toBeNull();

    const { data: authorRelations } = await userSupabase
      .from('work_authors')
      .select('author_id, author:authors!inner(id, name)')
      .eq('work_id', workId);

    expect((authorRelations as unknown as AuthorRelationRow[])?.some((ar) => ar.author?.name?.toLowerCase().includes('morpurgo'))).toBe(true);

    // Clean up
    if (entryId) {
      await supabase.from('user_library_entries').delete().eq('id', entryId);
      await supabase.from('books').delete().eq('id', editionId);
      await supabase.from('work_authors').delete().eq('work_id', workId);
      await supabase.from('works').delete().eq('id', workId);
    }
  }, 15000);
});
