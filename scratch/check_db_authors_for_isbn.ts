import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log('=== AUDITING PRODUCTION DB FOR ISBN 9786055029272 & İnsan Sonrası ===');
  
  // 1. Books with primary_isbn = 9786055029272
  const { data: booksByIsbn, error: booksErr } = await supabase
    .from('books')
    .select('id, title, primary_isbn, publisher, publication_year, cover_url, work_id, created_at')
    .eq('primary_isbn', '9786055029272');

  console.log('Books with primary_isbn = 9786055029272:', booksByIsbn, booksErr);

  // 2. Books with title containing İnsan Sonrası
  const { data: booksByTitle } = await supabase
    .from('books')
    .select('id, title, primary_isbn, publisher, publication_year, cover_url, work_id, created_at')
    .ilike('title', '%İnsan Sonrası%');

  console.log('Books with title ilike %İnsan Sonrası%:', booksByTitle);

  // 3. Works with title ilike %İnsan Sonrası%
  const { data: works } = await supabase
    .from('works')
    .select('id, canonical_title, normalized_canonical_title, created_at')
    .ilike('canonical_title', '%İnsan Sonrası%');

  console.log('Works with canonical_title ilike %İnsan Sonrası%:', works);

  if (works && works.length > 0) {
    for (const w of works) {
      const { data: workAuthors } = await supabase
        .from('work_authors')
        .select('work_id, author_id, author:authors(id, name)')
        .eq('work_id', w.id);
      console.log(`Work ${w.id} (${w.canonical_title}) authors:`, JSON.stringify(workAuthors));

      const { data: userEntries } = await supabase
        .from('user_library_entries')
        .select('id, user_id, work_id, book_id, preferred_edition_id, status, added_at')
        .eq('work_id', w.id);
      console.log(`Work ${w.id} user library entries:`, JSON.stringify(userEntries));
    }
  }
}

main().catch(console.error);
