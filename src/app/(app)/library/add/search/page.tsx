'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Search, Loader2, AlertCircle, BookOpen, ChevronRight } from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { searchBookCandidatesAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';
import { resolveCurrentBarcodeContext } from '@/lib/services/books/barcode-context';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { getCanonicalWorkTitle, normalizeTurkishText } from '@/lib/services/books/normalization';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function CatalogSearchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const barcodeContext = useMemo(() => resolveCurrentBarcodeContext(searchParams), [searchParams]);

  const [locale, setLocale] = useState<Locale>('en');
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [candidates, setCandidates] = useState<BookCandidate[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<BookCandidate | null>(null);

  const [duplicateInfo, setDuplicateInfo] = useState<{
    isOpen: boolean;
    title?: string;
    author?: string;
    coverUrl?: string | null;
    status?: string | null;
    entryId?: string | null;
  }>({ isOpen: false });

  const dict = getDictionary(locale);

  useEffect(() => {
    async function loadLocale() {
      if (typeof document !== 'undefined') {
        const cookieLocale = document.cookie
          .split('; ')
          .find((row) => row.startsWith('NEXT_LOCALE='))
          ?.split('=')[1] as Locale | undefined;
        if (cookieLocale === 'tr' || cookieLocale === 'en') {
          setLocale(cookieLocale);
          return;
        }
      }
      const supabase = createBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('preferred_language')
          .eq('id', user.id)
          .single();
        if (profile?.preferred_language === 'tr' || profile?.preferred_language === 'en') {
          setLocale(profile.preferred_language);
        }
      }
    }
    loadLocale();
  }, []);

  // Debounced search trigger (300ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);

      try {
        const res = await searchBookCandidatesAction(trimmed);
        setIsSearching(false);

        if (!res.success) {
          setCandidates([]);
          setSearchError(res.error || 'No results found.');
          return;
        }

        setCandidates(res.candidates);
      } catch (err: unknown) {
        setIsSearching(false);
        setCandidates([]);
        const msg = err instanceof Error ? err.message : 'Search request failed.';
        setSearchError(msg);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    if (!val.trim() || val.trim().length < 2) {
      setCandidates([]);
      setSearchError(null);
    }
  };

  const handleConfirmationSuccess = (res: { entryId: string; alreadyInLibrary: boolean }) => {
    if (res.alreadyInLibrary && selectedCandidate) {
      setDuplicateInfo({
        isOpen: true,
        title: selectedCandidate.title,
        author: selectedCandidate.authors[0],
        coverUrl: selectedCandidate.coverUrl,
        entryId: res.entryId,
      });
    } else {
      router.push('/library');
    }
  };

  const workGroups = useMemo(() => {
    const map = new Map<string, { workKey: string; title: string; author: string; primaryCandidate: BookCandidate; editions: BookCandidate[] }>();
    for (const cand of candidates) {
      const canonTitleKey = getCanonicalWorkTitle(cand.title) || normalizeTurkishText(cand.title);
      const canonAuthorKey = normalizeTurkishText(cand.authors[0] || '');
      const key = `${canonTitleKey}::${canonAuthorKey}`;
      if (!map.has(key)) {
        map.set(key, {
          workKey: key,
          title: cand.title,
          author: cand.authors[0] || 'Unknown Author',
          primaryCandidate: cand,
          editions: [cand],
        });
      } else {
        const grp = map.get(key)!;
        grp.editions.push(cand);
      }
    }
    return Array.from(map.values());
  }, [candidates]);

  const [expandedWorkKey, setExpandedWorkKey] = useState<string | null>(null);

  return (
    <AppPageContainer testId="search-page">
      {/* Back Link */}
      <div>
        <Link
          href="/library/add"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{dict.addHub.title}</span>
        </Link>
      </div>

      {/* Header */}
      <div className="space-y-1 border-b border-slate-800/80 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <Search className="w-6 h-6 text-amber-500" />
          <span>{dict.search.title}</span>
        </h1>
        <p className="text-xs text-slate-400">{dict.search.subtitle}</p>
      </div>

      {/* Duplicate Dialog */}
      <DuplicateDialog
        isOpen={duplicateInfo.isOpen}
        onClose={() => setDuplicateInfo({ isOpen: false })}
        dict={dict}
        bookTitle={duplicateInfo.title}
        authorName={duplicateInfo.author}
        coverUrl={duplicateInfo.coverUrl}
        currentStatus={duplicateInfo.status}
        entryId={duplicateInfo.entryId}
      />

      {/* Active Candidate Confirmation */}
      {selectedCandidate ? (
        <BookCandidateConfirmation
          candidate={selectedCandidate}
          dict={dict}
          onSuccess={handleConfirmationSuccess}
          onCancel={() => setSelectedCandidate(null)}
          scannedIsbn={barcodeContext?.scannedIsbn13}
        />
      ) : (
        <div className="space-y-6">
          {/* Search Input Field */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-5 h-5" />
            </div>
            <input
              type="text"
              value={query}
              onChange={handleQueryChange}
              placeholder={dict.search.inputPlaceholder}
              className="w-full rounded-control border border-line bg-surface pl-11 pr-10 py-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              autoFocus
              aria-label={dict.search.inputPlaceholder}
            />
            {isSearching && (
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center" role="status" aria-label={dict.search.searching}>
                <Loader2 className="w-5 h-5 text-amber-500 animate-spin" />
              </div>
            )}
          </div>

          {/* Min char notice */}
          {query.trim().length > 0 && query.trim().length < 2 && (
            <p className="text-xs text-slate-500 text-center italic">{dict.search.minCharNotice}</p>
          )}

          {/* Error / No Results */}
          {searchError && (
            <div role="alert" className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {/* Work-First Grouped Candidates List */}
          {workGroups.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {workGroups.length} {dict.search.resultsLabel}
                </span>
              </div>

              <div className="space-y-3">
                {workGroups.map((group) => {
                  const isExpanded = expandedWorkKey === group.workKey;
                  const hasMultipleEditions = group.editions.length > 1;

                  return (
                    <div
                      key={group.workKey}
                      className="space-y-3 rounded-panel border border-line bg-surface p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <button type="button" onClick={() => setSelectedCandidate(group.primaryCandidate)} className="group flex flex-1 items-start gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action rounded-control">
                          {group.primaryCandidate.coverUrl ? (
                            <>
                              {/* Candidate covers come from bounded provider URLs with runtime validation. */}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={group.primaryCandidate.coverUrl}
                                alt={group.title}
                                className="w-14 h-20 object-cover rounded-lg border border-slate-700/60 shadow-md flex-shrink-0 group-hover:scale-105 transition-transform"
                              />
                            </>
                          ) : (
                            <div className="w-14 h-20 bg-slate-800 rounded-lg border border-slate-700/60 flex flex-col items-center justify-center text-slate-500 text-xs flex-shrink-0">
                              <BookOpen className="w-5 h-5 mb-1" />
                              <span>{dict.search.noCover}</span>
                            </div>
                          )}

                          <div className="space-y-1 min-w-0">
                            <h3 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors line-clamp-1">
                              {group.title}
                            </h3>
                            <p className="text-xs font-medium text-slate-300 truncate">{group.author}</p>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-0.5">
                              <span>{group.editions.length} {dict.search.editionsAvailable}</span>
                            </div>
                          </div>
                        </button>

                        <div className="flex flex-col items-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCandidate(group.primaryCandidate)}
                            className="min-h-11 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-colors"
                          >
                            {dict.search.selectBook}
                          </button>
                          {hasMultipleEditions && (
                            <button
                              type="button"
                              onClick={() => setExpandedWorkKey(isExpanded ? null : group.workKey)}
                              className="flex min-h-11 items-center gap-1 text-xs text-amber-400 hover:underline"
                            >
                              <span>{isExpanded ? dict.search.hideEditions : dict.search.viewEditions}</span>
                              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded Physical Editions List */}
                      {isExpanded && (
                        <div className="pt-3 border-t border-slate-800/80 space-y-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block px-1">
                            {dict.search.viewEditions}
                          </span>
                          <div className="grid grid-cols-1 gap-2">
                            {group.editions.map((ed, edIdx) => (
                              <button
                                type="button"
                                key={edIdx}
                                onClick={() => setSelectedCandidate(ed)}
                                className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border border-slate-800/60 bg-slate-950 p-2.5 text-left transition-colors hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  {ed.coverUrl ? (
                                    <>
                                      {/* Candidate covers come from bounded provider URLs with runtime validation. */}
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img src={ed.coverUrl} alt={ed.title} className="w-8 h-12 object-cover rounded border border-slate-700/60" />
                                    </>
                                  ) : (
                                    <div className="w-8 h-12 bg-slate-800 rounded flex items-center justify-center text-slate-500 text-[10px]">
                                      <BookOpen className="w-3.5 h-3.5" />
                                    </div>
                                  )}
                                  <div className="text-xs truncate">
                                    <span className="font-semibold text-slate-200 block truncate">
                                      {ed.publisher || dict.search.unknownPublisher} {ed.publicationYear ? `(${ed.publicationYear})` : ''}
                                    </span>
                                    <span className="block break-all text-[11px] text-slate-400">
                                      ISBN: {ed.isbn13 || ed.isbn10 || '—'}
                                    </span>
                                  </div>
                                </div>
                                <span className="rounded-lg bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-200">{dict.coverScan.selectButton}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </AppPageContainer>
  );
}
