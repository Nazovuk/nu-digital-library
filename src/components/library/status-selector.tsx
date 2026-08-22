'use client';

import * as React from 'react';
import type { Dictionary } from '@/lib/utils/i18n';
import { bookStatusToneClass, type BookStatus } from '@/lib/ui/book-status';

interface StatusSelectorProps {
  value: BookStatus;
  onChange: (status: BookStatus) => void;
  dict: Dictionary;
  disabled?: boolean;
}

const STATUSES: BookStatus[] = ['want_to_read', 'reading', 'read', 'to_buy'];

export function StatusSelector({ value, onChange, dict, disabled }: StatusSelectorProps) {
  const labels: Record<BookStatus, string> = {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  };

  return (
    <div
      className="grid w-full grid-cols-2 gap-1 rounded-card border border-line bg-surface p-1 sm:inline-flex sm:w-auto"
      data-testid="status-selector"
    >
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          disabled={disabled}
          onClick={() => onChange(status)}
          aria-pressed={value === status}
          className={`min-h-11 px-3 py-2 rounded-control text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
            value === status
              ? bookStatusToneClass(status)
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
          }`}
        >
          {labels[status]}
        </button>
      ))}
    </div>
  );
}
