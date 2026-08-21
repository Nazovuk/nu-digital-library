import React from 'react';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getUserLibraryEntries, type LibraryQueryParams } from '@/lib/queries/library';
import { LibraryClientView } from '@/components/library/library-client-view';
import { AppPageContainer } from '@/components/layout/app-page-container';
import type { Database } from '@/types/database';

export const dynamic = 'force-dynamic';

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

  const userLocale = await getAppLocale();
  const dict = getDictionary(userLocale);

  const currentStatus = (['read', 'reading', 'want_to_read', 'to_buy'].includes(params.status || '')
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

  const { data: profile } = await supabase
    .from('profiles')
    .select('username, is_public')
    .eq('id', user.id)
    .maybeSingle();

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
        initialEntries={entries}
        initialCounts={counts}
        currentStatus={currentStatus}
        currentQuery={currentQuery}
        currentSort={currentSort}
        userLocale={userLocale}
        dict={dict}
        profileUsername={profile?.username || user.id}
        isPublic={profile?.is_public ?? false}
      />
    </AppPageContainer>
  );
}
