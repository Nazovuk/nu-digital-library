'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Library as LibraryIcon,
  Plus,
  CheckSquare,
  Square,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Share2,
} from 'lucide-react';
import type { Genre, LibraryCategoryWithCount, LibraryEntryWithBook, LibraryQueryParams } from '@/lib/queries/library';
import type { Dictionary, Locale } from '@/lib/utils/i18n';
import { formatBookCount } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';
import { clearLibraryDiscoveryParams, type RatingFilter } from '@/lib/utils/library-discovery';
import { BookCard } from './book-card';
import { StatusFilter } from './status-filter';
import { SearchBar } from './search-bar';
import { SortSelect } from './sort-select';
import { EmptyState } from './empty-state';
import { bulkRemoveLibraryEntriesAction } from '@/lib/actions/library';
import { ShareModal } from '@/components/library/share-modal';
import { LibraryOrganizationFilters } from './library-organization-filters';
import { CategoryManagerDialog } from './category-manager-dialog';

type BookStatus = Database['public']['Enums']['book_status'];

interface LibraryClientViewProps {
  initialEntries: LibraryEntryWithBook[];
  initialSuggestion?: string | null;
  initialCounts: { all: number; read: number; reading: number; want_to_read: number; to_buy: number };
  currentStatus: BookStatus | null;
  currentQuery: string;
  currentSort: LibraryQueryParams['sort'];
  currentCategoryId?: string | null;
  currentGenreId?: string | null;
  currentRating?: RatingFilter | null;
  currentHasNotes?: boolean;
  currentHasQuotes?: boolean;
  categories?: LibraryCategoryWithCount[];
  genres?: Genre[];
  userLocale: Locale;
  dict: Dictionary;
  profileUsername?: string;
  isPublic?: boolean;
}

export function LibraryClientView({
  initialEntries,
  initialSuggestion = null,
  initialCounts,
  currentStatus,
  currentQuery,
  currentSort,
  currentCategoryId = null,
  currentGenreId = null,
  currentRating = null,
  currentHasNotes = false,
  currentHasQuotes = false,
  categories = [],
  genres = [],
  userLocale,
  dict,
  profileUsername,
  isPublic = false,
}: LibraryClientViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showShareModal, setShowShareModal] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [entries, setEntries] = useState<LibraryEntryWithBook[]>(initialEntries);
  const [counts, setCounts] = useState(initialCounts);
  const [prevInitialEntries, setPrevInitialEntries] = useState(initialEntries);

  if (prevInitialEntries !== initialEntries) {
    setPrevInitialEntries(initialEntries);
    setEntries(initialEntries);
    setCounts(initialCounts);
  }

  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const displayedEntries = entries;
  const suggestion = initialSuggestion;

  const clearAllDiscovery = () => {
    const next = clearLibraryDiscoveryParams(new URLSearchParams(searchParams.toString()));
    const query = next.toString();
    router.push(`/library${query ? `?${query}` : ''}`);
  };

  const handleSuggestionClick = (suggestedQuery: string) => {
    const params = new URLSearchParams(window.location.search);
    params.set('q', suggestedQuery);
    router.push(`/library?${params.toString()}`);
  };

  const hasAnyBooks = counts.all > 0;
  const isAllSelected = displayedEntries.length > 0 && selectedEntryIds.length === displayedEntries.length;

  const toggleSelectionMode = () => {
    if (isSelectionMode) {
      setIsSelectionMode(false);
      setSelectedEntryIds([]);
    } else {
      setIsSelectionMode(true);
    }
  };

  const toggleSelectEntry = (id: string) => {
    setSelectedEntryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedEntryIds([]);
    } else {
      setSelectedEntryIds(entries.map((e) => e.id));
    }
  };

  const handleClearSelection = () => {
    setSelectedEntryIds([]);
  };

  const handleExecuteBulkDelete = async () => {
    if (selectedEntryIds.length === 0 || isDeleting) return;

    setIsDeleting(true);
    setToastMessage(null);

    const res = await bulkRemoveLibraryEntriesAction(selectedEntryIds);
    setIsDeleting(false);

    if (res.success) {
      const removedCount = res.removedCount || selectedEntryIds.length;
      const removedSet = new Set(selectedEntryIds);
      const remainingEntries = entries.filter((e) => !removedSet.has(e.id));

      setEntries(remainingEntries);
      setCounts((prev) => ({
        ...prev,
        all: Math.max(0, prev.all - removedCount),
      }));

      setSelectedEntryIds([]);
      setIsSelectionMode(false);
      setIsConfirmingDelete(false);

      setToastMessage({
        type: 'success',
        text: `${removedCount} ${dict.library.bulkDeleteSuccess}`,
      });

      router.refresh();
    } else {
      setToastMessage({
        type: 'error',
        text: res.error || dict.library.bulkDeleteError,
      });
      setIsConfirmingDelete(false);
    }
  };

  return (
    <div className={`space-y-6 ${isSelectionMode ? 'pb-24 sm:pb-0' : ''}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`flex items-center gap-3 p-4 rounded-xl border shadow-xl text-xs font-medium animate-in fade-in duration-150 ${
            toastMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
              : 'bg-red-500/10 border-red-500/30 text-red-400'
          }`}
          role="status"
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span className="flex-1">{toastMessage.text}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Dismiss toast"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Page identity */}
      <div
        className="flex items-start justify-between gap-3 border-b border-line pb-5 sm:items-center sm:pb-6"
        data-testid="library-identity-row"
      >
        <div className="min-w-0 space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-content sm:gap-3 sm:text-3xl">
            <LibraryIcon className="h-6 w-6 flex-shrink-0 text-action sm:h-7 sm:w-7" aria-hidden="true" />
            <span className="truncate">{dict.library.title}</span>
            {hasAnyBooks && (
              <span className="inline-flex flex-shrink-0 items-center rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-content-muted sm:px-2.5 sm:text-xs">
                <span className="sm:hidden">{counts.all}</span>
                <span className="hidden sm:inline">{formatBookCount(counts.all, userLocale)}</span>
              </span>
            )}
          </h1>
          <p className="hidden text-sm text-content-muted sm:block">{dict.library.subtitle}</p>
        </div>

        <Link
          href="/library/add"
          className="inline-flex h-11 flex-shrink-0 items-center gap-2 rounded-control bg-action px-3 text-sm font-semibold text-action-foreground transition-colors hover:bg-action-hover sm:px-4"
          data-testid="add-book-button"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{dict.library.addBookButton}</span>
        </Link>
      </div>

      {/* Status navigation */}
      {hasAnyBooks && (
        <div className="flex min-w-0 items-center gap-3" data-testid="library-status-row">
          <div className="min-w-0 flex-1">
            <StatusFilter currentStatus={currentStatus} dict={dict} counts={counts} />
          </div>
          {profileUsername && (
            <button
              type="button"
              onClick={() => {
                setShowShareModal(true);
              }}
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-control border border-line bg-surface text-content-secondary transition-colors hover:border-line-strong hover:bg-surface-elevated hover:text-content sm:w-auto sm:gap-2 sm:px-3"
              data-testid="share-library-button"
              aria-label={dict.share.shareLibraryButton}
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden text-xs font-semibold sm:inline">{dict.share.shareLibraryButton}</span>
            </button>
          )}
        </div>
      )}
      {!hasAnyBooks && (
        <LibraryOrganizationFilters categories={categories} genres={genres} currentCategoryId={currentCategoryId} currentGenreId={currentGenreId} currentRating={currentRating} currentHasNotes={currentHasNotes} currentHasQuotes={currentHasQuotes} onManageCategories={() => setShowCategoryManager(true)} dict={dict} />
      )}

      {/* Utility toolbar */}
      {hasAnyBooks && (
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap" data-testid="library-utility-toolbar">
          <div className="flex min-w-0 w-full flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <SearchBar currentQuery={currentQuery} dict={dict} />
            </div>
            <div className="flex min-w-0 items-center gap-3 sm:flex-shrink-0">
              <SortSelect currentSort={currentSort || 'added_at'} dict={dict} />
              <button
                type="button"
                onClick={toggleSelectionMode}
                aria-pressed={isSelectionMode}
                className={`inline-flex h-11 flex-shrink-0 items-center gap-2 rounded-control border px-3 text-sm font-semibold transition-colors sm:px-4 ${
                  isSelectionMode
                    ? 'border-action bg-action/10 text-action'
                    : 'border-line bg-surface text-content-secondary hover:border-line-strong hover:bg-surface-elevated hover:text-content'
                }`}
                data-testid="toggle-selection-mode-button"
              >
                <CheckSquare className="h-4 w-4" aria-hidden="true" />
                <span>{dict.library.selectButton}</span>
              </button>
            </div>
          </div>
          <LibraryOrganizationFilters categories={categories} genres={genres} currentCategoryId={currentCategoryId} currentGenreId={currentGenreId} currentRating={currentRating} currentHasNotes={currentHasNotes} currentHasQuotes={currentHasQuotes} onManageCategories={() => setShowCategoryManager(true)} dict={dict} />
        </div>
      )}

      {/* Did You Mean Suggestion Banner */}
      {suggestion && (
        <div
          className="flex items-center gap-2 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-slate-300 shadow-md animate-in fade-in duration-150"
          data-testid="did-you-mean-banner"
        >
          {dict.library.didYouMeanPrefix && <span>{dict.library.didYouMeanPrefix}</span>}
          <button
            type="button"
            onClick={() => handleSuggestionClick(suggestion)}
            className="font-bold text-amber-400 underline hover:text-amber-300 transition-colors cursor-pointer"
            data-testid="did-you-mean-suggestion-button"
          >
            {suggestion}
          </button>
          {dict.library.didYouMeanSuffix && <span>{dict.library.didYouMeanSuffix}</span>}
        </div>
      )}

      {/* Main Content Area */}
      {!hasAnyBooks ? (
        <EmptyState variant="empty" reason="library-empty" dict={dict} />
      ) : displayedEntries.length === 0 ? (
        <EmptyState
          variant="no-results"
          reason={currentQuery ? 'search-empty' : currentStatus || currentCategoryId || currentGenreId || currentRating || currentHasNotes || currentHasQuotes ? 'status-empty' : 'search-empty'}
          dict={dict}
          onClearFilters={clearAllDiscovery}
        />
      ) : (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5 lg:gap-6"
          data-testid="book-grid"
        >
          {displayedEntries.map((entry) => (
            <BookCard
              key={entry.id}
              entryId={entry.id}
              title={entry.book.title}
              authors={entry.authors.map((a) => a.name)}
              publisher={entry.book.publisher}
              publicationYear={entry.book.publication_year}
              addedAt={entry.added_at}
              coverUrl={entry.book.cover_url}
              status={entry.status}
              readAt={entry.read_at}
              dict={dict}
              isSelectionMode={isSelectionMode}
              isSelected={selectedEntryIds.includes(entry.id)}
              onToggleSelect={toggleSelectEntry}
            />
          ))}
        </div>
      )}

      {/* Selection action bar */}
      {isSelectionMode && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-x border-t border-line bg-surface-elevated px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-panel sm:sticky sm:bottom-4 sm:mx-auto sm:max-w-3xl sm:rounded-panel sm:border sm:p-3"
          data-testid="selection-toolbar"
        >
          <div className="mx-auto flex min-w-0 max-w-3xl items-center justify-between gap-2">
            <span
              className="min-w-0 flex-1 truncate text-sm font-semibold text-content"
              data-testid="selected-count-badge"
              role="status"
              aria-live="polite"
            >
              {selectedEntryIds.length} {dict.library.selectedCount}
            </span>

            <button
              type="button"
              onClick={handleSelectAll}
              className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-control border border-line bg-surface text-content-secondary transition-colors hover:bg-surface hover:text-content sm:w-auto sm:gap-2 sm:px-3"
              data-testid="select-all-button"
              aria-label={dict.library.selectAllButton}
            >
              {isAllSelected ? <Square className="h-4 w-4 text-action" aria-hidden="true" /> : <CheckSquare className="h-4 w-4 text-action" aria-hidden="true" />}
              <span className="hidden text-xs font-semibold sm:inline">{dict.library.selectAllButton}</span>
            </button>
            {selectedEntryIds.length > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-surface hover:text-content sm:w-auto sm:px-3"
                data-testid="clear-selection-button"
                aria-label={dict.library.clearSelectionButton}
              >
                <X className="h-4 w-4 sm:hidden" aria-hidden="true" />
                <span className="hidden text-xs font-semibold sm:inline">{dict.library.clearSelectionButton}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleSelectionMode}
              className="inline-flex h-11 flex-shrink-0 items-center justify-center rounded-control px-2.5 text-xs font-semibold text-content-secondary transition-colors hover:bg-surface hover:text-content sm:px-3"
              aria-label={dict.library.cancelSelectionButton}
              data-testid="cancel-selection-mode-button"
            >
              {dict.library.cancelSelectionButton}
            </button>

            {selectedEntryIds.length > 0 && (
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(true)}
                className="inline-flex h-11 flex-shrink-0 items-center gap-1.5 rounded-control bg-danger px-3 text-xs font-bold text-white transition-colors hover:bg-danger-hover"
                data-testid="bulk-delete-button"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{dict.library.bulkDeleteButton}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Single Bulk Delete Confirmation Modal */}
      {isConfirmingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5"
            role="dialog"
            aria-modal="true"
            data-testid="bulk-delete-confirm-dialog"
          >
            <div className="flex items-center gap-3 text-red-400">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-400" />
              </div>
              <h3 className="text-lg font-bold text-white tracking-tight">
                {dict.library.bulkDeleteConfirmTitle}
              </h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {dict.library.bulkDeleteConfirmMessage}
            </p>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs font-semibold text-amber-300 flex items-center justify-between">
              <span>Selected Books to Remove:</span>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-0.5 rounded-full font-bold">
                {selectedEntryIds.length}
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(false)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-xl border border-slate-800 hover:bg-slate-800 transition-colors"
                data-testid="cancel-bulk-delete-button"
              >
                {dict.library.cancelSelectionButton}
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-xl transition-all shadow-md disabled:opacity-50"
                data-testid="confirm-bulk-delete-button"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {dict.library.bulkDeleteButton} ({selectedEntryIds.length})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Library Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={dict.share.shareLibraryTitle}
        text={dict.share.librarySharedDescription}
        url={typeof window !== 'undefined' ? `${window.location.origin}/u/${encodeURIComponent(profileUsername || '')}` : ''}
        dict={dict}
        shareKind="library"
        isShared={isPublic}
        settingsHref={isPublic ? undefined : '/profile#library-sharing'}
      />
      <CategoryManagerDialog open={showCategoryManager} onClose={() => setShowCategoryManager(false)} categories={categories} dict={dict} />
    </div>
  );
}
