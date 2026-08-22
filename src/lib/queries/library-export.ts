import { createServerClient } from '@/lib/supabase/server';
import {
  createLibraryExportDocument,
  type LibraryExportDocument,
  type LibraryExportSourceBook,
  type PortableLibraryNote,
  type PortableLibraryQuote,
} from '@/lib/export/library-export';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];
type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

type EntryRow = {
  id: string;
  work_id: string;
  status: BookStatus;
  added_at: string;
  started_at: string | null;
  read_at: string | null;
  rating: number | null;
  is_shared: boolean;
  preferred_edition: {
    id: string;
    title: string;
    subtitle: string | null;
    description: string | null;
    cover_url: string | null;
    publisher: string | null;
    publication_year: number | null;
    language: string | null;
    primary_isbn: string | null;
  } | null;
  work: { canonical_title: string } | null;
};

type WorkAuthorRow = { work_id: string; author_order: number; author: { name: string } };
type CategoryRow = { entry_id: string; category: { name: string } };
type GenreRow = { work_id: string; genre: { name: string } };
type IdentifierRow = { edition_id: string; identifier_type: string; identifier_value: string };
type NoteRow = { entry_id: string; body: string; created_at: string; updated_at: string };
type QuoteRow = { entry_id: string; quote_text: string; location: string | null; created_at: string; updated_at: string };

function pushMapValue<T>(map: Map<string, T[]>, key: string, value: T) {
  const values = map.get(key) || [];
  values.push(value);
  map.set(key, values);
}

function throwOnError(results: Array<{ error: { code?: string } | null }>) {
  if (results.some((result) => result.error)) throw new Error('library_export_query_failed');
}

function isbnValues(primaryIsbn: string | null, identifiers: IdentifierRow[]) {
  const cleanPrimary = primaryIsbn?.replace(/[\s-]/g, '') || null;
  let isbn13 = cleanPrimary?.length === 13 ? cleanPrimary : null;
  let isbn10 = cleanPrimary?.length === 10 ? cleanPrimary : null;
  for (const identifier of identifiers) {
    const value = identifier.identifier_value.replace(/[\s-]/g, '');
    if (identifier.identifier_type.toLowerCase() === 'isbn_13' && value.length === 13) isbn13 = value;
    if (identifier.identifier_type.toLowerCase() === 'isbn_10' && value.length === 10) isbn10 = value;
  }
  return { isbn13, isbn10 };
}

export async function loadOwnerLibraryExport(
  userId: string,
  exportedAt: string,
  client?: ServerSupabaseClient
): Promise<LibraryExportDocument> {
  const supabase = client || await createServerClient();
  const entriesResult = await supabase
    .from('user_library_entries')
    .select(`
      id,
      work_id,
      status,
      added_at,
      started_at,
      read_at,
      rating,
      is_shared,
      preferred_edition:books!user_library_entries_preferred_edition_id_fkey (
        id,
        title,
        subtitle,
        description,
        cover_url,
        publisher,
        publication_year,
        language,
        primary_isbn
      ),
      work:works!inner (canonical_title)
    `)
    .eq('user_id', userId)
    .order('added_at', { ascending: false })
    .order('id', { ascending: true });

  if (entriesResult.error || !entriesResult.data) throw new Error('library_export_query_failed');
  const entries = entriesResult.data as unknown as EntryRow[];
  if (entries.length === 0) return createLibraryExportDocument([], exportedAt);

  const entryIds = entries.map((entry) => entry.id);
  const workIds = [...new Set(entries.map((entry) => entry.work_id))];
  const editionIds = [...new Set(entries.map((entry) => entry.preferred_edition?.id).filter((id): id is string => Boolean(id)))];

  const [authorsResult, categoriesResult, genresResult, notesResult, quotesResult, identifiersResult] = await Promise.all([
    supabase.from('work_authors').select('work_id, author_order, author:authors!inner(name)').in('work_id', workIds).order('author_order', { ascending: true }),
    supabase.from('user_library_entry_categories').select('entry_id, category:library_categories!inner(name)').in('entry_id', entryIds),
    supabase.from('work_genres').select('work_id, genre:genres!inner(name)').in('work_id', workIds),
    supabase.from('library_notes').select('entry_id, body, created_at, updated_at').eq('user_id', userId).in('entry_id', entryIds).order('created_at', { ascending: true }).order('id', { ascending: true }),
    supabase.from('library_quotes').select('entry_id, quote_text, location, created_at, updated_at').eq('user_id', userId).in('entry_id', entryIds).order('created_at', { ascending: true }).order('id', { ascending: true }),
    editionIds.length > 0
      ? supabase.from('edition_identifiers').select('edition_id, identifier_type, identifier_value').in('edition_id', editionIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  throwOnError([authorsResult, categoriesResult, genresResult, notesResult, quotesResult, identifiersResult]);

  const authors = new Map<string, string[]>();
  const categories = new Map<string, string[]>();
  const genres = new Map<string, string[]>();
  const notes = new Map<string, PortableLibraryNote[]>();
  const quotes = new Map<string, PortableLibraryQuote[]>();
  const identifiers = new Map<string, IdentifierRow[]>();

  for (const row of (authorsResult.data || []) as unknown as WorkAuthorRow[]) pushMapValue(authors, row.work_id, row.author.name);
  for (const row of (categoriesResult.data || []) as unknown as CategoryRow[]) pushMapValue(categories, row.entry_id, row.category.name);
  for (const row of (genresResult.data || []) as unknown as GenreRow[]) pushMapValue(genres, row.work_id, row.genre.name);
  for (const row of (notesResult.data || []) as NoteRow[]) pushMapValue(notes, row.entry_id, { body: row.body, createdAt: row.created_at, updatedAt: row.updated_at });
  for (const row of (quotesResult.data || []) as QuoteRow[]) pushMapValue(quotes, row.entry_id, { text: row.quote_text, location: row.location, createdAt: row.created_at, updatedAt: row.updated_at });
  for (const row of (identifiersResult.data || []) as IdentifierRow[]) pushMapValue(identifiers, row.edition_id, row);

  const books: LibraryExportSourceBook[] = entries.map((entry) => {
    const edition = entry.preferred_edition;
    const isbn = isbnValues(edition?.primary_isbn || null, edition ? identifiers.get(edition.id) || [] : []);
    return {
      title: edition?.title || entry.work?.canonical_title || '',
      subtitle: edition?.subtitle || null,
      authors: authors.get(entry.work_id) || [],
      edition: {
        ...isbn,
        publisher: edition?.publisher || null,
        publicationYear: edition?.publication_year ?? null,
        language: edition?.language || null,
        description: edition?.description || null,
        coverUrl: edition?.cover_url || null,
      },
      status: entry.status,
      addedAt: entry.added_at,
      startedAt: entry.started_at,
      readAt: entry.read_at,
      rating: entry.rating,
      categories: categories.get(entry.id) || [],
      genres: genres.get(entry.work_id) || [],
      isShared: entry.is_shared,
      notes: notes.get(entry.id) || [],
      quotes: quotes.get(entry.id) || [],
    };
  });

  return createLibraryExportDocument(books, exportedAt);
}
