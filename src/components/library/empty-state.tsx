import * as React from 'react';
import { BookOpen, Search } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';

interface EmptyStateProps {
  variant: 'empty' | 'no-results';
  reason: 'library-empty' | 'status-empty' | 'search-empty';
  dict: Dictionary;
}

export function EmptyState({ variant, reason, dict }: EmptyStateProps) {
  const title = variant === 'empty' ? dict.library.emptyTitle : dict.library.noResultsTitle;
  const subtitle = variant === 'empty' ? dict.library.emptySubtitle : dict.library.noResultsSubtitle;
  const Icon = variant === 'empty' ? BookOpen : Search;

  return (
    <div
      className="my-12 py-16 px-6 bg-slate-900/40 backdrop-blur-md border border-slate-800/80 rounded-3xl text-center flex flex-col items-center justify-center space-y-4 max-w-2xl mx-auto shadow-2xl"
      data-testid="empty-state"
      data-empty-reason={reason}
    >
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-700/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-inner">
        <Icon className="w-8 h-8" />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-semibold text-slate-100">{title}</h2>
        <p className="text-sm text-slate-400 max-w-md">{subtitle}</p>
      </div>
    </div>
  );
}
