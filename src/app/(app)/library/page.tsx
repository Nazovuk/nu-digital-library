import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { Library, Plus } from 'lucide-react';
import { getUserLibraryEntries, type LibraryQueryParams } from '@/lib/queries/library';
import { BookGrid } from '@/components/library/book-grid';
import { StatusFilter } from '@/components/library/status-filter';
import { SearchBar } from '@/components/library/search-bar';
import { SortSelect } from '@/components/library/sort-select';
import { EmptyState } from '@/components/library/empty-state';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface PageProps {
  searchParams: Promise<{
    status?: string;
    q?: string;
    sort?: string;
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

  let userLocale: Locale = 'en';
  const { data: profile } = await supabase
    .from('profiles')
    .select('preferred_language')
    .eq('id', user.id)
    .single();

  if (profile?.preferred_language === 'tr' || profile?.preferred_language === 'en') {
    userLocale = profile.preferred_language;
  }

  const dict = getDictionary(userLocale);

  const currentStatus = (['read', 'reading', 'want_to_read'].includes(params.status || '')
    ? params.status
    : null) as BookStatus | null;
  const currentQuery = params.q || '';
  const currentSort = (['added_at', 'title', 'author', 'publication_year'].includes(params.sort || '')
    ? params.sort
    : 'added_at') as LibraryQueryParams['sort'];

  const entries = await getUserLibraryEntries(user.id, {
    status: currentStatus,
    search: currentQuery,
    sort: currentSort,
  });

  const { data: allEntries } = await supabase
    .from('user_library_entries')
    .select('status')
    .eq('user_id', user.id);

  const counts = {
    all: allEntries?.length || 0,
    read: allEntries?.filter((e) => e.status === 'read').length || 0,
    reading: allEntries?.filter((e) => e.status === 'reading').length || 0,
    want_to_read: allEntries?.filter((e) => e.status === 'want_to_read').length || 0,
  };

  const hasAnyBooks = counts.all > 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6" data-testid="library-page">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Library className="w-7 h-7 text-amber-500" />
            <span>{dict.library.title}</span>
            {hasAnyBooks && (
              <span className="text-xs font-normal text-slate-500 bg-slate-800/60 border border-slate-700/50 rounded-full px-2.5 py-0.5 ml-1">
                {counts.all} {dict.library.booksCount}
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-400">{dict.library.subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/library/add"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-xl transition-all duration-150 shadow-md shadow-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            data-testid="add-book-button"
          >
            <Plus className="w-4 h-4" />
            <span>{dict.library.addBookButton}</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Controls */}
      {hasAnyBooks && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <StatusFilter currentStatus={currentStatus} dict={dict} counts={counts} />
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="flex-1 md:w-64">
              <SearchBar currentQuery={currentQuery} dict={dict} />
            </div>
            <SortSelect currentSort={currentSort || 'added_at'} dict={dict} />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      {!hasAnyBooks ? (
        <EmptyState variant="empty" dict={dict} />
      ) : entries.length === 0 ? (
        <EmptyState variant="no-results" dict={dict} />
      ) : (
        <BookGrid entries={entries} dict={dict} />
      )}
    </div>
  );
}
