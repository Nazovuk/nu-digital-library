'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Share2, Search, BookOpen } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { PublicOwnerProfile, LibraryEntryWithBook } from '@/lib/queries/library';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { ShareModal } from '@/components/library/share-modal';

interface PublicLibraryClientProps {
  owner: PublicOwnerProfile;
  ownerName: string;
  entries: LibraryEntryWithBook[];
  dict: Dictionary;
  currentSort: string;
  currentSearch: string;
  currentStatus: string | null;
  identifier: string;
}

export function PublicLibraryClient({
  owner,
  ownerName,
  entries,
  dict,
  currentSort,
  currentSearch,
  currentStatus,
  identifier,
}: PublicLibraryClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState(currentSearch);
  const [showShareModal, setShowShareModal] = useState(false);

  const libraryTitle = dict.share.ownerLibraryTitle.replace('{name}', ownerName);

  const handleShareClick = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const shareText = `Explore ${ownerName}'s digital book library.`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: libraryTitle,
          text: shareText,
          url,
        });
        return;
      } catch {
        // Fallback
      }
    }
    setShowShareModal(true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (currentSort) params.set('sort', currentSort);
    if (currentStatus) params.set('status', currentStatus);
    router.push(`/u/${encodeURIComponent(identifier)}?${params.toString()}`);
  };

  const handleSortChange = (newSort: string) => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    params.set('sort', newSort);
    if (currentStatus) params.set('status', currentStatus);
    router.push(`/u/${encodeURIComponent(identifier)}?${params.toString()}`);
  };

  const handleStatusFilter = (statusKey: string | null) => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (currentSort) params.set('sort', currentSort);
    if (statusKey) params.set('status', statusKey);
    router.push(`/u/${encodeURIComponent(identifier)}?${params.toString()}`);
  };

  return (
    <div className="space-y-8" data-testid="public-library-view">
      {/* Header Banner with Owner Identity */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-6 border-b border-slate-800 pb-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
            {owner.avatar_url ? (
              <img
                src={owner.avatar_url}
                alt={ownerName}
                className="w-16 h-16 rounded-full object-cover border-2 border-amber-500/60 shadow-lg flex-shrink-0"
                data-testid="public-owner-avatar"
              />
            ) : (
              <div className="w-16 h-16 bg-slate-800 border-2 border-slate-700 rounded-full flex items-center justify-center text-slate-400 flex-shrink-0" data-testid="public-owner-icon">
                <User className="w-8 h-8" />
              </div>
            )}

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{libraryTitle}</h1>
              <p className="text-xs text-amber-400 font-medium flex items-center justify-center sm:justify-start gap-2">
                <span>Public Library Collection</span>
                <span>•</span>
                <span>{entries.length} {dict.library.booksCount}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleShareClick}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-all shadow-md flex-shrink-0 cursor-pointer"
            data-testid="share-public-library-button"
          >
            <Share2 className="w-4 h-4" />
            <span>{dict.share.shareLibraryButton}</span>
          </button>
        </div>

        {/* Toolbar: Search, Filters & Sort */}
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          {/* Status Filters */}
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {[
              { key: null, label: dict.library.filterAll },
              { key: 'read', label: dict.status.read },
              { key: 'reading', label: dict.status.reading },
              { key: 'want_to_read', label: dict.status.wantToRead },
            ].map((f) => {
              const isSelected = currentStatus === f.key;
              return (
                <button
                  key={f.key || 'all'}
                  onClick={() => handleStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold shadow'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="flex-1 md:w-64 flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={dict.library.searchPlaceholder}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              </div>
            </form>

            {/* Sort Selector */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs">
              <span className="text-slate-500 font-medium whitespace-nowrap">{dict.library.sortLabel}:</span>
              <select
                value={currentSort}
                onChange={(e) => handleSortChange(e.target.value)}
                className="bg-transparent text-slate-200 font-semibold focus:outline-none cursor-pointer"
                aria-label={dict.library.sortLabel}
              >
                <option value="added_at">{dict.sort.recentlyAdded}</option>
                <option value="title">{dict.sort.titleAZ}</option>
                <option value="author">{dict.sort.authorAZ}</option>
                <option value="publication_year">{dict.sort.publicationYear}</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Book Grid */}
      {entries.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <BookOpen className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-white">{dict.library.noResultsTitle}</h3>
          <p className="text-xs text-slate-400">{dict.library.noResultsSubtitle}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6" data-testid="public-book-grid">
          {entries.map((entry) => {
            const displayTitle = normalizeBookTitle(entry.book.title);
            return (
              <Link
                key={entry.id}
                href={`/b/${entry.share_token}`}
                className="group bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg hover:border-slate-700 transition-all hover:scale-[1.02]"
              >
                <div className="aspect-[2/3] bg-slate-950 relative overflow-hidden">
                  {entry.book.cover_url ? (
                    <img
                      src={entry.book.cover_url}
                      alt={displayTitle}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center">
                      <BookOpen className="w-10 h-10 text-slate-700 mb-2" />
                      <span className="text-[11px] font-semibold text-slate-400 line-clamp-2">{displayTitle}</span>
                    </div>
                  )}
                </div>
                <div className="p-3 space-y-1">
                  <h4 className="text-xs font-bold text-white truncate group-hover:text-amber-400 transition-colors">
                    {displayTitle}
                  </h4>
                  <p className="text-[11px] text-amber-500 font-medium truncate">
                    {entry.authors.length > 0 ? entry.authors.map((a) => a.name).join(', ') : 'Unknown Author'}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={libraryTitle}
        text={`Explore ${ownerName}'s digital book library.`}
        url={typeof window !== 'undefined' ? window.location.href : ''}
        dict={dict}
      />
    </div>
  );
}
