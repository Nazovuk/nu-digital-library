'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import type { LibraryEntryWithBook, LibraryQueryParams } from '@/lib/queries/library';
import type { Dictionary, Locale } from '@/lib/utils/i18n';
import { formatBookCount } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';
import { BookCard } from './book-card';
import { StatusFilter } from './status-filter';
import { SearchBar } from './search-bar';
import { SortSelect } from './sort-select';
import { EmptyState } from './empty-state';
import { bulkRemoveLibraryEntriesAction } from '@/lib/actions/library';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import { ShareModal } from '@/components/library/share-modal';

type BookStatus = Database['public']['Enums']['book_status'];

interface LibraryClientViewProps {
  initialEntries: LibraryEntryWithBook[];
  initialCounts: { all: number; read: number; reading: number; want_to_read: number; to_buy: number };
  currentStatus: BookStatus | null;
  currentQuery: string;
  currentSort: LibraryQueryParams['sort'];
  userLocale: Locale;
  dict: Dictionary;
  profileUsername?: string;
  isPublic?: boolean;
}

export function LibraryClientView({
  initialEntries,
  initialCounts,
  currentStatus,
  currentQuery,
  currentSort,
  userLocale,
  dict,
  profileUsername,
  isPublic = false,
}: LibraryClientViewProps) {
  const router = useRouter();
  const [showShareModal, setShowShareModal] = useState(false);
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

  const searchResult = React.useMemo(() => {
    return filterAndRankLibraryEntries(entries, currentQuery, (e) => ({
      title: e.book.title,
      subtitle: e.book.subtitle,
      authors: e.authors.map((a) => a.name),
      publisher: e.book.publisher,
    }));
  }, [entries, currentQuery]);

  const displayedEntries = searchResult.matches;
  const suggestion = searchResult.suggestion;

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
    <div className="space-y-6">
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

      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <LibraryIcon className="w-7 h-7 text-amber-500 flex-shrink-0" />
            <span>{dict.library.title}</span>
            {hasAnyBooks && (
              <span className="text-xs font-normal text-slate-500 bg-slate-800/60 border border-slate-700/50 rounded-full px-2.5 py-0.5 ml-1 whitespace-nowrap">
                {formatBookCount(counts.all, userLocale)}
              </span>
            )}
          </h1>
          <p className="text-sm text-slate-400">{dict.library.subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          {profileUsername && (
            <button
              type="button"
              onClick={() => {
                if (!isPublic) {
                  setToastMessage({
                    type: 'success', // Calm slate/info toast treatment
                    text: userLocale === 'tr'
                      ? 'Kütüphane paylaşımı kapalı. Tüm koleksiyonunuzu paylaşmak için Profil Ayarlarından kütüphanenizi herkese açık yapın.'
                      : 'Library sharing is off. Make your library public in Profile Settings to share the full collection.',
                  });
                  return;
                }
                const url = `${window.location.origin}/u/${encodeURIComponent(profileUsername)}`;
                if (typeof navigator !== 'undefined' && navigator.share) {
                  navigator.share({
                    title: dict.share.shareLibraryTitle,
                    text: 'Explore my digital library collection.',
                    url,
                  }).catch(() => setShowShareModal(true));
                } else {
                  setShowShareModal(true);
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/30 transition-all cursor-pointer shadow-sm"
              data-testid="share-library-button"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden sm:inline">{dict.share.shareLibraryButton}</span>
            </button>
          )}

          {hasAnyBooks && (
            <button
              type="button"
              onClick={toggleSelectionMode}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                isSelectionMode
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 ring-1 ring-amber-500/30'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800 hover:text-white'
              }`}
              data-testid="toggle-selection-mode-button"
            >
              <CheckSquare className="w-4 h-4 text-amber-400" />
              <span>{isSelectionMode ? dict.library.cancelSelectionButton : dict.library.selectButton}</span>
            </button>
          )}

          <Link
            href="/library/add"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded-xl transition-all duration-150 shadow-md shadow-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            data-testid="add-book-button"
          >
            <Plus className="w-4 h-4" />
            <span>{dict.library.addBookButton}</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Controls */}
      {hasAnyBooks && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <StatusFilter currentStatus={currentStatus} dict={dict} counts={counts} />
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="flex-1 md:w-64">
              <SearchBar currentQuery={currentQuery} dict={dict} />
            </div>
            <SortSelect currentSort={currentSort || 'added_at'} dict={dict} />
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
        <EmptyState variant="empty" dict={dict} />
      ) : displayedEntries.length === 0 ? (
        <EmptyState variant="no-results" dict={dict} />
      ) : (
        <div
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5 lg:gap-6"
          data-testid="book-grid"
        >
          {displayedEntries.map((entry) => (
            <BookCard
              key={entry.id}
              entryId={entry.id}
              title={entry.book.title}
              authors={entry.authors.map((a) => a.name)}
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

      {/* Sticky Selection Toolbar (Active when Selection Mode is ON) */}
      {isSelectionMode && (
        <div
          className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto z-40 bg-slate-900/95 border border-slate-800 backdrop-blur-xl shadow-2xl rounded-2xl p-3.5 flex items-center justify-between gap-3 animate-in slide-in-from-bottom duration-200"
          data-testid="selection-toolbar"
        >
          <div className="flex items-center gap-2">
            <button
              onClick={handleSelectAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-lg border border-slate-700 transition-colors"
              data-testid="select-all-button"
            >
              {isAllSelected ? <Square className="w-3.5 h-3.5 text-amber-400" /> : <CheckSquare className="w-3.5 h-3.5 text-amber-400" />}
              <span>{dict.library.selectAllButton}</span>
            </button>
            {selectedEntryIds.length > 0 && (
              <button
                onClick={handleClearSelection}
                className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                data-testid="clear-selection-button"
              >
                {dict.library.clearSelectionButton}
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-amber-400 whitespace-nowrap" data-testid="selected-count-badge">
              {selectedEntryIds.length} {dict.library.selectedCount}
            </span>

            <button
              disabled={selectedEntryIds.length === 0}
              onClick={() => setIsConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-xl transition-all shadow-md disabled:opacity-40 disabled:cursor-not-allowed"
              data-testid="bulk-delete-button"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{dict.library.bulkDeleteButton}</span>
            </button>

            <button
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedEntryIds([]);
              }}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
              aria-label="Cancel selection mode"
              data-testid="cancel-selection-mode-button"
            >
              <X className="w-4 h-4" />
            </button>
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
        text="Explore my digital book library collection."
        url={typeof window !== 'undefined' ? `${window.location.origin}/u/${encodeURIComponent(profileUsername || '')}` : ''}
        dict={dict}
      />
    </div>
  );
}
