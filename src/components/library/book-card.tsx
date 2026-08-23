'use client';

import Link from 'next/link';
import { BookOpen, Check } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { bookStatusToneClass, type BookStatus } from '@/lib/ui/book-status';

interface BookCardProps {
  entryId: string;
  title: string;
  authors: string[];
  publisher?: string | null;
  publicationYear?: number | null;
  addedAt?: string;
  coverUrl: string | null;
  status: BookStatus;
  readAt: string | null;
  dict: Dictionary;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (entryId: string) => void;
}

export function BookCard({
  entryId,
  title,
  authors,
  publisher,
  publicationYear,
  addedAt,
  coverUrl,
  status,
  dict,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
}: BookCardProps) {
  const displayTitle = normalizeBookTitle(title);
  const statusLabel = {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  }[status];

  const cardClassName = `group relative flex w-full flex-col overflow-hidden rounded-card border text-left transition-[border-color,background-color,transform,box-shadow] duration-200 focus-visible:outline-none ${
    isSelectionMode
      ? isSelected
        ? 'border-action bg-action/10 shadow-card ring-2 ring-action'
        : 'border-line bg-surface shadow-card hover:border-line-strong'
      : 'border-line bg-surface shadow-card hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md'
  }`;

  const cardData = {
    'data-testid': `book-card-${entryId}`,
    'data-book-title': displayTitle,
    'data-book-author': authors.join(', '),
    'data-sort-author': authors[0] ?? '',
    'data-book-publisher': publisher ?? '',
    'data-publication-year': publicationYear ?? '',
    'data-added-at': addedAt ?? '',
    'data-search-text': [displayTitle, ...authors, publisher ?? ''].join(' ').toLocaleLowerCase(),
    'data-book-status': status,
    'data-has-cover': coverUrl ? 'true' : 'false',
  };

  const content = (
    <>
      <div
        className="relative aspect-[2/3] w-full overflow-hidden bg-surface-elevated"
        data-testid="book-card-cover"
      >
        {coverUrl ? (
          <>
            {/* Covers are dynamic, provider/storage-backed URLs validated by the domain layer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={displayTitle}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              loading="lazy"
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-content-muted">
              <BookOpen className="h-9 w-9" aria-hidden="true" />
              <span className="text-[10px] font-medium uppercase tracking-wide">No Cover</span>
            </div>
          </div>
        )}

        {isSelectionMode && (
          <span
            className={`absolute left-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-control border shadow-card transition-colors ${
              isSelected
                ? 'border-action bg-action text-action-foreground'
                : 'border-line-strong bg-app/90 text-transparent'
            }`}
            data-testid={`book-card-checkbox-${entryId}`}
            aria-hidden="true"
          >
            <Check className="h-4 w-4 stroke-[3]" />
          </span>
        )}

        <span
          className={`status-tone absolute right-2 top-2 inline-flex rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${bookStatusToneClass(status)}`}
          data-testid="book-card-status"
        >
          {statusLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-3.5">
        <h3
          className="line-clamp-2 text-sm font-semibold leading-snug text-content"
          data-testid="book-card-title"
        >
          {displayTitle}
        </h3>
        <p className="line-clamp-1 text-xs text-content-muted" data-testid="book-card-author">
          {authors.length > 0 ? authors.join(', ') : '\u00A0'}
        </p>
      </div>
    </>
  );

  if (isSelectionMode) {
    return (
      <button
        type="button"
        onClick={() => onToggleSelect?.(entryId)}
        aria-pressed={isSelected}
        aria-label={`${displayTitle}: ${statusLabel}`}
        className={cardClassName}
        {...cardData}
      >
        {content}
      </button>
    );
  }

  return (
    <Link href={`/library/${entryId}`} className={cardClassName} {...cardData}>
      {content}
    </Link>
  );
}
