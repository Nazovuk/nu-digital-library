import React from 'react';
import { redirect, notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getLibraryEntryDetail, getPersonalBookLayer, getUserLibraryCategories } from '@/lib/queries/library';
import { BookDetailClient } from '@/components/library/book-detail-client';
import { AppPageContainer } from '@/components/layout/app-page-container';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams?: Promise<{
    focus?: string;
  }>;
}

export default async function BookDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const userLocale = await getAppLocale();
  const dict = getDictionary(userLocale);

  const [entry, categories] = await Promise.all([
    getLibraryEntryDetail(id, user.id),
    getUserLibraryCategories(user.id),
  ]);

  if (!entry) {
    notFound();
  }

  const [personalLayer, profileResult] = await Promise.all([
    getPersonalBookLayer(entry.id, user.id),
    supabase
      .from('profiles')
      .select('full_name, username')
      .eq('id', user.id)
      .maybeSingle(),
  ]);

  if (!personalLayer) {
    notFound();
  }

  const profile = profileResult.data;
  const ownerDisplayName = profile?.full_name || profile?.username || undefined;

  return (
    <AppPageContainer testId="book-detail-page">
      <BookDetailClient
        entry={entry}
        dict={dict}
        ownerDisplayName={ownerDisplayName}
        allCategories={categories}
        personalLayer={personalLayer}
        focusMetadata={resolvedSearchParams.focus === 'metadata'}
      />
    </AppPageContainer>
  );
}
