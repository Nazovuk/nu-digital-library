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
  const currentCategory = categories.find(({ id }) => id === currentCategoryId);
  const currentGenre = genres.find(({ id }) => id === currentGenreId);
  const activeCount = [currentCategory, currentGenre, currentRating, currentHasNotes, currentHasQuotes].filter(Boolean).length;

  React.useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open]);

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
    <div className="space-y-3" data-testid="library-organization-filters">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="library-filter-panel"
        className="inline-flex h-11 items-center gap-2 rounded-control border border-line bg-surface px-3 text-sm font-semibold text-content-secondary hover:border-line-strong hover:bg-surface-elevated hover:text-content"
        data-testid="library-filters-button"
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {dict.discovery.filtersButton}
        {activeCount > 0 && <span className="rounded-full bg-action px-2 py-0.5 text-xs text-action-foreground" aria-label={dict.discovery.activeFilterCount.replace('{count}', String(activeCount))}>{activeCount}</span>}
      </button>

      {open && (
        <div id="library-filter-panel" className="grid min-w-0 grid-cols-1 gap-3 rounded-panel border border-line bg-surface p-3 shadow-card min-[360px]:grid-cols-2 lg:grid-cols-3" data-testid="library-filter-panel">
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
          <button type="button" onClick={onManageCategories} className="inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line bg-app px-3 text-sm font-semibold text-content-secondary hover:bg-surface-elevated hover:text-content" data-testid="manage-categories-button"><FolderKanban className="h-4 w-4" aria-hidden="true" />{dict.organization.manageCategories}</button>
        </div>
      )}

      {activeCount > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={dict.discovery.activeFiltersLabel} data-testid="active-organization-filters">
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
