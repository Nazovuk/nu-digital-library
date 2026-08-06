import React, { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { ArrowLeft, PenTool } from 'lucide-react';
import { AddBookForm } from '@/components/library/add-book-form';
import { AppPageContainer } from '@/components/layout/app-page-container';

interface PageProps {
  searchParams: Promise<{ isbn?: string; isbn13?: string }>;
}

export default async function ManualAddPage({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const initialIsbn = resolvedSearchParams?.isbn13 || resolvedSearchParams?.isbn || null;

  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/sign-in');
  }

  const userLocale = await getAppLocale();
  const dict = getDictionary(userLocale);

  return (
    <AppPageContainer testId="manual-add-page">
      {/* Back Link */}
      <div>
        <Link
          href="/library/add"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{dict.addHub.title}</span>
        </Link>
      </div>

      {/* Header */}
      <div className="space-y-1 border-b border-slate-800/80 pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <PenTool className="w-7 h-7 text-amber-500" />
          <span>{dict.addBook.title}</span>
        </h1>
        <p className="text-sm text-slate-400">{dict.addBook.subtitle}</p>
      </div>

      {/* Form */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 sm:p-8 backdrop-blur-md shadow-xl">
        <Suspense fallback={<div className="animate-pulse h-48 bg-slate-800/40 rounded-xl" />}>
          <AddBookForm dict={dict} initialIsbn={initialIsbn} />
        </Suspense>
      </div>
    </AppPageContainer>
  );
}
