import React from 'react';
import { redirect, notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { getLibraryEntryDetail } from '@/lib/queries/library';
import { BookDetailClient } from '@/components/library/book-detail-client';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function BookDetailPage({ params }: PageProps) {
  const { id } = await params;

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

  const entry = await getLibraryEntryDetail(id, user.id);

  if (!entry) {
    notFound();
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <BookDetailClient entry={entry} dict={dict} />
    </div>
  );
}
