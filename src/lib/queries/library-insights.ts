import { createServerClient } from '@/lib/supabase/server';
import { aggregateLibraryInsights, type LibraryInsights } from '@/lib/utils/library-insights';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface InsightEntryRow {
  id: string;
  work_id: string;
  status: BookStatus;
  added_at: string;
  rating: number | null;
}

export async function getLibraryInsights(userId: string): Promise<LibraryInsights> {
  const supabase = await createServerClient();
  const { data: entryRows, error: entriesError } = await supabase
    .from('user_library_entries')
    .select('id, work_id, status, added_at, rating')
    .eq('user_id', userId)
    .order('added_at', { ascending: true });

  if (entriesError) throw new Error(`Library insights entries query failed (${entriesError.code || 'unknown'})`);

  const entries = (entryRows ?? []) as InsightEntryRow[];
  if (entries.length === 0) return aggregateLibraryInsights([]);

  const entryIds = entries.map((entry) => entry.id);
  const workIds = [...new Set(entries.map((entry) => entry.work_id))];
  const [{ data: categoryLinks, error: categoryLinksError }, { data: genreLinks, error: genreLinksError }] = await Promise.all([
    supabase.from('user_library_entry_categories').select('entry_id, category_id').in('entry_id', entryIds),
    supabase.from('work_genres').select('work_id, genre_id').in('work_id', workIds),
  ]);

  if (categoryLinksError) throw new Error(`Library insights category links query failed (${categoryLinksError.code || 'unknown'})`);
  if (genreLinksError) throw new Error(`Library insights genre links query failed (${genreLinksError.code || 'unknown'})`);

  const categoryIds = [...new Set((categoryLinks ?? []).map((link) => link.category_id))];
  const genreIds = [...new Set((genreLinks ?? []).map((link) => link.genre_id))];
  const [{ data: categories, error: categoriesError }, { data: genres, error: genresError }] = await Promise.all([
    categoryIds.length > 0
      ? supabase.from('library_categories').select('id, name').eq('user_id', userId).in('id', categoryIds)
      : Promise.resolve({ data: [], error: null }),
    genreIds.length > 0
      ? supabase.from('genres').select('id, name').in('id', genreIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (categoriesError) throw new Error(`Library insights categories query failed (${categoriesError.code || 'unknown'})`);
  if (genresError) throw new Error(`Library insights genres query failed (${genresError.code || 'unknown'})`);

  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const genreNames = new Map((genres ?? []).map((genre) => [genre.id, genre.name]));
  const categoriesByEntry = new Map<string, string[]>();
  for (const link of categoryLinks ?? []) {
    const name = categoryNames.get(link.category_id);
    if (name) categoriesByEntry.set(link.entry_id, [...(categoriesByEntry.get(link.entry_id) ?? []), name]);
  }
  const genresByWork = new Map<string, string[]>();
  for (const link of genreLinks ?? []) {
    const name = genreNames.get(link.genre_id);
    if (name) genresByWork.set(link.work_id, [...(genresByWork.get(link.work_id) ?? []), name]);
  }

  return aggregateLibraryInsights(entries, categoriesByEntry, genresByWork);
}
