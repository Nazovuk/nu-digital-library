'use client';

import React from 'react';
import Link from 'next/link';
import { BookCheck, ExternalLink, X, GitMerge, PlusCircle } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { Database } from '@/types/database';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';

type BookStatus = Database['public']['Enums']['book_status'];

interface DuplicateDialogProps {
  isOpen: boolean;
  onClose: () => void;
  dict: Dictionary;
  bookTitle?: string;
  authorName?: string;
  coverUrl?: string | null;
  currentStatus?: BookStatus | string | null;
  entryId?: string | null;
  isAmbiguous?: boolean;
  onSelectSameWork?: () => void;
  onSelectDifferentWork?: () => void;
}

export function DuplicateDialog({
  isOpen,
  onClose,
  dict,
  bookTitle,
  authorName,
  coverUrl,
  currentStatus,
  entryId,
  isAmbiguous,
  onSelectSameWork,
  onSelectDifferentWork,
}: DuplicateDialogProps) {
  if (!isOpen) return null;

  const displayTitle = normalizeBookTitle(bookTitle);

  const statusLabel =
    currentStatus === 'read'
      ? dict.status.read
      : currentStatus === 'reading'
      ? dict.status.reading
      : currentStatus === 'to_buy'
      ? (dict.status.toBuy || 'To Buy')
      : dict.status.wantToRead;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6"
        role="dialog"
        aria-modal="true"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500"
          aria-label={dict.duplicateModal.closeButton}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4">
          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400">
            <BookCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1 pr-6">
            <h3 className="text-lg font-bold text-white tracking-tight">
              {isAmbiguous ? 'Possible Duplicate Work' : dict.duplicateModal.title}
            </h3>
            <p className="text-xs text-slate-400">
              {isAmbiguous
                ? 'Is this the same work in a different language or edition, or a completely different work?'
                : dict.duplicateModal.message}
            </p>
          </div>
        </div>

        {displayTitle && (
          <div className="flex items-center gap-4 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt={displayTitle}
                className="w-12 h-16 object-cover rounded-md shadow-sm border border-slate-700/50"
              />
            ) : (
              <div className="w-12 h-16 bg-slate-800 rounded-md border border-slate-700/50 flex items-center justify-center text-slate-500 text-xs">
                No Cover
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-semibold text-white truncate">{displayTitle}</h4>
              {authorName && <p className="text-xs text-slate-400 truncate">{authorName}</p>}
              {currentStatus && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-medium">
                  <span>{dict.duplicateModal.currentStatusLabel}:</span>
                  <span className="font-semibold">{statusLabel}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {isAmbiguous ? (
          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={onSelectSameWork}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md shadow-amber-500/10"
            >
              <GitMerge className="w-4 h-4" />
              <span>Same Work (Link Edition/Language)</span>
            </button>
            <button
              onClick={onSelectDifferentWork}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition-all"
            >
              <PlusCircle className="w-4 h-4 text-slate-400" />
              <span>Different Work (Add as Distinct Entry)</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors rounded-xl border border-slate-800 hover:bg-slate-800"
            >
              {dict.duplicateModal.closeButton}
            </button>
            {entryId && (
              <Link
                href={`/library`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md shadow-amber-500/10"
              >
                <span>{dict.duplicateModal.viewBookButton}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
