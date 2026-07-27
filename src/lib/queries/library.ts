import { createServerClient } from '@/lib/supabase/server';
import { normalizeForSearch } from '@/lib/utils/title-normalization';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

export type LibraryEntryWithBook = {
  id: string;
  status: BookStatus;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  book: {
    id: string;
    title: string;
    subtitle: string | null;
    description: string | null;
    cover_url: string | null;
    publication_year: number | null;
    language: string | null;
    publisher: string | null;
    primary_isbn: string | null;
  };
  authors: { id: string; name: string }[];
};

export type LibraryQueryParams = {
  status?: BookStatus | null;
  search?: string | null;
  sort?: 'added_at' | 'title' | 'author' | 'publication_year' | null;
};

interface BookRow {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  cover_url: string | null;
  publication_year: number | null;
  language: string | null;
  publisher: string | null;
  primary_isbn: string | null;
}

interface RawEntryRow {
  id: string;
  status: BookStatus;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  book: BookRow;
}

interface BookAuthorJoinRow {
  book_id: string;
  author_order: number;
  author: {
    id: string;
    name: string;
  };
}

export async function getUserLibraryEntries(
  userId: string,
  params: LibraryQueryParams = {}
): Promise<LibraryEntryWithBook[]> {
  const supabase = await createServerClient();

  let query = supabase
    .from('user_library_entries')
    .select(`
      id,
      status,
      read_at,
      added_at,
      updated_at,
      book:books!inner (
        id,
        title,
        subtitle,
        description,
        cover_url,
        publication_year,
        language,
        publisher,
        primary_isbn
      )
    `)
    .eq('user_id', userId);

  if (params.status) {
    query = query.eq('status', params.status);
  }

  if (params.search && params.search.trim()) {
    query = query.ilike('books.title', `%${params.search.trim()}%`);
  }

  switch (params.sort) {
    case 'title':
      query = query.order('title', { referencedTable: 'books', ascending: true });
      break;
    case 'publication_year':
      query = query.order('publication_year', { referencedTable: 'books', ascending: false, nullsFirst: false });
      break;
    case 'added_at':
    default:
      query = query.order('added_at', { ascending: false });
      break;
  }

  const { data: entries, error } = await query;

  if (error || !entries) {
    console.error('Library query error:', error?.message);
    return [];
  }

  const rawEntries = entries as unknown as RawEntryRow[];
  const bookIds = rawEntries.map((e) => e.book.id);
  if (bookIds.length === 0) return [];

  const { data: bookAuthors } = await supabase
    .from('book_authors')
    .select(`
      book_id,
      author_order,
      author:authors!inner (
        id,
        name
      )
    `)
    .in('book_id', bookIds)
    .order('author_order', { ascending: true });

  const authorMap = new Map<string, { id: string; name: string }[]>();
  if (bookAuthors) {
    const typedBookAuthors = bookAuthors as unknown as BookAuthorJoinRow[];
    for (const ba of typedBookAuthors) {
      const existing = authorMap.get(ba.book_id) || [];
      existing.push({ id: ba.author.id, name: ba.author.name });
      authorMap.set(ba.book_id, existing);
    }
  }

  let result: LibraryEntryWithBook[] = rawEntries.map((entry) => ({
    id: entry.id,
    status: entry.status,
    read_at: entry.read_at,
    added_at: entry.added_at,
    updated_at: entry.updated_at,
    book: entry.book,
    authors: authorMap.get(entry.book.id) || [],
  }));

  if (params.search && params.search.trim()) {
    const normQuery = normalizeForSearch(params.search.trim());
    const allEntries = await getUserLibraryEntriesUnfiltered(userId, params.status);
    result = allEntries.filter((e) => {
      const normTitle = normalizeForSearch(e.book.title);
      const normSubtitle = normalizeForSearch(e.book.subtitle);
      const authorMatch = e.authors.some((a) => normalizeForSearch(a.name).includes(normQuery));
      return normTitle.includes(normQuery) || normSubtitle.includes(normQuery) || authorMatch;
    });
  }

  if (params.sort === 'author') {
    result.sort((a, b) => {
      const authorA = a.authors[0]?.name || '';
      const authorB = b.authors[0]?.name || '';
      return authorA.localeCompare(authorB);
    });
  }

  return result;
}

async function getUserLibraryEntriesUnfiltered(
  userId: string,
  status?: BookStatus | null
): Promise<LibraryEntryWithBook[]> {
  const supabase = await createServerClient();

  let query = supabase
    .from('user_library_entries')
    .select(`
      id,
      status,
      read_at,
      added_at,
      updated_at,
      book:books!inner (
        id,
        title,
        subtitle,
        description,
        cover_url,
        publication_year,
        language,
        publisher,
        primary_isbn
      )
    `)
    .eq('user_id', userId)
    .order('added_at', { ascending: false });

  if (status) {
    query = query.eq('status', status);
  }

  const { data: entries } = await query;
  if (!entries || entries.length === 0) return [];

  const rawEntries = entries as unknown as RawEntryRow[];
  const bookIds = rawEntries.map((e) => e.book.id);

  const { data: bookAuthors } = await supabase
    .from('book_authors')
    .select(`
      book_id,
      author_order,
      author:authors!inner (
        id,
        name
      )
    `)
    .in('book_id', bookIds)
    .order('author_order', { ascending: true });

  const authorMap = new Map<string, { id: string; name: string }[]>();
  if (bookAuthors) {
    const typedBookAuthors = bookAuthors as unknown as BookAuthorJoinRow[];
    for (const ba of typedBookAuthors) {
      const existing = authorMap.get(ba.book_id) || [];
      existing.push({ id: ba.author.id, name: ba.author.name });
      authorMap.set(ba.book_id, existing);
    }
  }

  return rawEntries.map((entry) => ({
    id: entry.id,
    status: entry.status,
    read_at: entry.read_at,
    added_at: entry.added_at,
    updated_at: entry.updated_at,
    book: entry.book,
    authors: authorMap.get(entry.book.id) || [],
  }));
}

export async function getLibraryEntryDetail(
  entryId: string,
  userId: string
): Promise<LibraryEntryWithBook | null> {
  const supabase = await createServerClient();

  const { data: entry, error } = await supabase
    .from('user_library_entries')
    .select(`
      id,
      status,
      read_at,
      added_at,
      updated_at,
      book:books!inner (
        id,
        title,
        subtitle,
        description,
        cover_url,
        publication_year,
        language,
        publisher,
        primary_isbn
      )
    `)
    .eq('id', entryId)
    .eq('user_id', userId)
    .single();

  if (error || !entry) return null;

  const rawEntry = entry as unknown as RawEntryRow;
  const bookId = rawEntry.book.id;

  const { data: bookAuthors } = await supabase
    .from('book_authors')
    .select(`
      book_id,
      author_order,
      author:authors!inner (
        id,
        name
      )
    `)
    .eq('book_id', bookId)
    .order('author_order', { ascending: true });

  const typedBookAuthors = (bookAuthors || []) as unknown as BookAuthorJoinRow[];
  const authors = typedBookAuthors.map((ba) => ({
    id: ba.author.id,
    name: ba.author.name,
  }));

  return {
    id: rawEntry.id,
    status: rawEntry.status,
    read_at: rawEntry.read_at,
    added_at: rawEntry.added_at,
    updated_at: rawEntry.updated_at,
    book: rawEntry.book,
    authors,
  };
}
