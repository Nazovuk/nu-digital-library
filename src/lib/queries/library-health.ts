import { createServerClient } from '@/lib/supabase/server';
import { analyzeLibraryHealth, type HealthEdition, type HealthEntry, type LibraryHealthFinding } from '@/lib/utils/library-health';

type HealthEntryRow = {
  id: string;
  work_id: string;
  preferred_edition_id: string | null;
  preferred_edition: HealthEdition | null;
  work: { id: string; canonical_title: string } | null;
};

type WorkAuthorRow = {
  work_id: string;
  author_order: number;
  author: { name: string };
};

type WorkGenreRow = {
  work_id: string;
  genre: { name: string };
};

export type LibraryHealthResult = {
  findings: LibraryHealthFinding[];
  scannedEntries: number;
};

export async function getLibraryHealth(userId: string): Promise<LibraryHealthResult> {
  const supabase = await createServerClient();
  const { data: entryRows, error: entryError } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      work_id,
      preferred_edition_id,
      preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
        id, title, subtitle, description, cover_url, publication_year, language, publisher, primary_isbn
      ),
      work:works!inner (id, canonical_title)
    `)
    .eq('user_id', userId);

  if (entryError) throw new Error(`Library health entry query failed (${entryError.code || 'unknown'})`);
  const typedRows = (entryRows || []) as unknown as HealthEntryRow[];
  if (typedRows.length === 0) return { findings: [], scannedEntries: 0 };

  const workIds = [...new Set(typedRows.map((row) => row.work_id))];
  const [authorsResult, editionsResult, genresResult] = await Promise.all([
    supabase
      .from('work_authors')
      .select('work_id, author_order, author:authors!inner(name)')
      .in('work_id', workIds)
      .order('author_order', { ascending: true }),
    supabase
      .from('books')
      .select('id, work_id, title, subtitle, description, cover_url, publication_year, language, publisher, primary_isbn')
      .in('work_id', workIds),
    supabase
      .from('work_genres')
      .select('work_id, genre:genres!inner(name)')
      .in('work_id', workIds),
  ]);

  if (authorsResult.error) throw new Error(`Library health author query failed (${authorsResult.error.code || 'unknown'})`);
  if (editionsResult.error) throw new Error(`Library health edition query failed (${editionsResult.error.code || 'unknown'})`);
  if (genresResult.error) throw new Error(`Library health genre query failed (${genresResult.error.code || 'unknown'})`);

  const authorMap = new Map<string, string[]>();
  for (const row of (authorsResult.data || []) as unknown as WorkAuthorRow[]) {
    authorMap.set(row.work_id, [...(authorMap.get(row.work_id) || []), row.author.name]);
  }
  const editionsByWork = new Map<string, HealthEdition[]>();
  for (const edition of (editionsResult.data || []) as unknown as (HealthEdition & { work_id: string })[]) {
    editionsByWork.set(edition.work_id, [...(editionsByWork.get(edition.work_id) || []), edition]);
  }
  const genresByWork = new Map<string, string[]>();
  for (const row of (genresResult.data || []) as unknown as WorkGenreRow[]) {
    genresByWork.set(row.work_id, [...(genresByWork.get(row.work_id) || []), row.genre.name]);
  }

  const entries: HealthEntry[] = typedRows.map((row) => ({
    entryId: row.id,
    workId: row.work_id,
    title: row.preferred_edition?.title || row.work?.canonical_title || 'Untitled',
    authors: authorMap.get(row.work_id) || [],
    preferredEditionId: row.preferred_edition_id,
    preferredEdition: row.preferred_edition,
    editions: editionsByWork.get(row.work_id) || [],
    hasGenre: (genresByWork.get(row.work_id) || []).length > 0,
  }));

  return { findings: analyzeLibraryHealth(entries), scannedEntries: entries.length };
}
