'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDownUp } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';

type SortOption = 'added_at' | 'title' | 'author' | 'publication_year';

interface SortSelectProps {
  currentSort: SortOption;
  dict: Dictionary;
}

const SORT_OPTIONS: SortOption[] = ['added_at', 'title', 'author', 'publication_year'];

export function SortSelect({ currentSort, dict }: SortSelectProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const sortLabels: Record<SortOption, string> = {
    added_at: dict.sort.recentlyAdded,
    title: dict.sort.titleAZ,
    author: dict.sort.authorAZ,
    publication_year: dict.sort.publicationYear,
  };

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(searchParams.toString());
    const value = e.target.value as SortOption;
    if (value && value !== 'added_at') {
      params.set('sort', value);
    } else {
      params.delete('sort');
    }
    router.push(`/library?${params.toString()}`);
  };

  return (
    <div className="relative flex min-w-0 w-full flex-1 items-center sm:w-40 sm:flex-none" data-testid="sort-select">
      <ArrowDownUp className="pointer-events-none absolute left-3 h-4 w-4 text-content-muted" aria-hidden="true" />
      <select
        data-testid="sort-select-input"
        aria-label={dict.library.sortLabel}
        value={currentSort}
        onChange={handleChange}
        className="h-11 w-full appearance-none truncate rounded-control border border-line bg-surface pl-9 pr-8 text-xs font-medium text-content-secondary transition-colors hover:border-line-strong focus:border-focus focus:outline-none sm:text-sm"
      >
        {SORT_OPTIONS.map((opt) => (
          <option key={opt} value={opt}>
            {sortLabels[opt]}
          </option>
        ))}
      </select>
    </div>
  );
}
