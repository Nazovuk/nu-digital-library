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
  SlidersHorizontal,
  Activity,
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
import { bulkOrganizeLibraryEntriesAction } from '@/lib/actions/library';
import { ShareModal } from '@/components/library/share-modal';
import { LibraryOrganizationFilters } from './library-organization-filters';
import { CategoryManagerDialog } from './category-manager-dialog';
import { BulkOrganizeDialog, type BulkOrganizeSelection } from './bulk-organize-dialog';
import { Dialog } from '@/components/ui/dialog';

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
  const [showBulkOrganize, setShowBulkOrganize] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const displayedEntries = entries;
  const selectedEntryIdSet = React.useMemo(() => new Set(selectedEntryIds), [selectedEntryIds]);
  const suggestion = initialSuggestion;
  const discoveryStateKey = [
    currentStatus ?? '',
    currentQuery,
    currentSort ?? 'added_at',
    currentCategoryId ?? '',
    currentGenreId ?? '',
    currentRating ?? '',
    currentHasNotes ? 'notes' : '',
    currentHasQuotes ? 'quotes' : '',
  ].join('|');
  const previousDiscoveryStateKey = React.useRef(discoveryStateKey);

  React.useEffect(() => {
    if (previousDiscoveryStateKey.current !== discoveryStateKey) {
      previousDiscoveryStateKey.current = discoveryStateKey;
      setSelectedEntryIds([]);
      setShowBulkOrganize(false);
      setIsConfirmingDelete(false);
    }
  }, [discoveryStateKey]);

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
  const isAllSelected = displayedEntries.length > 0
    && selectedEntryIds.length === displayedEntries.length
    && displayedEntries.every((entry) => selectedEntryIdSet.has(entry.id));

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

  const categoryName = (categoryId?: string) => categories.find((category) => category.id === categoryId)?.name || '';
  const statusName = (status?: BookStatus) => status ? {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  }[status] : '';

  const handleBulkOrganize = async (selection: BulkOrganizeSelection) => {
    if (selectedEntryIds.length === 0) return false;
    setToastMessage(null);
    let result: Awaited<ReturnType<typeof bulkOrganizeLibraryEntriesAction>>;
    try {
      result = await bulkOrganizeLibraryEntriesAction({
        entryIds: selectedEntryIds,
        action: selection.action,
        categoryId: selection.categoryId,
        status: selection.status,
      });
    } catch {
      setToastMessage({ type: 'error', text: dict.organization.bulkMutationError });
      return false;
    }

    if (!result.success) {
      setToastMessage({
        type: 'error',
        text: result.error === 'invalid_selection'
          ? dict.organization.bulkSelectionInvalid
          : dict.organization.bulkMutationError,
      });
      return false;
    }

    const selectedCategoryName = categoryName(selection.categoryId);
    const selectedStatusName = statusName(selection.status);
    const message = selection.action === 'add_category'
      ? (result.affectedCount > 0 ? dict.organization.bulkCategoryAdded : dict.organization.bulkCategoryAlreadyAdded)
        .replace('{count}', String(result.affectedCount)).replace('{name}', selectedCategoryName)
      : selection.action === 'remove_category'
        ? (result.affectedCount > 0 ? dict.organization.bulkCategoryRemoved : dict.organization.bulkCategoryAlreadyRemoved)
          .replace('{count}', String(result.affectedCount)).replace('{name}', selectedCategoryName)
        : (result.affectedCount > 0 ? dict.organization.bulkStatusChanged : dict.organization.bulkStatusAlreadySet)
          .replace('{count}', String(result.affectedCount)).replace('{status}', selectedStatusName);

    setToastMessage({ type: 'success', text: message });
    setSelectedEntryIds([]);
    setIsSelectionMode(false);
    router.refresh();
    return true;
  };

  const handleExecuteBulkDelete = async () => {
    if (selectedEntryIds.length === 0 || isDeleting) return;

    setIsDeleting(true);
    setToastMessage(null);

    let res: Awaited<ReturnType<typeof bulkOrganizeLibraryEntriesAction>>;
    try {
      res = await bulkOrganizeLibraryEntriesAction({ entryIds: selectedEntryIds, action: 'delete' });
    } catch {
      setIsDeleting(false);
      setIsConfirmingDelete(false);
      setToastMessage({ type: 'error', text: dict.library.bulkDeleteError });
      return;
    }
    setIsDeleting(false);

    if (res.success) {
      const removedCount = res.affectedCount;
      const removedSet = new Set(selectedEntryIds);
      const removedEntries = entries.filter((entry) => removedSet.has(entry.id));
      const remainingEntries = entries.filter((e) => !removedSet.has(e.id));

      setEntries(remainingEntries);
      setCounts((prev) => ({
        ...prev,
        all: Math.max(0, prev.all - removedCount),
        read: Math.max(0, prev.read - removedEntries.filter((entry) => entry.status === 'read').length),
        reading: Math.max(0, prev.reading - removedEntries.filter((entry) => entry.status === 'reading').length),
        want_to_read: Math.max(0, prev.want_to_read - removedEntries.filter((entry) => entry.status === 'want_to_read').length),
        to_buy: Math.max(0, prev.to_buy - removedEntries.filter((entry) => entry.status === 'to_buy').length),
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
        text: res.error === 'invalid_selection' ? dict.organization.bulkSelectionInvalid : dict.library.bulkDeleteError,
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
          <Link
            href="/library/health"
            className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-control border border-line bg-surface text-content-secondary transition-colors hover:border-line-strong hover:bg-surface-elevated hover:text-content sm:w-auto sm:gap-2 sm:px-3"
            data-testid="library-health-link"
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            <span className="hidden text-xs font-semibold sm:inline">{dict.health.navigation}</span>
          </Link>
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
        <div className="flex min-w-0 grid-cols-1 flex-col gap-3 sm:flex-row sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-center" data-testid="library-utility-toolbar">
          <div className="min-w-0">
            <SearchBar currentQuery={currentQuery} dict={dict} />
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:contents" data-testid="library-toolbar-controls">
            <LibraryOrganizationFilters categories={categories} genres={genres} currentCategoryId={currentCategoryId} currentGenreId={currentGenreId} currentRating={currentRating} currentHasNotes={currentHasNotes} currentHasQuotes={currentHasQuotes} onManageCategories={() => setShowCategoryManager(true)} dict={dict} />
            <SortSelect currentSort={currentSort || 'added_at'} dict={dict} />
            <button
              type="button"
              onClick={toggleSelectionMode}
              aria-pressed={isSelectionMode}
              className={`inline-flex h-11 flex-1 flex-shrink-0 items-center justify-center gap-2 rounded-control border px-2 text-sm font-semibold transition-colors sm:w-auto sm:flex-none sm:px-4 ${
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
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 lg:gap-5"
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
              isSelected={selectedEntryIdSet.has(entry.id)}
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
          <div className="mx-auto flex min-w-0 max-w-3xl flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-2 sm:flex-1">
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
            </div>

            <div className="grid min-w-0 grid-cols-3 gap-2 sm:flex sm:flex-shrink-0">
              {selectedEntryIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBulkOrganize(true)}
                  className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-control bg-action px-2 text-xs font-bold text-action-foreground transition-colors hover:bg-action-hover sm:px-3"
                  data-testid="bulk-organize-button"
                >
                  <SlidersHorizontal className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                  <span className="truncate">{dict.library.organizeSelectedButton}</span>
                </button>
              )}
              {selectedEntryIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(true)}
                  className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-control bg-danger px-2 text-xs font-bold text-white transition-colors hover:bg-danger-hover sm:px-3"
                  data-testid="bulk-delete-button"
                >
                  <Trash2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                  <span className="truncate">{dict.library.bulkDeleteButton}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleSelectionMode}
                className="inline-flex h-11 min-w-0 items-center justify-center rounded-control px-2 text-xs font-semibold text-content-secondary transition-colors hover:bg-surface hover:text-content sm:px-3"
                aria-label={dict.library.cancelSelectionButton}
                data-testid="cancel-selection-mode-button"
              >
                {dict.library.cancelSelectionButton}
              </button>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={isConfirmingDelete}
        onClose={() => {
          if (!isDeleting) setIsConfirmingDelete(false);
        }}
        titleId="bulk-delete-title"
        descriptionId="bulk-delete-description"
        panelClassName="max-w-md p-5 sm:p-6"
        testId="bulk-delete-confirm-dialog"
      >
          <div className="space-y-5">
            <div className="flex items-center gap-3 text-red-400">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-5 h-5 text-red-400" aria-hidden="true" />
              </div>
              <h3 id="bulk-delete-title" className="text-lg font-bold text-white tracking-tight">
                {dict.library.bulkDeleteConfirmTitle}
              </h3>
            </div>

            <p id="bulk-delete-description" className="text-xs text-slate-300 leading-relaxed">
              {dict.library.bulkDeleteConfirmMessage}
            </p>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs font-semibold text-amber-300">
              {dict.library.bulkDeleteConfirmCount.replace('{count}', String(selectedEntryIds.length))}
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
      </Dialog>

      {showBulkOrganize ? (
        <BulkOrganizeDialog
          open
          onClose={() => setShowBulkOrganize(false)}
          selectedCount={selectedEntryIds.length}
          categories={categories}
          dict={dict}
          onApply={handleBulkOrganize}
        />
      ) : null}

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
