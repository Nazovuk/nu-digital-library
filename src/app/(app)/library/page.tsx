import React from 'react';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getUserLibraryCategories, getUserLibraryDiscovery, getUserLibraryGenres, type LibraryQueryParams } from '@/lib/queries/library';
import { parseExistenceFilter, parseRatingFilter } from '@/lib/utils/library-discovery';
import { LibraryClientView } from '@/components/library/library-client-view';
import { AppPageContainer } from '@/components/layout/app-page-container';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface PageProps {
  searchParams: Promise<{
    status?: string;
    q?: string;
    sort?: string;
    category?: string;
    genre?: string;
    rating?: string;
    has_notes?: string;
    has_quotes?: string;
    [key: string]: string | undefined;
  }>;
}

export default async function LibraryPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const userLocale = await getAppLocale();
  const dict = getDictionary(userLocale);

  const currentStatus = (['read', 'reading', 'want_to_read', 'to_buy'].includes(params.status || '')
    ? params.status
    : null) as BookStatus | null;
  const currentQuery = params.q?.trim() || '';
  const currentSort = (['added_at', 'title', 'author', 'publication_year'].includes(params.sort || '')
    ? params.sort
    : 'added_at') as LibraryQueryParams['sort'];

  const [categories, genres] = await Promise.all([
    getUserLibraryCategories(user.id),
    getUserLibraryGenres(user.id),
  ]);
  const requestedCategoryId = params.category || null;
  const requestedGenreId = params.genre || null;
  const currentCategoryId = requestedCategoryId && categories.some((category) => category.id === requestedCategoryId) ? requestedCategoryId : null;
  const currentGenreId = requestedGenreId && genres.some((genre) => genre.id === requestedGenreId) ? requestedGenreId : null;
  const currentRating = parseRatingFilter(params.rating);
  const currentHasNotes = parseExistenceFilter(params.has_notes);
  const currentHasQuotes = parseExistenceFilter(params.has_quotes);
  const hasInvalidDiscoveryParam = Boolean(
    (params.status && !currentStatus) ||
    (params.sort && !['added_at', 'title', 'author', 'publication_year'].includes(params.sort)) ||
    (params.q !== undefined && !currentQuery) ||
    (requestedCategoryId && !currentCategoryId) ||
    (requestedGenreId && !currentGenreId) ||
    (params.rating && !currentRating) ||
    (params.has_notes && params.has_notes !== 'true') ||
    (params.has_quotes && params.has_quotes !== 'true')
  );

  if (hasInvalidDiscoveryParam) {
    const cleanParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value && !['q', 'status', 'sort', 'category', 'genre', 'rating', 'has_notes', 'has_quotes'].includes(key)) {
        cleanParams.set(key, value);
      }
    }
    if (currentStatus) cleanParams.set('status', currentStatus);
    if (currentQuery) cleanParams.set('q', currentQuery);
    if (currentSort && currentSort !== 'added_at') cleanParams.set('sort', currentSort);
    if (currentCategoryId) cleanParams.set('category', currentCategoryId);
    if (currentGenreId) cleanParams.set('genre', currentGenreId);
    if (currentRating) cleanParams.set('rating', currentRating);
    if (currentHasNotes) cleanParams.set('has_notes', 'true');
    if (currentHasQuotes) cleanParams.set('has_quotes', 'true');
    const query = cleanParams.toString();
    redirect(`/library${query ? `?${query}` : ''}`);
  }

  const [
    discovery,
    { data: allEntries, error: countsError },
    { data: profile, error: profileError },
  ] = await Promise.all([
    getUserLibraryDiscovery(user.id, {
      status: currentStatus,
      search: currentQuery,
      sort: currentSort,
      categoryId: currentCategoryId,
      genreId: currentGenreId,
      rating: currentRating,
      hasNotes: currentHasNotes,
      hasQuotes: currentHasQuotes,
      includePrivateCategories: true,
    }),
    supabase.from('user_library_entries').select('status').eq('user_id', user.id),
    supabase.from('profiles').select('username, is_public').eq('id', user.id).maybeSingle(),
  ]);

  if (countsError) throw new Error(`Library counts query failed (${countsError.code || 'unknown'})`);
  if (profileError) throw new Error(`Library profile query failed (${profileError.code || 'unknown'})`);

  const counts = {
    all: allEntries?.length || 0,
    read: allEntries?.filter((e) => e.status === 'read').length || 0,
    reading: allEntries?.filter((e) => e.status === 'reading').length || 0,
    want_to_read: allEntries?.filter((e) => e.status === 'want_to_read').length || 0,
    to_buy: allEntries?.filter((e) => e.status === 'to_buy').length || 0,
  };

  return (
    <AppPageContainer testId="library-page">
      <LibraryClientView
        initialEntries={discovery.entries}
        initialSuggestion={discovery.suggestion}
        initialCounts={counts}
        currentStatus={currentStatus}
        currentQuery={currentQuery}
        currentSort={currentSort}
        currentCategoryId={currentCategoryId}
        currentGenreId={currentGenreId}
        currentRating={currentRating}
        currentHasNotes={currentHasNotes}
        currentHasQuotes={currentHasQuotes}
        categories={categories}
        genres={genres}
        userLocale={userLocale}
        dict={dict}
        profileUsername={profile?.username || user.id}
        isPublic={profile?.is_public ?? false}
      />
    </AppPageContainer>
  );
}
