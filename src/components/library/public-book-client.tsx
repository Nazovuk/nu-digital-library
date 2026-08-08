'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Share2, User, Library } from 'lucide-react';
import type { LibraryEntryWithBook, PublicOwnerProfile } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { formatLanguageName } from '@/lib/utils/language';
import { ShareModal } from '@/components/library/share-modal';

interface PublicBookClientProps {
  entry: LibraryEntryWithBook;
  owner: PublicOwnerProfile;
  dict: Dictionary;
}

export function PublicBookClient({ entry, owner, dict }: PublicBookClientProps) {
  const [showShareModal, setShowShareModal] = useState(false);

  const { book, authors } = entry;
  const displayTitle = normalizeBookTitle(book.title);
  const ownerName = owner.full_name || owner.username || 'User';
  const ownerSlug = owner.public_slug || owner.username || owner.id;

  const sharedPrefix = dict.share.sharedFromOwnerPrefix.replace('{name}', ownerName);

  const isTr = dict.library.title === 'Kütüphanem';
  const formattedLang = formatLanguageName(book.language, isTr);

  const handleShareClick = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const shareText = `${displayTitle} ${authors.length > 0 ? `by ${authors.map((a) => a.name).join(', ')}` : ''}\n\n${sharedPrefix}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: displayTitle,
          text: shareText,
          url,
        });
        return;
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'name' in err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) {
          return;
        }
      }
    }
    setShowShareModal(true);
  };

  const hasAnyCoreField = !!(book.publisher || book.publication_year || formattedLang || book.primary_isbn);

  return (
    <div className="space-y-8" data-testid="public-book-view">
      {/* Top Header: Owner Attribution & Share Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          {owner.avatar_url ? (
            <img
              src={owner.avatar_url}
              alt={ownerName}
              className="w-10 h-10 rounded-full object-cover border border-amber-500/60 shadow-md"
              data-testid="owner-avatar"
            />
          ) : (
            <div className="w-10 h-10 bg-slate-800 border border-slate-700 rounded-full flex items-center justify-center text-slate-400">
              <User className="w-5 h-5" />
            </div>
          )}

          <div>
            {owner.is_public ? (
              <Link
                href={`/u/${encodeURIComponent(ownerSlug)}`}
                className="text-sm font-bold text-amber-400 hover:underline flex items-center gap-1.5"
                data-testid="owner-library-link"
              >
                <span>{sharedPrefix}</span>
                <Library className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <p className="text-sm font-bold text-slate-300">{sharedPrefix}</p>
            )}
            <p className="text-[11px] text-slate-500">Shared Book Detail</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShareClick}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md cursor-pointer"
          data-testid="share-book-button"
        >
          <Share2 className="w-4 h-4" />
          <span>{dict.share.shareButton}</span>
        </button>
      </div>

      {/* Main Grid: Cover & Standard Details */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
        {/* Cover */}
        <div className="relative aspect-[2/3] w-full max-w-xs mx-auto md:max-w-none rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl">
          {book.cover_url ? (
            <img src={book.cover_url} alt={displayTitle} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-slate-600">
                <BookOpen className="h-16 w-16" />
                <span className="text-xs font-medium tracking-wide uppercase">No Cover</span>
              </div>
            </div>
          )}
        </div>

        {/* Details Column */}
        <div className="md:col-span-2 space-y-6">
          <div className="space-y-2 border-b border-slate-800 pb-6">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{displayTitle}</h1>
            {book.subtitle && <p className="text-lg text-slate-400">{book.subtitle}</p>}
            <p className="text-base font-semibold text-amber-500">
              {authors.length > 0 ? authors.map((a) => a.name).join(', ') : 'Unknown Author'}
            </p>
          </div>

          {/* Standardized Core Metadata Card */}
          {hasAnyCoreField && (
            <div className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 text-xs" data-testid="core-metadata-card">
              {book.publisher && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.publisherLabel}</span>
                  <span className="font-semibold text-slate-200">{book.publisher}</span>
                </div>
              )}
              {book.publication_year && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.publicationYearLabel}</span>
                  <span className="font-semibold text-slate-200">{book.publication_year}</span>
                </div>
              )}
              {formattedLang && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.languageLabel}</span>
                  <span className="font-semibold text-slate-200">{formattedLang}</span>
                </div>
              )}
              {book.primary_isbn && (
                <div>
                  <span className="block font-medium text-slate-500">{dict.bookDetail.isbnLabel}</span>
                  <span className="font-semibold text-slate-200">{book.primary_isbn}</span>
                </div>
              )}
            </div>
          )}

          {/* Linked Editions */}
          {entry.editions && entry.editions.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Editions & Languages ({entry.editions.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {entry.editions.map((ed) => {
                  const edLang = formatLanguageName(ed.language, isTr);
                  return (
                    <div key={ed.id} className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold text-white">
                        <span className="truncate">{ed.publisher || ed.title}</span>
                        {edLang && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-amber-400 font-mono">
                            {edLang}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {[
                          ed.publication_year ? `Year: ${ed.publication_year}` : null,
                          ed.primary_isbn ? `ISBN: ${ed.primary_isbn}` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          {book.description && (
            <div className="space-y-2 pt-4 border-t border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {dict.bookDetail.descriptionLabel}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{book.description}</p>
            </div>
          )}

          {/* Public Footer Action */}
          {owner.is_public && (
            <div className="pt-6 border-t border-slate-800 flex justify-end">
              <Link
                href={`/u/${encodeURIComponent(ownerSlug)}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-bold text-amber-400 rounded-xl transition-colors"
              >
                <Library className="w-4 h-4" />
                <span>{dict.share.viewOwnerLibrary}</span>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={displayTitle}
        text={authors.length > 0 ? `by ${authors.map((a) => a.name).join(', ')}` : ''}
        url={typeof window !== 'undefined' ? window.location.href : ''}
        dict={dict}
      />
    </div>
  );
}
