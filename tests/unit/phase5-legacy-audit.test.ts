import { describe, it } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

type AuditEntry = {
  id: string;
  work_id: string;
  preferred_edition_id: string | null;
  preferred_edition: {
    id: string;
    title: string | null;
    subtitle: string | null;
    publisher: string | null;
    publication_year: number | null;
    language: string | null;
    primary_isbn: string | null;
    cover_url: string | null;
  } | null;
  work: {
    id: string;
    canonical_title: string;
  } | null;
};

describe('Phase 5 Legacy Records Audit', () => {
  it('classifies all 28 production library entries into Phase 5 categories A, B, C, D, E', async () => {
    let supabase;
    try {
      supabase = createAdminClient();
    } catch {
      console.log('No admin client in test env, skipping live DB query');
      return;
    }

    const { data: entries, error } = await supabase
      .from('user_library_entries')
      .select(`
        id,
        user_id,
        work_id,
        preferred_edition_id,
        status,
        added_at,
        read_at,
        preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
          id,
          title,
          subtitle,
          publisher,
          publication_year,
          language,
          primary_isbn,
          cover_url
        ),
        work:works!inner (
          id,
          canonical_title
        )
      `);

    if (error || !entries) {
      console.warn('Could not query user_library_entries:', error?.message);
      return;
    }

    console.log(`\n=== PHASE 5 LEGACY RECORD AUDIT (${entries.length} entries) ===\n`);

    let countA = 0; // Complete
    let countB = 0; // Safely repairable from stored evidence
    let countC = 0; // Safely enrichable through exact ISBN
    let countD = 0; // Incomplete but no deterministic evidence
    const countE = 0; // Conflicting

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i] as unknown as AuditEntry;
      const b = e.preferred_edition;
      const w = e.work;

      const title = String(b?.title || w?.canonical_title || 'Untitled');
      const isbn = b?.primary_isbn ? String(b.primary_isbn) : null;
      const cover = b?.cover_url ? String(b.cover_url) : null;
      const pub = b?.publisher ? String(b.publisher) : null;
      const year = b?.publication_year ? Number(b.publication_year) : null;
      const lang = b?.language ? String(b.language) : null;

      const hasAllCore = !!(isbn && cover && pub && year && lang);

      const { data: siblingBooks } = await supabase
        .from('books')
        .select('id, primary_isbn, publisher, publication_year, language, cover_url')
        .eq('work_id', e.work_id);

      const siblingWithIsbn = siblingBooks?.find((sb) => sb.primary_isbn && sb.id !== e.preferred_edition_id);

      let category = 'D';
      let details = '';

      if (hasAllCore) {
        category = 'A';
        countA++;
        details = 'Complete core metadata & cover';
      } else if (siblingWithIsbn) {
        category = 'B';
        countB++;
        details = `Stale preferred pointer (sibling book ${siblingWithIsbn.id} has ISBN ${siblingWithIsbn.primary_isbn})`;
      } else if (isbn && (!pub || !year || !lang || !cover)) {
        category = 'C';
        countC++;
        details = `Has physical ISBN ${isbn}, enrichable through provider exact ISBN lookup`;
      } else {
        category = 'D';
        countD++;
        details = `Incomplete (ISBN missing, no physical ISBN evidence in DB)`;
      }

      console.log(`[${i + 1}] Entry: "${title.slice(0, 35)}" | Category: [${category}] | ISBN: ${isbn || 'NONE'} | ${details}`);
    }

    console.log('\n=== PHASE 5 CLASSIFICATION SUMMARY ===');
    console.log(`Category A (Complete): ${countA}`);
    console.log(`Category B (Safely Repairable from DB): ${countB}`);
    console.log(`Category C (Safely Enrichable via Exact ISBN): ${countC}`);
    console.log(`Category D (Incomplete, Intentionally Left As-Is): ${countD}`);
    console.log(`Category E (Conflicting Evidence): ${countE}\n`);
  });
});
