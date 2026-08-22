'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpen, Search, Share2, User } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { LibraryEntryWithBook, PublicOwnerProfile } from '@/lib/queries/library';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { ShareModal } from '@/components/library/share-modal';
import { Button } from '@/components/ui/button';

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

export function PublicLibraryClient({ owner, ownerName, entries, dict, currentSort, currentSearch, currentStatus, identifier }: PublicLibraryClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState(currentSearch);
  const [showShareModal, setShowShareModal] = useState(false);
  const libraryTitle = dict.share.ownerLibraryTitle.replace('{name}', ownerName);
  const hasActiveFilter = Boolean(currentSearch || currentStatus);

  const navigate = (overrides: { search?: string; sort?: string; status?: string | null }) => {
    const params = new URLSearchParams();
    const search = overrides.search ?? searchQuery.trim();
    const sort = overrides.sort ?? currentSort;
    const status = overrides.status === undefined ? currentStatus : overrides.status;
    if (search) params.set('search', search);
    if (sort) params.set('sort', sort);
    if (status) params.set('status', status);
    const query = params.toString();
    router.push(`/u/${encodeURIComponent(identifier)}${query ? `?${query}` : ''}`);
  };

  return (
    <div className="space-y-6 sm:space-y-8" data-testid="public-library-view">
      <header className="space-y-5 border-b border-line pb-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            {owner.avatar_url ? (
              // Dynamic user storage hosts are intentionally left on native img; remote image configuration is out of scope.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={owner.avatar_url} alt={ownerName} className="h-14 w-14 shrink-0 rounded-full border-2 border-amber-500/50 object-cover sm:h-16 sm:w-16" data-testid="public-owner-avatar" />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-content-muted sm:h-16 sm:w-16" data-testid="public-owner-icon"><User className="h-7 w-7" aria-hidden="true" /></div>
            )}
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-action">{dict.share.publicCollectionLabel}</p>
              <h1 className="break-words text-2xl font-bold tracking-tight text-content sm:text-3xl">{libraryTitle}</h1>
              <p className="text-sm leading-relaxed text-content-muted">{dict.share.publicLibraryContext.replace('{name}', ownerName)}</p>
              <p className="text-xs font-medium text-content-secondary">{entries.length} {dict.library.booksCount}</p>
            </div>
          </div>
          <Button type="button" variant="outline" onClick={() => setShowShareModal(true)} className="w-full sm:w-auto" data-testid="share-public-library-button"><Share2 className="h-4 w-4" aria-hidden="true" />{dict.share.shareLibraryButton}</Button>
        </div>

        <div className="space-y-3" data-testid="public-library-toolbar">
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="flex min-w-max items-center gap-2">
              {[
                { key: null, label: dict.library.filterAll },
                { key: 'read', label: dict.status.read },
                { key: 'reading', label: dict.status.reading },
                { key: 'want_to_read', label: dict.status.wantToRead },
                { key: 'to_buy', label: dict.status.toBuy },
              ].map((filter) => {
                const selected = currentStatus === filter.key;
                return <button key={filter.key || 'all'} type="button" onClick={() => navigate({ status: filter.key })} aria-pressed={selected} className={`min-h-11 rounded-control border px-3 text-xs font-semibold transition-colors ${selected ? 'border-action bg-action text-action-foreground' : 'border-line bg-surface text-content-secondary hover:bg-surface-elevated hover:text-content'}`}>{filter.label}</button>;
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <form onSubmit={(event) => { event.preventDefault(); navigate({ search: searchQuery.trim() }); }} className="flex min-w-0 gap-2">
              <label htmlFor="public-library-search" className="sr-only">{dict.share.publicSearchLabel}</label>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
                <input id="public-library-search" type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={dict.library.searchPlaceholder} className="min-h-11 w-full rounded-control border border-line bg-surface pl-10 pr-3 text-sm text-content placeholder:text-content-muted" />
              </div>
              <Button type="submit" size="icon" variant="outline" aria-label={dict.share.publicSearchLabel}><Search className="h-4 w-4" aria-hidden="true" /></Button>
            </form>
            <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-control border border-line bg-surface px-3 text-xs text-content-muted">
              <span className="shrink-0 font-medium">{dict.library.sortLabel}</span>
              <select value={currentSort} onChange={(event) => navigate({ sort: event.target.value })} className="min-w-0 flex-1 bg-transparent font-semibold text-content focus:outline-none" aria-label={dict.library.sortLabel}>
                <option value="added_at">{dict.sort.recentlyAdded}</option><option value="title">{dict.sort.titleAZ}</option><option value="author">{dict.sort.authorAZ}</option><option value="publication_year">{dict.sort.publicationYear}</option>
              </select>
            </label>
          </div>
        </div>
      </header>

      {entries.length === 0 ? (
        <div className="mx-auto flex max-w-2xl flex-col items-center rounded-panel border border-line bg-surface px-6 py-14 text-center shadow-card" data-testid="public-empty-state" data-empty-reason={hasActiveFilter ? 'no-results' : 'no-shared-books'}>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-card border border-line bg-surface-elevated text-action"><BookOpen className="h-7 w-7" aria-hidden="true" /></div>
          <h2 className="text-xl font-semibold text-content">{hasActiveFilter ? dict.share.publicLibraryNoResultsTitle : dict.share.publicLibraryEmptyTitle}</h2>
          <p className="mt-2 max-w-md text-sm text-content-muted">{hasActiveFilter ? dict.share.publicLibraryNoResultsMessage : dict.share.publicLibraryEmptyMessage}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5" data-testid="public-book-grid">
          {entries.map((entry) => {
            const displayTitle = normalizeBookTitle(entry.book.title);
            const author = entry.authors.length > 0 ? entry.authors.map((item) => item.name).join(', ') : dict.share.unknownAuthor;
            return (
              <Link key={entry.id} href={`/b/${entry.share_token}`} className="group min-w-0 overflow-hidden rounded-card border border-line bg-surface shadow-card transition-colors hover:border-line-strong" aria-label={`${displayTitle}, ${author}`}>
                <div className="relative aspect-[2/3] overflow-hidden bg-app">
                  {entry.book.cover_url ? (
                    // Dynamic catalogue/storage hosts are intentionally left on native img; remote image configuration is out of scope.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={entry.book.cover_url} alt={displayTitle} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                  ) : <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center"><BookOpen className="h-9 w-9 text-content-muted" aria-hidden="true" /><span className="line-clamp-2 text-xs font-semibold text-content-secondary">{dict.share.noCover}</span></div>}
                </div>
                <div className="min-w-0 space-y-1 p-3"><h2 className="line-clamp-2 break-words text-sm font-semibold leading-snug text-content group-hover:text-action">{displayTitle}</h2><p className="line-clamp-2 break-words text-xs text-content-muted">{author}</p></div>
              </Link>
            );
          })}
        </div>
      )}

      <ShareModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} title={libraryTitle} text={dict.share.publicLibraryShareText.replace('{name}', ownerName)} url={typeof window !== 'undefined' ? window.location.href : ''} dict={dict} shareKind="library" />
    </div>
  );
}
