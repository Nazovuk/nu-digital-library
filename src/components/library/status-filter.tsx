'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

interface StatusFilterProps {
  currentStatus: BookStatus | null;
  dict: Dictionary;
  counts?: { all: number; read: number; reading: number; want_to_read: number; to_buy: number };
}

const STATUSES: { key: BookStatus | null; dictKey: 'filterAll' | 'filterRead' | 'filterReading' | 'filterWantToRead' | 'filterToBuy' }[] = [
  { key: null, dictKey: 'filterAll' },
  { key: 'read', dictKey: 'filterRead' },
  { key: 'reading', dictKey: 'filterReading' },
  { key: 'want_to_read', dictKey: 'filterWantToRead' },
  { key: 'to_buy', dictKey: 'filterToBuy' },
];

export function StatusFilter({ currentStatus, dict, counts }: StatusFilterProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleStatusChange = (status: BookStatus | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (status) {
      params.set('status', status);
    } else {
      params.delete('status');
    }
    router.push(`/library?${params.toString()}`);
  };

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none text-xs sm:text-sm font-medium" data-testid="status-filter">
      {STATUSES.map(({ key, dictKey }) => {
        const isActive = currentStatus === key;
        const count = counts
          ? key === null
            ? counts.all
            : counts[key as keyof typeof counts]
          : undefined;

        return (
          <button
            key={dictKey}
            type="button"
            onClick={() => handleStatusChange(key)}
            data-testid={`status-filter-${key ?? 'all'}`}
            data-status={key ?? 'all'}
            data-count={count}
            aria-pressed={isActive}
            className={`px-4 py-2 rounded-xl font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/10'
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            {dict.library[dictKey]}
            {count !== undefined && (
              <span className={`ml-1.5 text-[10px] ${isActive ? 'text-slate-950/60' : 'text-slate-600'}`}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
