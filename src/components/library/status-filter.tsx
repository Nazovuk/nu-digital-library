'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BarChart3 } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import { bookStatusToneClass, type BookStatus } from '@/lib/ui/book-status';

interface StatusFilterProps {
  currentStatus: BookStatus | null;
  dict: Dictionary;
  counts?: { all: number; read: number; reading: number; want_to_read: number; to_buy: number };
  insightsActive?: boolean;
}

const STATUSES: { key: BookStatus | null; dictKey: 'filterAll' | 'filterRead' | 'filterReading' | 'filterWantToRead' | 'filterToBuy' }[] = [
  { key: null, dictKey: 'filterAll' },
  { key: 'read', dictKey: 'filterRead' },
  { key: 'reading', dictKey: 'filterReading' },
  { key: 'want_to_read', dictKey: 'filterWantToRead' },
  { key: 'to_buy', dictKey: 'filterToBuy' },
];

export function StatusFilter({ currentStatus, dict, counts, insightsActive = false }: StatusFilterProps) {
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
    <nav
      className="flex items-center gap-2 overflow-x-auto overscroll-x-contain py-1 scrollbar-none"
      data-testid="status-filter"
      aria-label={dict.library.title}
    >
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
            aria-current={isActive ? 'page' : undefined}
            className={`h-11 flex-shrink-0 whitespace-nowrap rounded-control border px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
              isActive
                ? key === null
                  ? 'border-action bg-action text-action-foreground'
                  : bookStatusToneClass(key)
                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
            }`}
          >
            {dict.library[dictKey]}
            {count !== undefined && (
              <span
                className={`ml-1.5 text-[10px] ${
                  isActive && key === null ? 'text-slate-950/60' : 'opacity-70'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
      <Link
        href="/library/insights"
        aria-current={insightsActive ? 'page' : undefined}
        data-testid="library-insights-link"
        className={`inline-flex h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control border px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
          insightsActive
            ? 'border-action bg-action/10 text-action'
            : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
        }`}
      >
        <BarChart3 className="h-4 w-4" aria-hidden="true" />
        {dict.insights.title}
      </Link>
    </nav>
  );
}
