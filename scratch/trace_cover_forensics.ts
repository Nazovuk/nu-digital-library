import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { lookupBookByIsbn } from '../src/lib/services/books/provider';
import { isValidLibraryCoverUrl } from '../src/lib/services/bookshelf/cover-gate';
import { normalizeCoverUrl, isAllowedCoverUrl } from '../src/lib/services/books/ssrf-guard';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function traceForensics() {
  console.log('=== PHASE 2 & 3 FORENSIC COVER TRACE ===');

  // 1. Resolver candidate
  const candidates = await lookupBookByIsbn('9786055029272');
  console.log('1. Resolver Candidate Count:', candidates.length);
  const cand = candidates[0];
  console.log('1. Resolver candidate coverUrl:', cand?.coverUrl);
  console.log('   Resolver candidate title:', cand?.title);
  console.log('   Resolver candidate authors:', cand?.authors);
  console.log('   Resolver candidate provider:', cand?.provider);

  // 2. Production DB books rows for ISBN 9786055029272
  const { data: books, error: booksErr } = await supabase
    .from('books')
    .select('id, title, primary_isbn, publisher, publication_year, cover_url, work_id, created_at')
    .eq('primary_isbn', '9786055029272');

  console.log('2. Production DB books rows for 9786055029272:', JSON.stringify(books, null, 2), booksErr);

  // 3. Check all user_library_entries referencing these books or works
  if (books && books.length > 0) {
    for (const b of books) {
      console.log(`   Book ID: ${b.id}, Cover in DB: "${b.cover_url}", Work ID: ${b.work_id}`);
      
      const { data: entries } = await supabase
        .from('user_library_entries')
        .select('id, user_id, work_id, book_id, preferred_edition_id, status, added_at')
        .or(`book_id.eq.${b.id},work_id.eq.${b.work_id},preferred_edition_id.eq.${b.id}`);
      
      console.log(`   User Library Entries for book ${b.id}:`, JSON.stringify(entries, null, 2));

      // Also check work details
      const { data: work } = await supabase
        .from('works')
        .select('id, canonical_title, normalized_canonical_title')
        .eq('id', b.work_id)
        .single();
      console.log(`   Work for book ${b.id}:`, JSON.stringify(work));
    }
  }

  // 4. Check all works with title İnsan Sonrası
  const { data: works } = await supabase
    .from('works')
    .select('id, canonical_title, normalized_canonical_title')
    .ilike('canonical_title', '%İnsan Sonrası%');
  console.log('4. All Works matching İnsan Sonrası:', JSON.stringify(works, null, 2));

  if (works) {
    for (const w of works) {
      const { data: workBooks } = await supabase
        .from('books')
        .select('id, title, primary_isbn, cover_url, publisher, publication_year')
        .eq('work_id', w.id);
      console.log(`   Work ${w.id} (${w.canonical_title}) has books:`, JSON.stringify(workBooks, null, 2));

      const { data: workEntries } = await supabase
        .from('user_library_entries')
        .select('id, user_id, work_id, book_id, preferred_edition_id, status')
        .eq('work_id', w.id);
      console.log(`   Work ${w.id} has library entries:`, JSON.stringify(workEntries, null, 2));
    }
  }
}

traceForensics().catch(console.error);
