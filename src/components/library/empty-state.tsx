import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Plus, Search } from 'lucide-react';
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
      className="mx-auto my-10 flex max-w-2xl flex-col items-center justify-center space-y-4 rounded-panel border border-line bg-surface px-6 py-14 text-center shadow-card sm:my-12 sm:py-16"
      data-testid="empty-state"
      data-empty-reason={reason}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-card border border-line bg-surface-elevated text-action">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl font-semibold text-content sm:text-2xl">{title}</h2>
        <p className="max-w-md text-sm text-content-muted">{subtitle}</p>
      </div>
      {variant === 'empty' && (
        <Link
          href="/library/add"
          className="inline-flex h-11 items-center gap-2 rounded-control bg-action px-4 text-sm font-semibold text-action-foreground transition-colors hover:bg-action-hover"
          data-testid="empty-state-add-book-button"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {dict.library.addBookButton}
        </Link>
      )}
    </div>
  );
}
