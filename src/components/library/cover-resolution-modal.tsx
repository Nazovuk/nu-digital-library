'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Search, Loader2, X, Check, BookOpen } from 'lucide-react';
import type { BookshelfCandidate } from '@/lib/services/bookshelf/types';
import { findSpineCandidatesAction } from '@/lib/actions/bookshelf';

interface CoverResolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  author: string;
  isbn?: string | null;
  onSelectCover: (candidate: BookshelfCandidate) => void;
}

export function CoverResolutionModal({
  isOpen,
  onClose,
  title,
  author,
  isbn,
  onSelectCover,
}: CoverResolutionModalProps) {
  const initialQuery = title ? `${title} ${author}`.trim() : isbn || '';
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [candidates, setCandidates] = useState<BookshelfCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  const fetchCovers = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setIsLoading(true);
    try {
      const results = await findSpineCandidatesAction(q, '');
      setCandidates(results.candidates || []);
    } catch (err) {
      console.error('Failed to search cover candidates:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialQuery) {
      let isMounted = true;
      findSpineCandidatesAction(initialQuery, '')
        .then((res) => {
          if (isMounted) setCandidates(res.candidates || []);
        })
        .catch((err) => console.error(err))
        .finally(() => {
          if (isMounted) setIsLoading(false);
        });
      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, initialQuery]);

  if (!isOpen) return null;

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCovers(searchQuery);
  };

  const handleConfirmSelect = (candidate: BookshelfCandidate) => {
    setSelectedCandidateId(candidate.providerId);
    onSelectCover(candidate);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-6 shadow-2xl animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-400" />
              <span>Find Verified Front Cover</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Select an authoritative edition front cover for &ldquo;{title}&rdquo; by {author || 'Unknown'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleManualSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, author, or ISBN..."
              className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-xl border border-slate-700 transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Search</span>
          </button>
        </form>

        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
              <span className="text-xs">Searching provider catalogues for front covers...</span>
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs">
              No cover candidates found. Try broadening your search terms.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {candidates.slice(0, 6).map((cand, idx) => {
                const isSelected = selectedCandidateId === cand.providerId;
                const hasCover = Boolean(cand.coverUrl);

                return (
                  <div
                    key={cand.providerId || idx}
                    className={`p-3 bg-slate-950 border rounded-xl flex items-start gap-3 transition-all ${
                      isSelected ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {hasCover ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={cand.coverUrl!}
                        alt={cand.title}
                        className="w-12 h-16 object-cover rounded bg-slate-900 border border-slate-800 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-16 bg-slate-900 border border-slate-800 rounded flex items-center justify-center flex-shrink-0 text-slate-600">
                        <BookOpen className="w-5 h-5" />
                      </div>
                    )}

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-200 truncate">{cand.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">{cand.authors?.join(', ') || 'Unknown Author'}</div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                        <span className="uppercase">{cand.provider}</span>
                        {cand.publicationYear && <span>· {cand.publicationYear}</span>}
                        {cand.isbn13 && <span>· ISBN-13</span>}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleConfirmSelect(cand)}
                        disabled={!hasCover}
                        className={`mt-2 w-full py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950'
                            : hasCover
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                            : 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isSelected ? 'Selected' : 'Use Cover'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
