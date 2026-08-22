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
    <div className="relative inline-flex items-center" data-testid="sort-select">
      <ArrowDownUp className="absolute left-3 h-3.5 w-3.5 text-slate-500 pointer-events-none" />
      <select
        data-testid="sort-select-input"
        aria-label={dict.library.sortLabel}
        value={currentSort}
        onChange={handleChange}
        className="appearance-none rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-9 pr-8 text-xs sm:text-sm font-medium text-slate-300 transition-colors focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer"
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
