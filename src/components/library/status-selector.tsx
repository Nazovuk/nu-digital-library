'use client';

import * as React from 'react';
import type { Database } from '@/types/database';
import type { Dictionary } from '@/lib/utils/i18n';

type BookStatus = Database['public']['Enums']['book_status'];

interface StatusSelectorProps {
  value: BookStatus;
  onChange: (status: BookStatus) => void;
  dict: Dictionary;
  disabled?: boolean;
}

const STATUSES: BookStatus[] = ['want_to_read', 'reading', 'read', 'to_buy'];

const STATUS_ACTIVE: Record<BookStatus, string> = {
  read: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  reading: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
  want_to_read: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40',
  to_buy: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
};

export function StatusSelector({ value, onChange, dict, disabled }: StatusSelectorProps) {
  const labels: Record<BookStatus, string> = {
    read: dict.status.read,
    reading: dict.status.reading,
    want_to_read: dict.status.wantToRead,
    to_buy: dict.status.toBuy,
  };

  return (
    <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/60 p-1 gap-1" data-testid="status-selector">
      {STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          disabled={disabled}
          onClick={() => onChange(status)}
          className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 cursor-pointer disabled:cursor-not-allowed ${
            value === status
              ? `${STATUS_ACTIVE[status]} border`
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
          }`}
        >
          {labels[status]}
        </button>
      ))}
    </div>
  );
}
