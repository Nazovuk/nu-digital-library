// @vitest-environment node
import dotenv from 'dotenv';

const runLiveDbReads = process.env.RUN_LIVE_DB_READ_TESTS === 'true';

if (runLiveDbReads) {
  dotenv.config({ path: '.env.local' });
  dotenv.config({ path: '.env' });
}

import { describe, it } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';
import { evaluateVisualQuality } from '@/lib/services/bookshelf/cover-gate';
import { searchBookCandidates } from '@/lib/services/books/provider';

const describeLiveDbReads = runLiveDbReads ? describe : describe.skip;

describeLiveDbReads('Audit Gölgede Kalan İzler Existing Cover', () => {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    it.skip('skipping golgede cover audit in CI without Supabase keys', () => {});
    return;
  }

  it('Performs read-only audit of Gölgede Kalan İzler cover in production DB', async () => {
    const supabase = createAdminClient();

    const { data: works } = await supabase.from('works').select('id, canonical_title').ilike('canonical_title', '%Gölgede%');
    const workId = works && works[0] ? works[0].id : null;

    const { data: books } = await supabase.from('books').select('id, title, cover_url, work_id').ilike('title', '%Gölgede%');
    const book = books && books[0] ? books[0] : null;

    const { data: uEntries } = await supabase.from('user_library_entries').select('id, user_id, work_id, preferred_edition_id').eq('work_id', workId || '');
    const golgedeEntry = uEntries && uEntries[0] ? uEntries[0] : null;

    const coverUrl = book?.cover_url || '';
    const vQuality = evaluateVisualQuality(coverUrl, { width: 400, height: 588, isMonochromePageScan: true });

    // Search for alternative real cover candidates via providers
    const altCandidates = await searchBookCandidates('Gölgede Kalan İzler ve Gölgeleşen Bizler Kemal Yamak');

    console.log('=== GÖLGEDE KALAN İZLER COVER AUDIT ===');
    console.log('User Library Entry ID:', golgedeEntry?.id);
    console.log('Work ID:', golgedeEntry?.work_id);
    console.log('Preferred Edition ID:', golgedeEntry?.preferred_edition_id);
    console.log('Current Book ID:', book?.id);
    console.log('Current Cover URL:', coverUrl);
    console.log('Visual Quality Evaluation:', vQuality);
    console.log('Alternative Candidates Found:', altCandidates.map(c => ({
      provider: c.provider,
      providerId: c.providerId,
      title: c.title,
      authors: c.authors,
      coverUrl: c.coverUrl,
    })));
  });
});
