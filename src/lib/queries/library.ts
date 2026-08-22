import { createServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';

type BookStatus = Database['public']['Enums']['book_status'];

export type LibraryCategory = {
  id: string;
  name: string;
  normalized_name: string;
};

export type LibraryCategoryWithCount = LibraryCategory & {
  usage_count: number;
};

export type Genre = {
  id: string;
  name: string;
  normalized_name: string;
};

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
  started_at: string | null;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  share_token: string;
  is_shared: boolean;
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
  categories?: LibraryCategory[];
  genres?: Genre[];
  editions?: LinkedEdition[];
};

export type LibraryQueryParams = {
  status?: BookStatus | null;
  search?: string | null;
  sort?: 'added_at' | 'title' | 'author' | 'publication_year' | null;
  categoryId?: string | null;
  genreId?: string | null;
  includePrivateCategories?: boolean;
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
  started_at: string | null;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  share_token: string;
  is_shared: boolean;
  preferred_edition: LinkedEdition & { description: string | null } | null;
  work: {
    id: string;
    canonical_title: string;
    normalized_canonical_title: string;
  } | null;
}

interface RawCategoryLinkRow {
  entry_id: string;
  category: LibraryCategory;
}

interface RawGenreLinkRow {
  work_id: string;
  genre: Genre;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

export function applyLibraryOrganizationFilters(
  entries: LibraryEntryWithBook[],
  categoryId?: string | null,
  genreId?: string | null
) {
  return entries.filter((entry) => {
    const categoryMatches = !categoryId || entry.categories?.some((category) => category.id === categoryId);
    const genreMatches = !genreId || entry.genres?.some((genre) => genre.id === genreId);
    return Boolean(categoryMatches && genreMatches);
  });
}

async function loadEntryOrganization(
  supabase: ServerSupabaseClient,
  entryIds: string[],
  workIds: string[],
  includePrivateCategories: boolean
) {
  const categoryMap = new Map<string, LibraryCategory[]>();
  const genreMap = new Map<string, Genre[]>();

  if (includePrivateCategories && entryIds.length > 0) {
    const { data, error } = await supabase
      .from('user_library_entry_categories')
      .select('entry_id, category:library_categories!inner(id, name, normalized_name)')
      .in('entry_id', entryIds);

    if (error) throw new Error(`Category query failed (${error.code || 'unknown'})`);
    for (const link of (data || []) as unknown as RawCategoryLinkRow[]) {
      const current = categoryMap.get(link.entry_id) || [];
      current.push(link.category);
      categoryMap.set(link.entry_id, current);
    }
  }

  if (workIds.length > 0) {
    const { data, error } = await supabase
      .from('work_genres')
      .select('work_id, genre:genres!inner(id, name, normalized_name)')
      .in('work_id', workIds);

    if (error) throw new Error(`Genre query failed (${error.code || 'unknown'})`);
    for (const link of (data || []) as unknown as RawGenreLinkRow[]) {
      const current = genreMap.get(link.work_id) || [];
      current.push(link.genre);
      genreMap.set(link.work_id, current);
    }
  }

  for (const values of categoryMap.values()) values.sort((a, b) => a.name.localeCompare(b.name));
  for (const values of genreMap.values()) values.sort((a, b) => a.name.localeCompare(b.name));

  return { categoryMap, genreMap };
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
      started_at,
      read_at,
      added_at,
      updated_at,
      share_token,
      is_shared,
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

  query = query.order('added_at', { ascending: false });

  const { data: entries, error } = await query;

  if (error) {
    console.error('Library query error:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error(`Library query failed (${error.code || 'unknown'})`);
  }

  if (!entries) {
    console.error('Library query error: query returned no data without an error');
    throw new Error('Library query failed (empty response)');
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

  const { categoryMap, genreMap } = await loadEntryOrganization(
    supabase,
    typedEntries.map((entry) => entry.id),
    workIds,
    params.includePrivateCategories === true
  );

  let result: LibraryEntryWithBook[] = typedEntries.map((entry) => {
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
      started_at: entry.started_at,
      read_at: entry.read_at,
      added_at: entry.added_at,
      updated_at: entry.updated_at,
      share_token: entry.share_token,
      is_shared: entry.is_shared,
      book: prefEd,
      authors: authorMap.get(entry.work_id) || [],
      categories: categoryMap.get(entry.id) || [],
      genres: genreMap.get(entry.work_id) || [],
    };
  });

  result = applyLibraryOrganizationFilters(result, params.categoryId, params.genreId);

  if (params.search && params.search.trim()) {
    const searchResult = filterAndRankLibraryEntries(result, params.search, (e) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors.map((a) => a.name),
      publisher: e.book.publisher,
      isbn: e.book.primary_isbn,
      categories: e.categories?.map((category) => category.name),
      genres: e.genres?.map((genre) => genre.name),
    }));
    result = searchResult.matches;
  }

  if (params.sort === 'title') {
    result.sort((a, b) => {
      const titleA = a.book.title || '';
      const titleB = b.book.title || '';
      return titleA.localeCompare(titleB, 'tr-TR', { sensitivity: 'base', numeric: true });
    });
  } else if (params.sort === 'author') {
    result.sort((a, b) => {
      const authorA = a.authors[0]?.name || '';
      const authorB = b.authors[0]?.name || '';
      return authorA.localeCompare(authorB, 'tr-TR', { sensitivity: 'base', numeric: true });
    });
  } else if (params.sort === 'publication_year') {
    result.sort((a, b) => {
      const yearA = a.book.publication_year ?? -Infinity;
      const yearB = b.book.publication_year ?? -Infinity;
      return yearB - yearA;
    });
  }

  return result;
}

export async function getLibraryEntryDetail(
  id: string,
  userId: string,
  includePrivateCategories = true
): Promise<LibraryEntryWithBook | null> {
  const supabase = await createServerClient();

  const selectQuery = `
    id,
    work_id,
    status,
    started_at,
    read_at,
    added_at,
    updated_at,
    share_token,
    is_shared,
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

  const { categoryMap, genreMap } = await loadEntryOrganization(
    supabase,
    [entry.id],
    [workId],
    includePrivateCategories
  );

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

  const { data: rawLinkedEditions } = await supabase
    .from('books')
    .select('id, title, subtitle, cover_url, publication_year, language, publisher, primary_isbn')
    .eq('work_id', workId);

  // Deduplicate linked editions and remove current preferred edition
  const distinctEditions: LinkedEdition[] = [];
  const seenKeys = new Set<string>();

  // Add preferred edition key to seenKeys so it is excluded from linked editions
  const prefKey = prefEd.primary_isbn
    ? `isbn_${prefEd.primary_isbn}`
    : `comp_${(prefEd.title || '').trim().toLowerCase()}_${(prefEd.publisher || '').trim().toLowerCase()}_${prefEd.publication_year || ''}_${(prefEd.language || '').trim().toLowerCase()}`;

  seenKeys.add(prefEd.id);
  seenKeys.add(prefKey);

  if (rawLinkedEditions) {
    for (const ed of rawLinkedEditions as LinkedEdition[]) {
      if (ed.id === prefEd.id) continue;

      const edKey = ed.primary_isbn
        ? `isbn_${ed.primary_isbn}`
        : `comp_${(ed.title || '').trim().toLowerCase()}_${(ed.publisher || '').trim().toLowerCase()}_${ed.publication_year || ''}_${(ed.language || '').trim().toLowerCase()}`;

      if (!seenKeys.has(edKey)) {
        seenKeys.add(edKey);
        // Only include if it has at least one meaningful metadata field or cover
        if (ed.primary_isbn || ed.publisher || ed.language || ed.cover_url || (ed.publication_year && ed.publication_year !== prefEd.publication_year)) {
          distinctEditions.push(ed);
        }
      }
    }
  }

  return {
    id: entry.id,
    work_id: entry.work_id,
    status: entry.status,
    started_at: entry.started_at,
    read_at: entry.read_at,
    added_at: entry.added_at,
    updated_at: entry.updated_at,
    share_token: entry.share_token,
    is_shared: entry.is_shared,
    book: prefEd,
    authors,
    categories: categoryMap.get(entry.id) || [],
    genres: genreMap.get(workId) || [],
    editions: distinctEditions,
  };
}

export async function getUserLibraryCategories(userId: string): Promise<LibraryCategoryWithCount[]> {
  const supabase = await createServerClient();
  const { data: categories, error } = await supabase
    .from('library_categories')
    .select('id, name, normalized_name')
    .eq('user_id', userId)
    .order('normalized_name', { ascending: true });

  if (error) throw new Error(`Category list query failed (${error.code || 'unknown'})`);
  if (!categories || categories.length === 0) return [];

  const categoryIds = categories.map((category) => category.id);
  const { data: assignments, error: assignmentError } = await supabase
    .from('user_library_entry_categories')
    .select('category_id')
    .in('category_id', categoryIds);

  if (assignmentError) throw new Error(`Category usage query failed (${assignmentError.code || 'unknown'})`);
  const usage = new Map<string, number>();
  for (const assignment of assignments || []) {
    usage.set(assignment.category_id, (usage.get(assignment.category_id) || 0) + 1);
  }

  return categories.map((category) => ({ ...category, usage_count: usage.get(category.id) || 0 }));
}

export async function getUserLibraryGenres(userId: string): Promise<Genre[]> {
  const supabase = await createServerClient();
  const { data: entries, error: entryError } = await supabase
    .from('user_library_entries')
    .select('work_id')
    .eq('user_id', userId);

  if (entryError) throw new Error(`Library genre scope failed (${entryError.code || 'unknown'})`);
  const workIds = [...new Set((entries || []).map((entry) => entry.work_id).filter(Boolean))];
  if (workIds.length === 0) return [];

  const { data, error } = await supabase
    .from('work_genres')
    .select('genre:genres!inner(id, name, normalized_name)')
    .in('work_id', workIds);

  if (error) throw new Error(`Library genre query failed (${error.code || 'unknown'})`);
  const uniqueGenres = new Map<string, Genre>();
  for (const row of (data || []) as unknown as Array<{ genre: Genre }>) {
    uniqueGenres.set(row.genre.id, row.genre);
  }
  return [...uniqueGenres.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export type PublicOwnerProfile = {
  id: string;
  username: string | null;
  public_slug: string | null;
  full_name: string | null;
  avatar_url: string | null;
  is_public: boolean;
};

export type PublicLibraryResult = {
  owner: PublicOwnerProfile;
  entries: LibraryEntryWithBook[];
} | null;

export async function getPublicLibraryBySlug(
  identifier: string,
  params: LibraryQueryParams = {}
): Promise<PublicLibraryResult> {
  const supabase = await createServerClient();

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

  let profileQuery = supabase.from('profiles').select('id, username, public_slug, full_name, avatar_url, is_public');
  if (isUuid) {
    profileQuery = profileQuery.or(`id.eq.${identifier},public_slug.eq.${identifier}`);
  } else {
    profileQuery = profileQuery.or(`username.eq.${identifier},public_slug.eq.${identifier}`);
  }

  const { data: profile } = await profileQuery.maybeSingle();
  if (!profile) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user?.id === profile.id;

  if (!profile.is_public && !isOwner) {
    return {
      owner: profile,
      entries: [],
    };
  }

  const entries = await getUserLibraryEntries(profile.id, params);

  return {
    owner: profile,
    entries,
  };
}

export type PublicBookDetailResult = {
  entry: LibraryEntryWithBook;
  owner: PublicOwnerProfile;
} | null;

export async function getPublicSharedBookDetail(
  tokenOrId: string
): Promise<PublicBookDetailResult> {
  const supabase = await createServerClient();

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tokenOrId);
  if (!isUuid) return null;

  // Query entry by share_token OR id
  let { data: entryRow } = await supabase
    .from('user_library_entries')
    .select('id, user_id, share_token, is_shared')
    .eq('share_token', tokenOrId)
    .maybeSingle();

  if (!entryRow) {
    const { data: idEntry } = await supabase
      .from('user_library_entries')
      .select('id, user_id, share_token, is_shared')
      .eq('id', tokenOrId)
      .maybeSingle();
    entryRow = idEntry;
  }

  if (!entryRow) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, public_slug, full_name, avatar_url, is_public')
    .eq('id', entryRow.user_id)
    .maybeSingle();

  if (!profile) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isOwner = user?.id === profile.id;

  // SECURITY MANDATE: Public book view is allowed ONLY IF:
  // 1. Caller is owner
  // 2. Profile is public (is_public = true)
  // 3. Book is explicitly shared (is_shared = true)
  if (!isOwner && !profile.is_public && !entryRow.is_shared) {
    return null; // DENIED: Private unshared book
  }

  const entry = await getLibraryEntryDetail(entryRow.id, profile.id, false);
  if (!entry) return null;

  return {
    entry,
    owner: profile,
  };
}
