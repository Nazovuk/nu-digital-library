import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Metadata } from 'next';
import { Lock, Library } from 'lucide-react';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getPublicLibraryBySlug } from '@/lib/queries/library';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { PublicLibraryClient } from '@/components/library/public-library-client';

interface PageProps {
  params: Promise<{
    identifier: string;
  }>;
  searchParams: Promise<{
    search?: string;
    sort?: 'added_at' | 'title' | 'author' | 'publication_year';
    status?: 'read' | 'reading' | 'want_to_read' | 'to_buy';
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { identifier } = await params;
  const res = await getPublicLibraryBySlug(identifier);
  if (!res || !res.owner) {
    return { title: 'Library Not Found — NU Digital Library' };
  }

  const ownerName = res.owner.full_name || res.owner.username || 'User';
  const title = `${ownerName}’s Library — NU Digital Library`;
  const description = `Explore ${ownerName}’s digital book collection.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: res.owner.avatar_url ? [{ url: res.owner.avatar_url }] : [],
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function PublicLibraryPage({ params, searchParams }: PageProps) {
  const { identifier } = await params;
  const resolvedSearchParams = await searchParams;

  const res = await getPublicLibraryBySlug(identifier, {
    search: resolvedSearchParams.search || null,
    sort: resolvedSearchParams.sort || 'added_at',
    status: resolvedSearchParams.status || null,
  });

  if (!res || !res.owner) {
    notFound();
  }

  const locale = await getAppLocale();
  const dict = getDictionary(locale);

  const { owner, entries } = res;
  const ownerName = owner.full_name || owner.username || 'User';

  if (!owner.is_public && entries.length === 0) {
    return (
      <AppPageContainer testId="private-library-page">
        <div className="max-w-md mx-auto my-12 p-8 bg-slate-900 border border-slate-800 rounded-2xl text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-400">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white">{dict.share.privateLibraryNoticeTitle}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {dict.share.privateLibraryNoticeMessage}
            </p>
          </div>
          <Link
            href="/library"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md"
          >
            <Library className="w-4 h-4" />
            <span>{dict.share.backToOwnLibrary}</span>
          </Link>
        </div>
      </AppPageContainer>
    );
  }

  return (
    <AppPageContainer testId="public-library-page">
      <PublicLibraryClient
        owner={owner}
        ownerName={ownerName}
        entries={entries}
        dict={dict}
        currentSort={resolvedSearchParams.sort || 'added_at'}
        currentSearch={resolvedSearchParams.search || ''}
        currentStatus={resolvedSearchParams.status || null}
        identifier={identifier}
      />
    </AppPageContainer>
  );
}
