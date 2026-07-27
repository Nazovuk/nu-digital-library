'use client';

import React, { useState, useEffect } from 'react';
import { Sparkles, X, Check, Loader2, AlertCircle } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { BookCandidate } from '@/lib/services/books/types';
import { searchEnrichmentCandidatesAction, enrichBookMetadataAction } from '@/lib/actions/library';

interface EnrichMetadataModalProps {
  isOpen: boolean;
  onClose: () => void;
  entryId: string;
  dict: Dictionary;
  onSuccess: () => void;
}

export function EnrichMetadataModal({
  isOpen,
  onClose,
  entryId,
  dict,
  onSuccess,
}: EnrichMetadataModalProps) {
  const [candidates, setCandidates] = useState<BookCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<BookCandidate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [customCoverFile, setCustomCoverFile] = useState<File | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (isOpen) {
      searchEnrichmentCandidatesAction(entryId)
        .then((res) => {
          if (!isMounted) return;
          setLoading(false);
          if (res.success) {
            setCandidates(res.candidates);
            if (res.candidates.length > 0) {
              setSelectedCandidate(res.candidates[0]);
            }
          } else {
            setErrorMsg(res.error || dict.bookDetail.enrichError);
          }
        })
        .catch(() => {
          if (!isMounted) return;
          setLoading(false);
          setErrorMsg(dict.bookDetail.enrichError);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, entryId, dict]);

  if (!isOpen) return null;

  const handleApply = async () => {
    if (submitting) return;

    setSubmitting(true);
    setErrorMsg(null);

    let formData: FormData | null = null;
    if (customCoverFile) {
      formData = new FormData();
      formData.append('cover', customCoverFile);
    }

    const res = await enrichBookMetadataAction(entryId, selectedCandidate, formData);
    setSubmitting(false);

    if (res.success) {
      onSuccess();
      onClose();
    } else {
      setErrorMsg(res.error || dict.bookDetail.enrichError);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-6 max-h-[90vh] flex flex-col"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-4 flex-shrink-0">
          <div className="space-y-1 pr-6">
            <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>{dict.bookDetail.findMetadataTitle}</span>
            </h3>
            <p className="text-xs text-slate-400">{dict.bookDetail.findMetadataSubtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400 flex-shrink-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400 space-y-3">
              <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
              <span className="text-xs font-medium">{dict.search.searching}</span>
            </div>
          ) : candidates.length === 0 ? (
            <div className="text-center py-8 space-y-4">
              <p className="text-xs text-slate-400">{dict.bookDetail.noCandidatesFound}</p>
              <div className="max-w-xs mx-auto space-y-2 border border-slate-800 rounded-xl p-4 bg-slate-950/60">
                <label className="block text-xs font-semibold text-slate-300">
                  {dict.addBook.coverLabel}
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setCustomCoverFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-amber-500 file:text-slate-950 hover:file:bg-amber-400"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Select Matching Catalog Candidate
              </label>
              <div className="space-y-2">
                {candidates.map((cand, idx) => {
                  const isSelected = selectedCandidate?.providerId === cand.providerId;
                  return (
                    <div
                      key={`${cand.provider}-${cand.providerId}-${idx}`}
                      onClick={() => setSelectedCandidate(cand)}
                      className={`flex items-start gap-4 p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/10 border-amber-500/60 ring-1 ring-amber-500/40'
                          : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 hover:bg-slate-800/40'
                      }`}
                    >
                      {cand.coverUrl ? (
                        <img
                          src={cand.coverUrl}
                          alt={cand.title}
                          className="w-12 h-16 object-cover rounded-md border border-slate-700/60 shadow-sm flex-shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-16 bg-slate-800 rounded-md border border-slate-700/60 flex items-center justify-center text-[10px] text-slate-500 flex-shrink-0">
                          No Cover
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-white truncate">{cand.title}</h4>
                          {isSelected && <Check className="w-4 h-4 text-amber-400 flex-shrink-0" />}
                        </div>
                        {cand.authors.length > 0 && (
                          <p className="text-xs text-amber-400 font-medium truncate">{cand.authors.join(', ')}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 pt-0.5">
                          {cand.publicationYear && (
                            <span className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5">
                              {cand.publicationYear}
                            </span>
                          )}
                          {cand.publisher && (
                            <span className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 truncate max-w-[120px]">
                              {cand.publisher}
                            </span>
                          )}
                          {cand.isbn13 && (
                            <span className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 font-mono">
                              ISBN: {cand.isbn13}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors rounded-xl border border-slate-800 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={submitting || (candidates.length === 0 && !customCoverFile)}
            className="inline-flex items-center gap-2 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md shadow-amber-500/10 disabled:opacity-50"
            data-testid="apply-enrichment-button"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Applying...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{dict.bookDetail.applySelectedCandidate}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
