'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Check } from 'lucide-react';
import type { Database } from '@/types/database';
import type { Dictionary } from '@/lib/utils/i18n';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';

type BookStatus = Database['public']['Enums']['book_status'];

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

const STATUS_STYLES: Record<BookStatus, string> = {
  read: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  reading: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  want_to_read: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
  to_buy: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
};

function formatReadAt(dateStr: string, isTr: boolean): string {
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const d = new Date(Date.UTC(year, month, day));
  return d.toLocaleDateString(isTr ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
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
  readAt,
  dict,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
}: BookCardProps) {
  const displayTitle = normalizeBookTitle(title);
  const isTr = dict.library.title === 'Kütüphanem';

  const statusLabel = {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  }[status];

  const handleClick = (e: React.MouseEvent) => {
    if (isSelectionMode) {
      e.preventDefault();
      e.stopPropagation();
      onToggleSelect?.(entryId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isSelectionMode && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      e.stopPropagation();
      onToggleSelect?.(entryId);
    }
  };

  return (
    <Link
      href={`/library/${entryId}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role={isSelectionMode ? 'checkbox' : undefined}
      aria-checked={isSelectionMode ? isSelected : undefined}
      className={`group relative flex flex-col rounded-xl border overflow-hidden transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
        isSelectionMode
          ? isSelected
            ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500 shadow-lg shadow-amber-500/10 scale-[1.01]'
            : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
          : 'bg-slate-900/60 border-slate-800/60 hover:scale-[1.03] hover:shadow-xl hover:shadow-slate-950/50 hover:border-slate-700/60'
      }`}
      data-testid={`book-card-${entryId}`}
      data-book-title={displayTitle}
      data-book-author={authors.join(', ')}
      data-sort-author={authors[0] ?? ''}
      data-book-publisher={publisher ?? ''}
      data-publication-year={publicationYear ?? ''}
      data-added-at={addedAt ?? ''}
      data-search-text={[displayTitle, ...authors, publisher ?? ''].join(' ').toLocaleLowerCase()}
      data-book-status={status}
      data-has-cover={coverUrl ? 'true' : 'false'}
    >
      {/* Cover Image */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-gradient-to-br from-slate-800 to-slate-900" data-testid="book-card-cover">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={displayTitle}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-slate-600">
              <BookOpen className="h-10 w-10" />
              <span className="text-xs font-medium tracking-wide uppercase">No Cover</span>
            </div>
          </div>
        )}

        {/* Selection Checkbox Badge */}
        {isSelectionMode && (
          <div className="absolute top-2 left-2 z-10">
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all shadow-md ${
                isSelected
                  ? 'bg-amber-500 border-amber-400 text-slate-950 scale-110'
                  : 'bg-slate-950/80 border-slate-700 text-transparent hover:border-slate-500'
              }`}
              data-testid={`book-card-checkbox-${entryId}`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
            </div>
          </div>
        )}

        {/* Status Badge */}
        <div className="absolute top-2 right-2">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-sm ${STATUS_STYLES[status]}`}
            data-testid="book-card-status"
          >
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="text-sm font-semibold text-white line-clamp-2 leading-snug" data-testid="book-card-title">
          {displayTitle}
        </h3>
        <p className="text-xs text-slate-400 line-clamp-1" data-testid="book-card-author">
          {authors.length > 0 ? authors.join(', ') : '\u00A0'}
        </p>
        {status === 'read' && readAt && (
          <p
            className="mt-auto text-[10px] text-slate-400 font-medium truncate pt-1 flex items-center gap-1"
            title={`${dict.bookDetail.readDateLabel}: ${formatReadAt(readAt, isTr)}`}
          >
            <span className="text-slate-500">{dict.bookDetail.readDateLabel}:</span>
            <span className="text-slate-300 font-semibold">{formatReadAt(readAt, isTr)}</span>
          </p>
        )}
      </div>
    </Link>
  );
}
