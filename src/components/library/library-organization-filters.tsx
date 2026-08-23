'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FolderKanban, SlidersHorizontal, Tags, X } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Genre, LibraryCategoryWithCount } from '@/lib/queries/library';
import {
  clearLibraryDiscoveryParams,
  RATING_FILTER_VALUES,
  type RatingFilter,
} from '@/lib/utils/library-discovery';

interface LibraryOrganizationFiltersProps {
  categories: LibraryCategoryWithCount[];
  genres: Genre[];
  currentCategoryId: string | null;
  currentGenreId: string | null;
  currentRating?: RatingFilter | null;
  currentHasNotes?: boolean;
  currentHasQuotes?: boolean;
  onManageCategories: () => void;
  dict: Dictionary;
}

type FilterKey = 'category' | 'genre' | 'rating' | 'has_notes' | 'has_quotes';

export function LibraryOrganizationFilters({
  categories,
  genres,
  currentCategoryId,
  currentGenreId,
  currentRating = null,
  currentHasNotes = false,
  currentHasQuotes = false,
  onManageCategories,
  dict,
}: LibraryOrganizationFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const currentCategory = categories.find(({ id }) => id === currentCategoryId);
  const currentGenre = genres.find(({ id }) => id === currentGenreId);
  const activeCount = [currentCategory, currentGenre, currentRating, currentHasNotes, currentHasQuotes].filter(Boolean).length;

  const closePopover = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const focusTimer = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>('select, button')?.focus();
    });
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePopover();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) closePopover();
    };
    document.addEventListener('keydown', handleEscape);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [closePopover, open]);

  const pushParams = (params: URLSearchParams) => {
    const query = params.toString();
    router.push(`/library${query ? `?${query}` : ''}`);
  };

  const updateFilter = (key: FilterKey, value: string | boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value === true) params.set(key, 'true');
    else if (typeof value === 'string' && value) params.set(key, value);
    else params.delete(key);
    pushParams(params);
  };

  const clearAll = () => pushParams(clearLibraryDiscoveryParams(new URLSearchParams(searchParams.toString())));
  const ratingLabels: Record<RatingFilter, string> = {
    '5': dict.discovery.ratingFive,
    '4plus': dict.discovery.ratingFourPlus,
    '3plus': dict.discovery.ratingThreePlus,
    '2plus': dict.discovery.ratingTwoPlus,
    '1plus': dict.discovery.ratingOnePlus,
    unrated: dict.discovery.ratingUnrated,
  };

  return (
    <div className="relative min-w-0" data-testid="library-organization-filters">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="library-filter-panel"
        className={`inline-flex h-11 items-center gap-2 rounded-control border px-3 text-sm font-semibold transition-colors ${activeCount > 0 ? 'border-action bg-action/10 text-action' : 'border-line bg-surface text-content-secondary hover:border-line-strong hover:bg-surface-elevated hover:text-content'}`}
        data-testid="library-filters-button"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {dict.discovery.filtersButton}
        {activeCount > 0 && <span className="rounded-full bg-action px-2 py-0.5 text-xs text-action-foreground" aria-label={dict.discovery.activeFilterCount.replace('{count}', String(activeCount))}>{activeCount}</span>}
      </button>

      {open && (
        <div
          ref={panelRef}
          id="library-filter-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="library-filter-panel-title"
          className="absolute left-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-panel border border-line bg-surface p-3 shadow-panel max-[479px]:fixed max-[479px]:inset-x-3 max-[479px]:bottom-3 max-[479px]:top-auto max-[479px]:mt-0 max-[479px]:max-h-[calc(100dvh-1.5rem)] max-[479px]:w-auto"
          data-testid="library-filter-panel"
        >
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-3">
            <h2 id="library-filter-panel-title" className="text-sm font-semibold text-content">{dict.discovery.filtersButton}</h2>
            <button type="button" onClick={clearAll} disabled={activeCount === 0} className="min-h-9 rounded-control px-2 text-xs font-semibold text-content-muted hover:bg-surface-elevated hover:text-content disabled:cursor-not-allowed disabled:opacity-40" aria-label={dict.library.clearAllFilters} data-testid="clear-all-discovery-filters-panel">{dict.library.clearAllFilters}</button>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <label className="relative min-w-0">
              <span className="sr-only">{dict.organization.categoryLabel}</span>
              <FolderKanban className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
              <select value={currentCategoryId || ''} onChange={(event) => updateFilter('category', event.target.value)} className="h-11 w-full appearance-none truncate rounded-control border border-line bg-app pl-9 pr-8 text-sm font-medium text-content-secondary" data-testid="category-filter-select">
                <option value="">{dict.organization.allCategories}</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>

            <label className="relative min-w-0">
              <span className="sr-only">{dict.organization.genreLabel}</span>
              <Tags className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
              <select value={currentGenreId || ''} onChange={(event) => updateFilter('genre', event.target.value)} className="h-11 w-full appearance-none truncate rounded-control border border-line bg-app pl-9 pr-8 text-sm font-medium text-content-secondary" data-testid="genre-filter-select">
                <option value="">{dict.organization.allGenres}</option>
                {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
              </select>
            </label>

            <label className="min-w-0">
              <span className="sr-only">{dict.discovery.ratingLabel}</span>
              <select value={currentRating || ''} onChange={(event) => updateFilter('rating', event.target.value)} className="h-11 w-full appearance-none truncate rounded-control border border-line bg-app px-3 text-sm font-medium text-content-secondary" data-testid="rating-filter-select">
                <option value="">{dict.discovery.ratingAny}</option>
                {RATING_FILTER_VALUES.map((rating) => <option key={rating} value={rating}>{ratingLabels[rating]}</option>)}
              </select>
            </label>

            <button type="button" aria-pressed={currentHasNotes} onClick={() => updateFilter('has_notes', !currentHasNotes)} className={`h-11 rounded-control border px-3 text-sm font-semibold ${currentHasNotes ? 'border-action bg-action/10 text-action' : 'border-line bg-app text-content-secondary'}`} data-testid="has-notes-filter">{dict.discovery.hasNotes}</button>
            <button type="button" aria-pressed={currentHasQuotes} onClick={() => updateFilter('has_quotes', !currentHasQuotes)} className={`h-11 rounded-control border px-3 text-sm font-semibold ${currentHasQuotes ? 'border-action bg-action/10 text-action' : 'border-line bg-app text-content-secondary'}`} data-testid="has-quotes-filter">{dict.discovery.hasQuotes}</button>
          </div>

          <div className="mt-3 border-t border-line pt-3">
            <button type="button" onClick={() => { closePopover(); onManageCategories(); }} className="inline-flex h-11 items-center gap-2 rounded-control px-2 text-xs font-semibold text-content-muted hover:bg-surface-elevated hover:text-content" data-testid="manage-categories-button"><FolderKanban className="h-4 w-4" aria-hidden="true" />{dict.organization.manageCategories}</button>
          </div>
        </div>
      )}

      {activeCount > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label={dict.discovery.activeFiltersLabel} data-testid="active-organization-filters">
          {currentCategory && <FilterChip label={dict.organization.activeCategory.replace('{name}', currentCategory.name)} clearLabel={dict.organization.clearFilter.replace('{name}', currentCategory.name)} onClear={() => updateFilter('category', '')} />}
          {currentGenre && <FilterChip label={dict.organization.activeGenre.replace('{name}', currentGenre.name)} clearLabel={dict.organization.clearFilter.replace('{name}', currentGenre.name)} onClear={() => updateFilter('genre', '')} />}
          {currentRating && <FilterChip label={dict.discovery.activeRating.replace('{rating}', ratingLabels[currentRating])} clearLabel={dict.discovery.clearRating} onClear={() => updateFilter('rating', '')} />}
          {currentHasNotes && <FilterChip label={dict.discovery.hasNotes} clearLabel={dict.discovery.clearNotes} onClear={() => updateFilter('has_notes', false)} />}
          {currentHasQuotes && <FilterChip label={dict.discovery.hasQuotes} clearLabel={dict.discovery.clearQuotes} onClear={() => updateFilter('has_quotes', false)} />}
          <button type="button" onClick={clearAll} className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold text-content-muted hover:bg-surface-elevated hover:text-content" aria-label={dict.library.clearAllFilters} data-testid="clear-all-discovery-filters">{dict.library.clearAllFilters}</button>
        </div>
      )}
    </div>
  );
}

function FilterChip({ label, clearLabel, onClear }: { label: string; clearLabel: string; onClear: () => void }) {
  return (
    <button type="button" onClick={onClear} aria-label={clearLabel} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-action/40 bg-action/10 px-3 text-xs font-semibold text-action">
      {label}<X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
