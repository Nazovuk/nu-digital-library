'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  Upload,
  Loader2,
  AlertCircle,
  Search,
  Barcode,
  XCircle,
} from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { preprocessCoverImage } from '@/lib/services/ocr/image-preprocessing';
import { recognizeCoverText } from '@/lib/services/ocr/ocr-service';
import {
  resolveBarcodeEditionContextAction,
  identifyBookFromCoverAction,
  analyzeSingleCoverPhotoAction,
} from '@/lib/actions/library';
import type { BookCandidate, BarcodeWorkFallbackResult } from '@/lib/services/books/types';
import {
  resolveCurrentBarcodeContext,
  abandonBarcodeContext,
} from '@/lib/services/books/barcode-context';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { AppPageContainer } from '@/components/layout/app-page-container';

function CoverScanForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Reconstruct BarcodeResolutionContext: Priority 1 = URL params, Priority 2 = sessionStorage cache
  const activeUrlContext = useMemo(() => resolveCurrentBarcodeContext(searchParams), [searchParams]);
  const [abandonedContext, setAbandonedContext] = useState(false);
  const barcodeContext = abandonedContext ? null : activeUrlContext;

  const [locale, setLocale] = useState<Locale>('en');
  const [, setSelectedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const [ocrError, setOcrError] = useState<string | null>(null);

  const [detectedTitle, setDetectedTitle] = useState('');
  const [detectedAuthor, setDetectedAuthor] = useState('');
  const [ocrConfidenceScore, setOcrConfidenceScore] = useState<number | undefined>(undefined);
  const [isReviewingOcr, setIsReviewingOcr] = useState(false);

  const [isSearching, setIsSearching] = useState(false);
  const [candidates, setCandidates] = useState<BookCandidate[]>([]);
  const [fallbackResults, setFallbackResults] = useState<BarcodeWorkFallbackResult[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<BookCandidate | null>(null);

  // Cover Guard Modal state
  const [noCoverModalCandidate, setNoCoverModalCandidate] = useState<BookCandidate | null>(null);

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

  const handleImageSelected = async (file: File) => {
    setSelectedImage(file);
    const preview = URL.createObjectURL(file);
    setImagePreviewUrl(preview);
    setOcrError(null);

    try {
      setIsProcessing(true);
      setProcessingStatus(dict.coverScan.analyzing);

      const preprocessed = await preprocessCoverImage(file, {
        maxDimension: 1600,
        enhanceContrast: true,
      });

      setProcessingStatus(dict.coverScan.extractingText);

      const ocrResult = await recognizeCoverText(preprocessed.blob, locale, (progress) => {
        setProcessingStatus(`${dict.coverScan.extractingText} (${Math.round(progress * 100)}%)`);
      });

      setOcrConfidenceScore(ocrResult.confidence);

      // Convert file blob to base64 representation for server-side vision analysis
      const reader = new FileReader();
      const base64Promise = new Promise<string>((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(preprocessed.blob);
      });
      const base64Image = await base64Promise;

      // Invoke server-side single cover image analysis & evidence reconciliation
      const evidenceRes = await analyzeSingleCoverPhotoAction({
        base64Image,
        ocrData: {
          rawText: ocrResult.rawText,
          lines: ocrResult.lines,
          confidence: ocrResult.confidence,
        },
      });

      setIsProcessing(false);

      const finalTitle = evidenceRes.success ? evidenceRes.evidence.final.title : ocrResult.suggestedTitle;
      const finalAuthor = evidenceRes.success ? evidenceRes.evidence.final.author : ocrResult.suggestedAuthor;

      // MODE B — BARCODE-ASSISTED COVER CAPTURE: Preserve locked barcode identity against bad OCR overwrites
      if (barcodeContext && barcodeContext.resolvedTitle) {
        setDetectedTitle(barcodeContext.resolvedTitle);
        if (barcodeContext.resolvedAuthor) {
          setDetectedAuthor(barcodeContext.resolvedAuthor);
        }
        const lockedCandidate: BookCandidate = {
          title: barcodeContext.resolvedTitle,
          subtitle: null,
          authors: [barcodeContext.resolvedAuthor || 'Unknown Author'],
          description: null,
          publicationYear: null,
          publishedDate: null,
          publisher: null,
          language: null,
          isbn13: barcodeContext.scannedIsbn13,
          isbn10: barcodeContext.scannedIsbn10 || null,
          coverUrl: preprocessed.dataUrl,
          provider: 'manual',
          providerId: `barcode-cover-${barcodeContext.scannedIsbn13}`,
          editionKey: null,
          sourceUrl: null,
          confidence: 'high',
          matchType: 'exact_isbn',
          matchReasons: [],
        };
        setCandidates([lockedCandidate]);
        setSelectedCandidate(lockedCandidate);
      } else {
        // MODE A — STANDALONE COVER IDENTIFICATION
        setDetectedTitle(finalTitle || ocrResult.suggestedTitle || '');
        setDetectedAuthor(finalAuthor || ocrResult.suggestedAuthor || '');

        if (evidenceRes.success && evidenceRes.candidates && evidenceRes.candidates.length > 0) {
          setCandidates(evidenceRes.candidates);
        }
      }

      setIsReviewingOcr(true);

      if (!finalTitle && !ocrResult.suggestedTitle && ocrResult.lines.length === 0) {
        setOcrError(dict.coverScan.noTextFound);
      }
    } catch (err: unknown) {
      setIsProcessing(false);
      const msg = err instanceof Error ? err.message : dict.coverScan.noTextFound;
      setOcrError(msg);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageSelected(file);
    }
  };

  const handleFindCandidates = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearching(true);
    setOcrError(null);

    try {
      if (barcodeContext && barcodeContext.identityLocked) {
        // Product A: Barcode-linked Cover Scan Service API
        const res = await resolveBarcodeEditionContextAction(barcodeContext.scannedIsbn13, {
          title: detectedTitle,
          author: detectedAuthor,
        });
        setIsSearching(false);

        if (!res.success || res.results.length === 0) {
          setOcrError(`No matching catalog record found for scanned ISBN ${barcodeContext.scannedIsbn13}.`);
          setCandidates([]);
          setFallbackResults([]);
          return;
        }

        setFallbackResults(res.results);
        setCandidates(res.results.map((r) => r.providerCandidate));
      } else {
        // Product B: Standalone Cover-only Identification Service API
        const res = await identifyBookFromCoverAction({
          title: detectedTitle,
          author: detectedAuthor,
        });
        setIsSearching(false);

        if (!res.success || res.candidates.length === 0) {
          setOcrError('No reliable match found.');
          setCandidates([]);
          setFallbackResults([]);
          return;
        }

        setCandidates(res.candidates);
        setFallbackResults([]);
      }
    } catch (err: unknown) {
      setIsSearching(false);
      const msg = err instanceof Error ? err.message : dict.search.providerError;
      setOcrError(msg);
    }
  };

  const handleCandidateSelect = (cand: BookCandidate) => {
    // Cover Availability Guard: If provider candidate has no front cover, present explicit 3 options modal
    if (!cand.coverUrl && !imagePreviewUrl) {
      setNoCoverModalCandidate(cand);
      return;
    }

    setSelectedCandidate(cand);
  };

  const handleConfirmationSuccess = (res: { entryId: string; alreadyInLibrary: boolean }) => {
    abandonBarcodeContext();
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

  const handleAbandonContext = () => {
    abandonBarcodeContext();
    setAbandonedContext(true);
    router.replace('/library/add/cover');
  };

  const resetAll = () => {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setSelectedImage(null);
    setImagePreviewUrl(null);
    setIsReviewingOcr(false);
    setCandidates([]);
    setFallbackResults([]);
    setSelectedCandidate(null);
    setOcrError(null);
  };

  return (
    <div className="space-y-6">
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

      {/* Cover Guard Modal */}
      {noCoverModalCandidate && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl text-center">
            <h3 className="text-base font-bold text-white">No Cover Image Available</h3>
            <p className="text-xs text-slate-400">
              Selected candidate &quot;{noCoverModalCandidate.title}&quot; has no usable provider cover. Please choose an option:
            </p>
            <div className="space-y-2">
              <button
                onClick={() => {
                  setNoCoverModalCandidate(null);
                  handleFindCandidates({ preventDefault: () => {} } as React.FormEvent);
                }}
                className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl"
              >
                1. Find another provider cover
              </button>
              <label className="block w-full py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl cursor-pointer text-center border border-slate-700">
                2. Scan front cover
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    setNoCoverModalCandidate(null);
                    handleFileChange(e);
                  }}
                  className="hidden"
                />
              </label>
              <label className="block w-full py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold text-xs rounded-xl cursor-pointer text-center border border-slate-800">
                3. Upload front cover
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    setNoCoverModalCandidate(null);
                    handleFileChange(e);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Locked Barcode Context Banner */}
      {barcodeContext && barcodeContext.identityLocked && (
        <div className="flex items-center justify-between gap-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-semibold text-amber-300">
          <div className="flex items-center gap-2">
            <Barcode className="w-4 h-4 text-amber-400" />
            <span>Locked Barcode Identity: {barcodeContext.scannedIsbn13}</span>
          </div>
          <button
            type="button"
            onClick={handleAbandonContext}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 rounded-lg text-[11px] transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Abandon Barcode Context</span>
          </button>
        </div>
      )}

      {/* Selected Candidate Confirmation Drawer */}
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
          {/* Image Upload / Capture Section */}
          {!imagePreviewUrl ? (
            <div className="border-2 border-dashed border-slate-800 hover:border-amber-500/50 bg-slate-900/40 rounded-2xl p-8 sm:p-12 text-center space-y-6 transition-colors">
              <div className="w-16 h-16 bg-slate-800 rounded-2xl border border-slate-700 flex items-center justify-center mx-auto text-slate-400">
                <Camera className="w-8 h-8" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h3 className="text-base font-bold text-white">
                  {barcodeContext ? 'Attach Cover to Scanned Edition' : dict.coverScan.title}
                </h3>
                <p className="text-xs text-slate-400">{dict.coverScan.instruction}</p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <label className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all">
                  <Upload className="w-4 h-4" />
                  <span>{dict.coverScan.uploadCover}</span>
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Image Preview */}
              <div className="space-y-3">
                <div className="relative aspect-[2/3] bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-xl">
                  <img src={imagePreviewUrl} alt="Cover preview" className="w-full h-full object-contain bg-slate-950 p-1" />
                  {isProcessing && (
                    <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-3">
                      <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
                      <p className="text-xs font-medium text-amber-400">{processingStatus}</p>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={isProcessing}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold rounded-xl border border-slate-800 transition-colors disabled:opacity-50"
                >
                  {dict.coverScan.retake}
                </button>
              </div>

              {/* OCR Review & Candidate Search Form */}
              <div className="md:col-span-2 space-y-6">
                {isReviewingOcr && (
                  <form onSubmit={handleFindCandidates} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
                    <div>
                      <h3 className="text-base font-bold text-white">{dict.coverScan.ocrReviewTitle}</h3>
                      <p className="text-xs text-slate-400">{dict.coverScan.ocrReviewSubtitle}</p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          {dict.coverScan.editTitleLabel}
                        </label>
                        <input
                          type="text"
                          value={detectedTitle}
                          onChange={(e) => setDetectedTitle(e.target.value)}
                          placeholder="e.g. The Great Gatsby"
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          {dict.coverScan.editAuthorLabel}
                        </label>
                        <input
                          type="text"
                          value={detectedAuthor}
                          onChange={(e) => setDetectedAuthor(e.target.value)}
                          placeholder="e.g. F. Scott Fitzgerald"
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSearching}
                      className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {isSearching ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{dict.search.searching}</span>
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4" />
                          <span>{dict.coverScan.searchCandidatesButton}</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                {ocrError && (
                  <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{ocrError}</span>
                  </div>
                )}

                {/* Returned Candidates List */}
                {candidates.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Select Matching Edition
                    </h4>
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {candidates.map((candidate, idx) => (
                        <div
                          key={idx}
                          onClick={() => handleCandidateSelect(candidate)}
                          className="flex items-center gap-4 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/50 rounded-xl p-3 cursor-pointer transition-all"
                        >
                          {candidate.coverUrl ? (
                            <img
                              src={candidate.coverUrl}
                              alt={candidate.title}
                              className="w-10 h-14 object-cover rounded-md border border-slate-700/50 flex-shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-14 bg-slate-800 rounded-md flex items-center justify-center text-slate-500 text-[10px] flex-shrink-0">
                              No Cover
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <h5 className="text-xs font-bold text-white truncate">{candidate.title}</h5>
                            <p className="text-[11px] text-amber-400 truncate">
                              {candidate.authors.join(', ') || 'Unknown Author'}
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              {candidate.publicationYear} • {candidate.publisher || 'Unknown Publisher'}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-amber-400 flex items-center gap-1">
                            Select →
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CoverScanPage() {
  const dict = getDictionary('en');

  return (
    <AppPageContainer testId="cover-scan-page">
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
          <Camera className="w-6 h-6 text-amber-500" />
          <span>{dict.coverScan.title}</span>
        </h1>
        <p className="text-xs text-slate-400">{dict.coverScan.instruction}</p>
      </div>

      <Suspense fallback={<div className="animate-pulse h-48 bg-slate-800/40 rounded-xl" />}>
        <CoverScanForm />
      </Suspense>
    </AppPageContainer>
  );
}
