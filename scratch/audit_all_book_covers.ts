import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkAllBookCovers() {
  console.log('=== AUDITING ALL BOOKS COVERS IN DB ===');
  const { data: books, error } = await supabase
    .from('books')
    .select('id, title, primary_isbn, cover_url, publisher, publication_year, created_at');

  console.log(`Total books in DB: ${books?.length}`);
  if (books) {
    for (const b of books) {
      if (b.cover_url?.includes('images.openlibrary.org') || !b.cover_url) {
        console.log(`[NEEDS REPAIR/BROKEN] ID: ${b.id} | ISBN: ${b.primary_isbn} | Title: "${b.title}" | Cover: "${b.cover_url}"`);
      } else {
        console.log(`[VALID/OK] ID: ${b.id} | ISBN: ${b.primary_isbn} | Title: "${b.title}" | Cover: "${b.cover_url}"`);
      }
    }
  }
}

checkAllBookCovers().catch(console.error);
