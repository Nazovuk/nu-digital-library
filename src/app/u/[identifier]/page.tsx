import React from 'react';
import { Metadata } from 'next';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getPublicLibraryBySlug } from '@/lib/queries/library';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { PublicLibraryClient } from '@/components/library/public-library-client';
import { PublicState } from '@/components/library/public-state';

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

  const [res, locale] = await Promise.all([getPublicLibraryBySlug(identifier, {
    search: resolvedSearchParams.search || null,
    sort: resolvedSearchParams.sort || 'added_at',
    status: resolvedSearchParams.status || null,
  }), getAppLocale()]);
  const dict = getDictionary(locale);

  if (!res || !res.owner) {
    return (
      <AppPageContainer testId="unavailable-library-page">
        <PublicState variant="unavailable" title={dict.share.privateLibraryNoticeTitle} message={dict.share.privateLibraryNoticeMessage} testId="public-library-unavailable" />
      </AppPageContainer>
    );
  }

  const { owner, entries } = res;
  const ownerName = owner.full_name || owner.username || dict.share.libraryMember;

  if (!owner.is_public && entries.length === 0) {
    return (
      <AppPageContainer testId="private-library-page">
        <PublicState variant="unavailable" title={dict.share.privateLibraryNoticeTitle} message={dict.share.privateLibraryNoticeMessage} testId="private-library-state" />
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
