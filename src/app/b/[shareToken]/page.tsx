import React from 'react';
import { Metadata } from 'next';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';
import { getPublicSharedBookDetail } from '@/lib/queries/library';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { PublicBookClient } from '@/components/library/public-book-client';
import { PublicState } from '@/components/library/public-state';

interface PageProps {
  params: Promise<{
    shareToken: string;
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { shareToken } = await params;
  const res = await getPublicSharedBookDetail(shareToken);

  if (!res) {
    return { title: 'Book Not Found — NU Digital Library' };
  }

  const { entry, owner } = res;
  const displayTitle = normalizeBookTitle(entry.book.title);
  const authorName = entry.authors.length > 0 ? entry.authors.map((a) => a.name).join(', ') : 'Unknown Author';
  const ownerName = owner.full_name || owner.username || 'User';

  const title = `${displayTitle} — From ${ownerName}’s Library`;
  const description = `Read about ${displayTitle} by ${authorName} in ${ownerName}’s digital library.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'book',
      images: entry.book.cover_url ? [{ url: entry.book.cover_url }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: entry.book.cover_url ? [entry.book.cover_url] : [],
    },
  };
}

export default async function PublicSharedBookPage({ params }: PageProps) {
  const { shareToken } = await params;
  const [res, locale] = await Promise.all([getPublicSharedBookDetail(shareToken), getAppLocale()]);
  const dict = getDictionary(locale);

  if (!res) {
    return (
      <AppPageContainer testId="unavailable-shared-book-page">
        <PublicState variant="unavailable" title={dict.share.publicBookUnavailableTitle} message={dict.share.publicBookUnavailableMessage} testId="public-book-unavailable" />
      </AppPageContainer>
    );
  }

  return (
    <AppPageContainer testId="public-shared-book-page">
      <PublicBookClient entry={res.entry} owner={res.owner} dict={dict} />
    </AppPageContainer>
  );
}
