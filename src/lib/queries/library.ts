import { createServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import {
  applyLibraryStructuredFilters,
  type RatingFilter,
} from '@/lib/utils/library-discovery';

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

export type PersonalBookNote = {
  id: string;
  body: string;
  created_at: string;
  updated_at: string;
};

export type PersonalBookQuote = {
  id: string;
  quote_text: string;
  location: string | null;
  created_at: string;
  updated_at: string;
};

export type PersonalBookLayer = {
  rating: number | null;
  notes: PersonalBookNote[];
  quotes: PersonalBookQuote[];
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
  rating?: number | null;
  has_notes?: boolean;
  has_quotes?: boolean;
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
  rating?: RatingFilter | null;
  hasNotes?: boolean;
  hasQuotes?: boolean;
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
  rating: number | null;
  preferred_edition: LinkedEdition & { description: string | null } | null;
  work: {
    id: string;
    canonical_title: string;
    normalized_canonical_title: string;
  } | null;
}

interface PublicSafeEntryRow {
  id: string;
  user_id: string;
  work_id: string;
  status: BookStatus;
  started_at: string | null;
  read_at: string | null;
  added_at: string;
  updated_at: string;
  share_token: string;
  is_shared: boolean;
  book_id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  cover_url: string | null;
  publication_year: number | null;
  language: string | null;
  publisher: string | null;
  primary_isbn: string | null;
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

  const categoryPromise = includePrivateCategories && entryIds.length > 0
    ? supabase
      .from('user_library_entry_categories')
      .select('entry_id, category:library_categories!inner(id, name, normalized_name)')
      .in('entry_id', entryIds)
    : Promise.resolve({ data: [], error: null });
  const genrePromise = workIds.length > 0
    ? supabase
      .from('work_genres')
      .select('work_id, genre:genres!inner(id, name, normalized_name)')
      .in('work_id', workIds)
    : Promise.resolve({ data: [], error: null });

  const [categoryResult, genreResult] = await Promise.all([categoryPromise, genrePromise]);

  if (categoryResult.error) throw new Error(`Category query failed (${categoryResult.error.code || 'unknown'})`);
  for (const link of (categoryResult.data || []) as unknown as RawCategoryLinkRow[]) {
    const current = categoryMap.get(link.entry_id) || [];
    current.push(link.category);
    categoryMap.set(link.entry_id, current);
  }

  if (genreResult.error) throw new Error(`Genre query failed (${genreResult.error.code || 'unknown'})`);
  for (const link of (genreResult.data || []) as unknown as RawGenreLinkRow[]) {
    const current = genreMap.get(link.work_id) || [];
    current.push(link.genre);
    genreMap.set(link.work_id, current);
  }

  for (const values of categoryMap.values()) values.sort((a, b) => a.name.localeCompare(b.name));
  for (const values of genreMap.values()) values.sort((a, b) => a.name.localeCompare(b.name));

  return { categoryMap, genreMap };
}

async function loadPersonalDiscoveryExistence(
  supabase: ServerSupabaseClient,
  userId: string,
  entryIds: string[]
) {
  const noteEntryIds = new Set<string>();
  const quoteEntryIds = new Set<string>();
  if (entryIds.length === 0) return { noteEntryIds, quoteEntryIds };

  const [notesResult, quotesResult] = await Promise.all([
    supabase.from('library_notes').select('entry_id').eq('user_id', userId).in('entry_id', entryIds),
    supabase.from('library_quotes').select('entry_id').eq('user_id', userId).in('entry_id', entryIds),
  ]);

  if (notesResult.error) throw new Error(`Library note existence query failed (${notesResult.error.code || 'unknown'})`);
  if (quotesResult.error) throw new Error(`Library quote existence query failed (${quotesResult.error.code || 'unknown'})`);
  for (const row of notesResult.data || []) noteEntryIds.add(row.entry_id);
  for (const row of quotesResult.data || []) quoteEntryIds.add(row.entry_id);

  return { noteEntryIds, quoteEntryIds };
}

export type LibraryDiscoveryResult = {
  entries: LibraryEntryWithBook[];
  suggestion: string | null;
};

export async function getUserLibraryDiscovery(
  userId: string,
  params: LibraryQueryParams = {}
): Promise<LibraryDiscoveryResult> {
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
      rating,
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
  if (workIds.length === 0) return { entries: [], suggestion: null };

  const entryIds = typedEntries.map((entry) => entry.id);
  const workAuthorsPromise = supabase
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

  const [
    { data: workAuthors, error: workAuthorsError },
    { categoryMap, genreMap },
    { noteEntryIds, quoteEntryIds },
  ] = await Promise.all([
    workAuthorsPromise,
    loadEntryOrganization(supabase, entryIds, workIds, params.includePrivateCategories === true),
    loadPersonalDiscoveryExistence(supabase, userId, entryIds),
  ]);

  if (workAuthorsError) throw new Error(`Library author query failed (${workAuthorsError.code || 'unknown'})`);

  const authorMap = new Map<string, { id: string; name: string }[]>();
  if (workAuthors) {
    for (const wa of workAuthors as unknown as RawWorkAuthorRow[]) {
      const existing = authorMap.get(wa.work_id) || [];
      existing.push({ id: wa.author.id, name: wa.author.name });
      authorMap.set(wa.work_id, existing);
    }
  }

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
      rating: entry.rating,
      has_notes: noteEntryIds.has(entry.id),
      has_quotes: quoteEntryIds.has(entry.id),
      book: prefEd,
      authors: authorMap.get(entry.work_id) || [],
      categories: categoryMap.get(entry.id) || [],
      genres: genreMap.get(entry.work_id) || [],
    };
  });

  result = applyLibraryStructuredFilters(result, {
    categoryId: params.categoryId,
    genreId: params.genreId,
    rating: params.rating,
    hasNotes: params.hasNotes,
    hasQuotes: params.hasQuotes,
  });

  let suggestion: string | null = null;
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
    suggestion = searchResult.suggestion;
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

  return { entries: result, suggestion };
}

export async function getUserLibraryEntries(
  userId: string,
  params: LibraryQueryParams = {}
): Promise<LibraryEntryWithBook[]> {
  return (await getUserLibraryDiscovery(userId, params)).entries;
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

export async function getPersonalBookLayer(
  entryId: string,
  userId: string
): Promise<PersonalBookLayer | null> {
  const supabase = await createServerClient();
  const { data: entry, error: entryError } = await supabase
    .from('user_library_entries')
    .select('id, rating')
    .eq('id', entryId)
    .eq('user_id', userId)
    .maybeSingle();

  if (entryError) throw new Error(`Personal rating query failed (${entryError.code || 'unknown'})`);
  if (!entry) return null;

  const [notesResult, quotesResult] = await Promise.all([
    supabase
      .from('library_notes')
      .select('id, body, created_at, updated_at')
      .eq('entry_id', entry.id)
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('library_quotes')
      .select('id, quote_text, location, created_at, updated_at')
      .eq('entry_id', entry.id)
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (notesResult.error) throw new Error(`Personal notes query failed (${notesResult.error.code || 'unknown'})`);
  if (quotesResult.error) throw new Error(`Personal quotes query failed (${quotesResult.error.code || 'unknown'})`);

  return {
    rating: entry.rating,
    notes: notesResult.data || [],
    quotes: quotesResult.data || [],
  };
}

function applyPublicLibraryParams(
  entries: LibraryEntryWithBook[],
  params: LibraryQueryParams
): LibraryEntryWithBook[] {
  let result = entries;
  if (params.status) result = result.filter((entry) => entry.status === params.status);
  result = applyLibraryOrganizationFilters(result, null, params.genreId);

  if (params.search?.trim()) {
    result = filterAndRankLibraryEntries(result, params.search, (entry) => ({
      title: entry.book.title,
      subtitle: entry.book.subtitle,
      authors: entry.authors.map((author) => author.name),
      publisher: entry.book.publisher,
      isbn: entry.book.primary_isbn,
      genres: entry.genres?.map((genre) => genre.name),
    })).matches;
  }

  if (params.sort === 'title') {
    result.sort((a, b) => a.book.title.localeCompare(b.book.title, 'tr-TR', { sensitivity: 'base', numeric: true }));
  } else if (params.sort === 'author') {
    result.sort((a, b) => (a.authors[0]?.name || '').localeCompare(b.authors[0]?.name || '', 'tr-TR', { sensitivity: 'base', numeric: true }));
  } else if (params.sort === 'publication_year') {
    result.sort((a, b) => (b.book.publication_year ?? -Infinity) - (a.book.publication_year ?? -Infinity));
  }

  return result;
}

async function hydratePublicSafeEntries(
  supabase: ServerSupabaseClient,
  rows: PublicSafeEntryRow[],
  params: LibraryQueryParams = {}
): Promise<LibraryEntryWithBook[]> {
  if (rows.length === 0) return [];
  const workIds = [...new Set(rows.map((row) => row.work_id))];
  const { data: workAuthors, error: authorError } = await supabase
    .from('work_authors')
    .select('work_id, author_order, author:authors!inner(id, name)')
    .in('work_id', workIds)
    .order('author_order', { ascending: true });
  if (authorError) throw new Error(`Public author query failed (${authorError.code || 'unknown'})`);

  const authorMap = new Map<string, { id: string; name: string }[]>();
  for (const row of (workAuthors || []) as unknown as RawWorkAuthorRow[]) {
    const current = authorMap.get(row.work_id) || [];
    current.push(row.author);
    authorMap.set(row.work_id, current);
  }

  const { genreMap } = await loadEntryOrganization(supabase, [], workIds, false);
  const entries = rows.map((row): LibraryEntryWithBook => ({
    id: row.id,
    work_id: row.work_id,
    status: row.status,
    started_at: row.started_at,
    read_at: row.read_at,
    added_at: row.added_at,
    updated_at: row.updated_at,
    share_token: row.share_token,
    is_shared: row.is_shared,
    book: {
      id: row.book_id,
      title: row.title,
      subtitle: row.subtitle,
      description: row.description,
      cover_url: row.cover_url,
      publication_year: row.publication_year,
      language: row.language,
      publisher: row.publisher,
      primary_isbn: row.primary_isbn,
    },
    authors: authorMap.get(row.work_id) || [],
    categories: [],
    genres: genreMap.get(row.work_id) || [],
    editions: [],
  }));

  return applyPublicLibraryParams(entries, params);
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

  const { data: publicRows, error: publicError } = await supabase.rpc('get_public_library_entries', {
    p_user_id: profile.id,
  });
  if (publicError) throw new Error(`Public library query failed (${publicError.code || 'unknown'})`);
  const entries = await hydratePublicSafeEntries(supabase, (publicRows || []) as PublicSafeEntryRow[], params);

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

  const { data: entryRow, error: entryError } = await supabase
    .rpc('get_public_shared_entry', { p_token: tokenOrId })
    .maybeSingle();
  if (entryError) throw new Error(`Public book query failed (${entryError.code || 'unknown'})`);
  if (!entryRow) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, username, public_slug, full_name, avatar_url, is_public')
    .eq('id', entryRow.user_id)
    .maybeSingle();

  if (!profile) return null;

  const [entry] = await hydratePublicSafeEntries(supabase, [entryRow as PublicSafeEntryRow]);
  if (!entry) return null;

  return {
    entry,
    owner: profile,
  };
}
