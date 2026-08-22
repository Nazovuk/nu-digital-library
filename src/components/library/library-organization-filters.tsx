'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { FolderKanban, Tags, X } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Genre, LibraryCategoryWithCount } from '@/lib/queries/library';

interface LibraryOrganizationFiltersProps {
  categories: LibraryCategoryWithCount[];
  genres: Genre[];
  currentCategoryId: string | null;
  currentGenreId: string | null;
  onManageCategories: () => void;
  dict: Dictionary;
}

export function LibraryOrganizationFilters({
  categories,
  genres,
  currentCategoryId,
  currentGenreId,
  onManageCategories,
  dict,
}: LibraryOrganizationFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentCategory = categories.find((category) => category.id === currentCategoryId);
  const currentGenre = genres.find((genre) => genre.id === currentGenreId);

  const updateFilter = (key: 'category' | 'genre', value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const query = params.toString();
    router.push(`/library${query ? `?${query}` : ''}`);
  };

  return (
    <div className="space-y-3" data-testid="library-organization-filters">
      <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:flex lg:flex-wrap">
        <label className="relative min-w-0 lg:w-52">
          <span className="sr-only">{dict.organization.categoryLabel}</span>
          <FolderKanban className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
          <select
            value={currentCategoryId || ''}
            onChange={(event) => updateFilter('category', event.target.value)}
            className="h-11 w-full appearance-none truncate rounded-control border border-line bg-surface pl-9 pr-8 text-sm font-medium text-content-secondary"
            data-testid="category-filter-select"
          >
            <option value="">{dict.organization.allCategories}</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>

        <label className="relative min-w-0 lg:w-52">
          <span className="sr-only">{dict.organization.genreLabel}</span>
          <Tags className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
          <select
            value={currentGenreId || ''}
            onChange={(event) => updateFilter('genre', event.target.value)}
            className="h-11 w-full appearance-none truncate rounded-control border border-line bg-surface pl-9 pr-8 text-sm font-medium text-content-secondary"
            data-testid="genre-filter-select"
          >
            <option value="">{dict.organization.allGenres}</option>
            {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
          </select>
        </label>

        <button
          type="button"
          onClick={onManageCategories}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line bg-surface px-3 text-sm font-semibold text-content-secondary hover:bg-surface-elevated hover:text-content min-[360px]:col-span-2 lg:col-span-1"
          data-testid="manage-categories-button"
        >
          <FolderKanban className="h-4 w-4" aria-hidden="true" />
          {dict.organization.manageCategories}
        </button>
      </div>

      {(currentCategory || currentGenre) && (
        <div className="flex flex-wrap gap-2" aria-label={dict.library.noResultsSubtitle} data-testid="active-organization-filters">
          {currentCategory && (
            <button type="button" onClick={() => updateFilter('category', '')} aria-label={dict.organization.clearFilter.replace('{name}', currentCategory.name)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-action/40 bg-action/10 px-3 text-xs font-semibold text-action">
              {dict.organization.activeCategory.replace('{name}', currentCategory.name)}
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {currentGenre && (
            <button type="button" onClick={() => updateFilter('genre', '')} aria-label={dict.organization.clearFilter.replace('{name}', currentGenre.name)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-semibold text-content-secondary">
              {dict.organization.activeGenre.replace('{name}', currentGenre.name)}
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
