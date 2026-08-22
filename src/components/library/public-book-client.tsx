'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Library, Share2, User } from 'lucide-react';
import type { LibraryEntryWithBook, PublicOwnerProfile } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { formatLanguageName } from '@/lib/utils/language';
import { isGenuineDescription } from '@/lib/services/books/normalization';
import { ShareModal } from '@/components/library/share-modal';
import { Button } from '@/components/ui/button';

interface PublicBookClientProps {
  entry: LibraryEntryWithBook;
  owner: PublicOwnerProfile;
  dict: Dictionary;
}

export function PublicBookClient({ entry, owner, dict }: PublicBookClientProps) {
  const [showShareModal, setShowShareModal] = useState(false);
  const { book, authors } = entry;
  const displayTitle = normalizeBookTitle(book.title);
  const ownerName = owner.full_name || owner.username || dict.share.libraryMember;
  const ownerSlug = owner.public_slug || owner.username || owner.id;
  const authorNames = authors.length > 0 ? authors.map((author) => author.name).join(', ') : dict.share.unknownAuthor;
  const sharedPrefix = dict.share.sharedFromOwnerPrefix.replace('{name}', ownerName);
  const formattedLanguage = formatLanguageName(book.language, dict.library.title === 'Kütüphanem');
  const metadata = [
    book.publisher ? { label: dict.bookDetail.publisherLabel, value: book.publisher } : null,
    book.publication_year ? { label: dict.bookDetail.publicationYearLabel, value: String(book.publication_year) } : null,
    formattedLanguage ? { label: dict.bookDetail.languageLabel, value: formattedLanguage } : null,
    book.primary_isbn ? { label: dict.bookDetail.isbnLabel, value: book.primary_isbn } : null,
  ].filter((item): item is { label: string; value: string } => Boolean(item));

  return (
    <article className="space-y-6 sm:space-y-8" data-testid="public-book-view">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          {owner.avatar_url ? (
            // Dynamic user storage hosts are intentionally left on native img; remote image configuration is out of scope.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={owner.avatar_url} alt={ownerName} className="h-11 w-11 shrink-0 rounded-full border border-amber-500/50 object-cover" data-testid="owner-avatar" />
          ) : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-content-muted"><User className="h-5 w-5" aria-hidden="true" /></div>}
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-action">{dict.share.sharedBookLabel}</p>
            {owner.is_public ? (
              <Link href={`/u/${encodeURIComponent(ownerSlug)}`} className="inline-flex min-w-0 items-center gap-1.5 break-words text-sm font-semibold text-content-secondary hover:text-content" data-testid="owner-library-link"><span>{sharedPrefix}</span><Library className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></Link>
            ) : <p className="break-words text-sm font-semibold text-content-secondary">{sharedPrefix}</p>}
          </div>
        </div>
        <Button type="button" variant="outline" onClick={() => setShowShareModal(true)} className="w-full sm:w-auto" data-testid="share-book-button"><Share2 className="h-4 w-4" aria-hidden="true" />{dict.share.shareButton}</Button>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(14rem,20rem)_minmax(0,1fr)] md:gap-10">
        <div className="relative mx-auto aspect-[2/3] w-full max-w-xs overflow-hidden rounded-card border border-line bg-surface shadow-panel md:max-w-none">
          {book.cover_url ? (
            // Dynamic catalogue/storage hosts are intentionally left on native img; remote image configuration is out of scope.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={book.cover_url} alt={displayTitle} className="h-full w-full object-cover" data-testid="public-book-cover" />
          ) : <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-content-muted"><BookOpen className="h-14 w-14" aria-hidden="true" /><span className="text-sm font-medium">{dict.share.noCover}</span></div>}
        </div>

        <div className="min-w-0 space-y-7">
          <div className="space-y-2">
            <h1 className="break-words text-3xl font-bold tracking-tight text-content sm:text-4xl" data-testid="public-book-title">{displayTitle}</h1>
            {book.subtitle && <p className="break-words text-lg text-content-muted">{book.subtitle}</p>}
            <p className="break-words text-base font-semibold text-action" data-testid="public-book-author">{authorNames}</p>
          </div>

          {(metadata.length > 0 || (entry.genres?.length ?? 0) > 0) && (
            <section aria-labelledby="public-book-information-heading" className="space-y-3" data-testid="core-metadata-card">
              <h2 id="public-book-information-heading" className="text-lg font-semibold text-content">{dict.bookDetail.bookInformationTitle}</h2>
              {metadata.length > 0 && <dl className="grid grid-cols-1 gap-3 rounded-panel border border-line bg-surface p-4 sm:grid-cols-2">{metadata.map((item) => <div key={item.label} className="min-w-0"><dt className="text-xs font-medium text-content-muted">{item.label}</dt><dd className="break-words text-sm font-semibold text-content-secondary">{item.value}</dd></div>)}</dl>}
              {(entry.genres?.length ?? 0) > 0 && <div className="space-y-2" data-testid="public-book-genres"><h3 className="text-xs font-semibold uppercase tracking-wide text-content-muted">{dict.organization.genresLabel}</h3><ul className="flex flex-wrap gap-2" aria-label={dict.organization.genresLabel}>{entry.genres!.map((genre) => <li key={genre.id} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-content-secondary">{genre.name}</li>)}</ul></div>}
            </section>
          )}

          {book.description && isGenuineDescription(book.description) && (
            <section aria-labelledby="public-description-heading" className="max-w-2xl space-y-3 border-t border-line pt-6" data-testid="public-book-description">
              <h2 id="public-description-heading" className="text-lg font-semibold text-content">{dict.bookDetail.descriptionLabel}</h2>
              <p className="whitespace-pre-line break-words text-sm leading-7 text-content-secondary sm:text-base">{book.description}</p>
            </section>
          )}

          {owner.is_public && (
            <div className="border-t border-line pt-6">
              <Link href={`/u/${encodeURIComponent(ownerSlug)}`} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control border border-line-strong px-4 text-sm font-semibold text-content-secondary transition-colors hover:bg-surface-elevated hover:text-content sm:w-auto"><Library className="h-4 w-4" aria-hidden="true" />{dict.share.viewOwnerLibrary}</Link>
            </div>
          )}
        </div>
      </div>

      <ShareModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} title={displayTitle} text={dict.share.publicBookShareText.replace('{authors}', authorNames)} url={typeof window !== 'undefined' ? window.location.href : ''} dict={dict} shareKind="book" />
    </article>
  );
}
