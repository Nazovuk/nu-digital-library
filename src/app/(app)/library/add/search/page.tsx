'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, Loader2, AlertCircle, BookOpen, ChevronRight } from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { searchBookCandidatesAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';
import { MatchConfidenceBadge } from '@/components/library/confidence-badge';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function CatalogSearchPage() {
  const router = useRouter();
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
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl pl-11 pr-10 py-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all shadow-xl"
              autoFocus
            />
            {isSearching && (
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center">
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
            <div className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {/* Candidates Results List */}
          {candidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {candidates.length} {dict.library.booksCount} Found
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {candidates.map((candidate, idx) => (
                  <div
                    key={idx}
                    onClick={() => setSelectedCandidate(candidate)}
                    className="group relative flex items-start gap-4 p-4 bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-2xl cursor-pointer transition-all duration-200 shadow-md hover:shadow-xl"
                  >
                    {candidate.coverUrl ? (
                      <img
                        src={candidate.coverUrl}
                        alt={candidate.title}
                        className="w-16 h-24 object-cover rounded-lg border border-slate-700/60 shadow-md flex-shrink-0 group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-16 h-24 bg-slate-800 rounded-lg border border-slate-700/60 flex flex-col items-center justify-center text-slate-500 text-xs flex-shrink-0">
                        <BookOpen className="w-6 h-6 mb-1" />
                        <span>No Cover</span>
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors line-clamp-1">
                          {candidate.title}
                        </h3>
                        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                      </div>

                      <p className="text-xs font-medium text-slate-300 truncate">
                        {candidate.authors.join(', ') || 'Unknown Author'}
                      </p>

                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        {candidate.publicationYear && <span>{candidate.publicationYear}</span>}
                        {candidate.publisher && (
                          <span className="truncate max-w-[120px]">• {candidate.publisher}</span>
                        )}
                      </div>

                      <div className="pt-1">
                        <MatchConfidenceBadge
                          confidence={candidate.confidence}
                          matchReasons={candidate.matchReasons}
                          dict={dict}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppPageContainer>
  );
}
