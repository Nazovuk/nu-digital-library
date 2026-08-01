import { createServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

export type LinkedEdition = {
  id: string;
  title: string;
  subtitle: string | null;
  cover_url: string | null;
  publication_year: number | null;
  language: string | null;
  publisher: string | null;
  primary_isbn: string | null;
};

export type LibraryEntryWithBook = {
  id: string;
  work_id: string;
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
  editions?: LinkedEdition[];
};

export type LibraryQueryParams = {
  status?: BookStatus | null;
  search?: string | null;
  sort?: 'added_at' | 'title' | 'author' | 'publication_year' | null;
};

interface RawWorkAuthorRow {
  work_id: string;
  author_order: number;
  author: {
    id: string;
    name: string;
  };
}

interface RawEntryJoinRow {
  id: string;
  work_id: string;
  status: BookStatus;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  preferred_edition: LinkedEdition & { description: string | null } | null;
  work: {
    id: string;
    canonical_title: string;
    normalized_canonical_title: string;
  } | null;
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
    .eq('user_id', userId);

  if (params.status) {
    query = query.eq('status', params.status);
  }

  if (params.search && params.search.trim()) {
    const searchLower = params.search.trim().toLowerCase();
    query = query.or(`canonical_title.ilike.%${searchLower}%,title.ilike.%${searchLower}%`, { foreignTable: 'work' });
  }

  switch (params.sort) {
    case 'title':
      query = query.order('canonical_title', { referencedTable: 'work', ascending: true });
      break;
    case 'publication_year':
      query = query.order('publication_year', { referencedTable: 'preferred_edition', ascending: false, nullsFirst: false });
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

  const typedEntries = entries as unknown as RawEntryJoinRow[];
  const workIds = typedEntries.map((e) => e.work_id).filter(Boolean);
  if (workIds.length === 0) return [];

  const { data: workAuthors } = await supabase
    .from('work_authors')
    .select(`
      work_id,
      author_order,
      author:authors!inner (
        id,
        name
      )
    `)
    .in('work_id', workIds)
    .order('author_order', { ascending: true });

  const authorMap = new Map<string, { id: string; name: string }[]>();
  if (workAuthors) {
    for (const wa of workAuthors as unknown as RawWorkAuthorRow[]) {
      const existing = authorMap.get(wa.work_id) || [];
      existing.push({ id: wa.author.id, name: wa.author.name });
      authorMap.set(wa.work_id, existing);
    }
  }

  const result: LibraryEntryWithBook[] = typedEntries.map((entry) => {
    const prefEd = entry.preferred_edition || {
      id: entry.id,
      title: entry.work?.canonical_title || 'Untitled',
      subtitle: null,
      description: null,
      cover_url: null,
      publication_year: null,
      language: null,
      publisher: null,
      primary_isbn: null,
    };

    return {
      id: entry.id,
      work_id: entry.work_id,
      status: entry.status,
      read_at: entry.read_at,
      added_at: entry.added_at,
      updated_at: entry.updated_at,
      book: prefEd,
      authors: authorMap.get(entry.work_id) || [],
    };
  });

  if (params.sort === 'author') {
    result.sort((a, b) => {
      const authorA = a.authors[0]?.name || '';
      const authorB = b.authors[0]?.name || '';
      return authorA.localeCompare(authorB);
    });
  }

  return result;
}

export async function getLibraryEntryDetail(
  id: string,
  userId: string
): Promise<LibraryEntryWithBook | null> {
  const supabase = await createServerClient();

  const selectQuery = `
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
  `;

  let { data: entryData } = await supabase
    .from('user_library_entries')
    .select(selectQuery)
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();

  if (!entryData) {
    const { data: workEntry } = await supabase
      .from('user_library_entries')
      .select(selectQuery)
      .eq('work_id', id)
      .eq('user_id', userId)
      .maybeSingle();
    entryData = workEntry;
  }

  if (!entryData) {
    const { data: bookRow } = await supabase.from('books').select('work_id').eq('id', id).maybeSingle();
    if (bookRow?.work_id) {
      const { data: legacyEntry } = await supabase
        .from('user_library_entries')
        .select(selectQuery)
        .eq('work_id', bookRow.work_id)
        .eq('user_id', userId)
        .maybeSingle();
      entryData = legacyEntry;
    }
  }

  if (!entryData) return null;

  const entry = entryData as unknown as RawEntryJoinRow;
  const workId = entry.work_id;

  const { data: workAuthors } = await supabase
    .from('work_authors')
    .select(`
      work_id,
      author_order,
      author:authors!inner (
        id,
        name
      )
    `)
    .eq('work_id', workId)
    .order('author_order', { ascending: true });

  const typedWorkAuthors = (workAuthors || []) as unknown as RawWorkAuthorRow[];
  const authors = typedWorkAuthors.map((wa) => ({
    id: wa.author.id,
    name: wa.author.name,
  }));

  const { data: linkedEditions } = await supabase
    .from('books')
    .select('id, title, subtitle, cover_url, publication_year, language, publisher, primary_isbn')
    .eq('work_id', workId);

  const prefEd = entry.preferred_edition || {
    id: entry.id,
    title: entry.work?.canonical_title || 'Untitled',
    subtitle: null,
    description: null,
    cover_url: null,
    publication_year: null,
    language: null,
    publisher: null,
    primary_isbn: null,
  };

  return {
    id: entry.id,
    work_id: entry.work_id,
    status: entry.status,
    read_at: entry.read_at,
    added_at: entry.added_at,
    updated_at: entry.updated_at,
    book: prefEd,
    authors,
    editions: (linkedEditions || []) as LinkedEdition[],
  };
}
