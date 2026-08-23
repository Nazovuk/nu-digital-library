'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookPlus, Loader2, Check, AlertCircle, Upload } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { BookCandidate } from '@/lib/services/books/types';
import { bookStatusToneClass, type BookStatus } from '@/lib/ui/book-status';
import { addIdentifiedBookAction } from '@/lib/actions/library';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { isGenuineDescription } from '@/lib/services/books/normalization';

interface BookCandidateConfirmationProps {
  candidate: BookCandidate;
  dict: Dictionary;
  onSuccess: (result: { entryId: string; alreadyInLibrary: boolean; existingStatus?: string }) => void;
  onCancel?: () => void;
  userCapturedCoverPath?: string | null;
  scannedIsbn?: string | null;
}

export function BookCandidateConfirmation({
  candidate,
  dict,
  onSuccess,
  onCancel,
  userCapturedCoverPath,
  scannedIsbn,
}: BookCandidateConfirmationProps) {
  const [selectedStatus, setSelectedStatus] = useState<BookStatus>('want_to_read');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverImportFailed, setCoverImportFailed] = useState(false);

  const displayTitle = normalizeBookTitle(candidate.title);
  const displayCover = userCapturedCoverPath ? null : candidate.coverUrl;
  const displayIsbn = scannedIsbn || candidate.isbn13 || candidate.isbn10;

  const handleConfirmAdd = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    setCoverImportFailed(false);

    try {
      const res = await addIdentifiedBookAction({
        candidate: candidate,
        provider: candidate.provider,
        providerId: candidate.providerId,
        selectedIsbn: scannedIsbn || candidate.isbn13 || candidate.isbn10 || null,
        status: selectedStatus,
        readingStatus: selectedStatus,
        userCapturedCoverPath: userCapturedCoverPath || null,
        candidateCoverUrl: candidate.coverUrl || null,
        overrideTitle: candidate.title,
        overrideAuthor: candidate.authors[0] || null,
      });

      if (!res.success) {
        if (res.coverImportFailed) {
          setCoverImportFailed(true);
        }
        setErrorMsg(res.error || dict.addBook.errorMessage);
        setIsSubmitting(false);
        return;
      }

      onSuccess({
        entryId: res.entryId!,
        alreadyInLibrary: !!res.alreadyInLibrary,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="space-y-6 rounded-panel border border-line bg-surface p-5 sm:p-7" data-testid="candidate-confirmation">
      {/* Header */}
      <div className="border-b border-line pb-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <BookPlus className="w-5 h-5 text-amber-500" />
            <span>{dict.candidate.confirmTitle}</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">{dict.candidate.isCorrectEdition}</p>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="space-y-3 rounded-control border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400" data-testid="cover-failure-banner">
          <div className="flex items-center gap-2 font-semibold text-red-300">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{coverImportFailed ? dict.library.coverImportFailedTitle : errorMsg}</span>
          </div>
          {coverImportFailed && (
            <div className="space-y-3">
              <p className="text-slate-300">{dict.library.coverImportFailedMessage}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleConfirmAdd()}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 bg-amber-500 text-slate-950 font-bold rounded-lg hover:bg-amber-400 transition-colors"
                  data-testid="retry-cover-button"
                >
                  {dict.library.retryCoverButton}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmAdd()}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 bg-slate-800 text-slate-200 font-semibold rounded-lg hover:bg-slate-700 transition-colors border border-slate-700"
                  data-testid="add-without-cover-button"
                >
                  {dict.library.addWithoutCoverButton}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* No Provider Cover Notice */}
      {!displayCover && !coverImportFailed && (
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 flex items-start gap-2.5" data-testid="no-provider-cover-warning">
          <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">{dict.candidate.noCoverTitle}</p>
            <p className="font-normal text-slate-300">{dict.candidate.noCoverMessage}</p>
          </div>
        </div>
      )}

      {/* Book Candidate Card */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 sm:p-6">
        {displayCover ? (
          <>
            {/* Candidate covers are dynamic provider URLs and may be user-selected previews. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayCover}
              alt={displayTitle}
              className="w-32 h-44 object-cover rounded-lg border border-slate-700/60 shadow-lg flex-shrink-0"
              data-testid="candidate-cover"
            />
          </>
        ) : (
          <div className="w-32 h-44 bg-slate-800/80 rounded-lg border border-slate-700/60 flex flex-col items-center justify-center p-3 text-center flex-shrink-0">
            <BookPlus className="w-8 h-8 text-slate-600 mb-2" />
            <span className="text-xs font-semibold text-slate-400 line-clamp-2">{displayTitle}</span>
          </div>
        )}

        <div className="flex-1 space-y-3 text-center sm:text-left min-w-0">
          <div>
            <h3 className="break-words text-lg font-bold tracking-tight text-white sm:text-xl" data-testid="candidate-title">{displayTitle}</h3>
            {candidate.subtitle && <p className="text-xs text-slate-400 italic mt-0.5">{candidate.subtitle}</p>}
            {candidate.authors.length > 0 && (
              <p className="mt-1 break-words text-sm font-medium text-amber-400" data-testid="candidate-author">{candidate.authors.join(', ')}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-400">
            {candidate.publicationYear && (
              <span className="bg-slate-900 border border-slate-800 rounded-md px-2 py-0.5">
                {candidate.publicationYear}
              </span>
            )}
            {candidate.publisher && (
              <span className="bg-slate-900 border border-slate-800 rounded-md px-2 py-0.5 truncate max-w-[150px]">
                {candidate.publisher}
              </span>
            )}
            {displayIsbn && (
              <span className="max-w-full break-all rounded-md border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[11px]" data-testid="candidate-isbn">
                {dict.candidate.isbnLabel}: {displayIsbn}
              </span>
            )}
          </div>

          {candidate.description && isGenuineDescription(candidate.description) && (
            <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed border-t border-slate-800/60 pt-2">
              {candidate.description}
            </p>
          )}
        </div>
      </div>

      {/* Status Selector */}
      <div className="space-y-2">
        <p id="candidate-status-label" className="block text-xs font-bold uppercase tracking-wider text-slate-400">
          {dict.candidate.selectStatusLabel}
        </p>
        <div role="group" aria-labelledby="candidate-status-label" className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="candidate-status-selector">
          {(['want_to_read', 'reading', 'read', 'to_buy'] as BookStatus[]).map((status) => {
            const isSelected = selectedStatus === status;
            const label =
              status === 'read'
                ? dict.status.read
                : status === 'reading'
                ? dict.status.reading
                : status === 'to_buy'
                ? dict.status.toBuy
                : dict.status.wantToRead;

            return (
              <button
                key={status}
                type="button"
                onClick={() => setSelectedStatus(status)}
                aria-pressed={isSelected}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-control border px-3 py-3 text-xs font-semibold transition-colors sm:text-sm ${
                  isSelected
                    ? bookStatusToneClass(status)
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {isSelected && <Check className="w-4 h-4 flex-shrink-0" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="min-h-11 px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors rounded-xl border border-slate-800 hover:bg-slate-800 disabled:opacity-50"
          >
            {dict.candidate.tryAnotherScan}
          </button>
        )}

        {!displayCover && (
          <Link
            href="/library/add/cover"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
            data-testid="scan-upload-cover-primary-button"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{dict.candidate.uploadCoverButton}</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => handleConfirmAdd()}
          disabled={isSubmitting}
          className={`inline-flex min-h-11 items-center justify-center gap-2 px-6 py-2.5 text-xs font-bold rounded-xl transition-colors disabled:opacity-50 ${
            displayCover
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }`}
          data-testid="add-book-confirm-submit-button"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{dict.candidate.addingButton}</span>
            </>
          ) : (
            <>
              <BookPlus className="w-4 h-4" />
              <span>{displayCover ? dict.candidate.addButton : dict.library.addWithoutCoverButton}</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
