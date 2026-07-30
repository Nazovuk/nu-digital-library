'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Library,
  Camera,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  Plus,
  Info,
  Sparkles,
} from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { prepareShelfImage, detectSpineBoundingBoxes, cropSpineRegion, splitSpineBox, mergeSpineBoxes } from '@/lib/services/bookshelf/spine-detection';
import { recognizeSpineText } from '@/lib/services/bookshelf/spine-ocr';
import { createReusableOcrWorker, terminateReusableWorker } from '@/lib/services/ocr/ocr-service';
import { checkSpineDuplicates } from '@/lib/services/bookshelf/candidate-matching';
import { saveBookshelfSession, loadBookshelfSession, clearBookshelfSession } from '@/lib/services/bookshelf/session-store';
import { batchAddBookshelfBooksAction, findSpineCandidatesAction, enhanceUnresolvedSpinesAction } from '@/lib/actions/bookshelf';
import { getConnectedProvidersMetadataAction } from '@/lib/actions/providers';
import type {
  BookshelfScanSession,
  DetectedSpine,
  BookStatus,
  ConfirmedBookshelfBook,
  BookshelfCandidate,
  SpineBoundingBox,
} from '@/lib/services/bookshelf/types';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function BookshelfScanPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');

  const [session, setSession] = useState<BookshelfScanSession | null>(null);
  const [hasUnfinishedSession, setHasUnfinishedSession] = useState(false);
  const [hasVisionProvider, setHasVisionProvider] = useState(false);

  const [preparedImage, setPreparedImage] = useState<{ blob: Blob; previewUrl: string; width: number; height: number } | null>(null);
  const [adjustedBoxes, setAdjustedBoxes] = useState<SpineBoundingBox[]>([]);
  const [selectedBoxIndex, setSelectedBoxIndex] = useState<number | null>(null);

  const [userLibraryEntries, setUserLibraryEntries] = useState<
    { id: string; title: string; authors: string[]; isbn: string | null }[]
  >([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgressText, setProcessingProgressText] = useState('');
  const [editingSpineId, setEditingSpineId] = useState<string | null>(null);
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dict = getDictionary(locale);

  useEffect(() => {
    async function initPage() {
      // 1. Fetch user locale
      if (typeof document !== 'undefined') {
        const cookieLocale = document.cookie
          .split('; ')
          .find((row) => row.startsWith('NEXT_LOCALE='))
          ?.split('=')[1] as Locale | undefined;
        if (cookieLocale === 'tr' || cookieLocale === 'en') {
          setLocale(cookieLocale);
        }
      }

      // 2. Check for active connected vision AI provider
      try {
        const creds = await getConnectedProvidersMetadataAction();
        const activeVision = creds.some(
          (c) => c.isActive && (c.providerId === 'openai' || c.providerId === 'gemini' || c.providerId === 'anthropic' || c.enabledCapabilities.includes('vision.bookshelf'))
        );
        setHasVisionProvider(activeVision);
      } catch {
        setHasVisionProvider(false);
      }

      // 3. Fetch existing user library for duplicate detection
      const supabase = createBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: entries } = await supabase
          .from('user_library_entries')
          .select(`id, book:books!inner(title, primary_isbn)`)
          .eq('user_id', user.id);

        if (entries) {
          const formatted = entries.map((e: Record<string, unknown>) => {
            const b = e.book as Record<string, string> | undefined;
            return {
              id: String(e.id),
              title: b?.title || '',
              authors: [],
              isbn: b?.primary_isbn || null,
            };
          });
          setUserLibraryEntries(formatted);
        }
      }

      // 4. Check for unfinished scan session
      const savedSession = loadBookshelfSession();
      if (savedSession && savedSession.spines.length > 0 && savedSession.stage !== 'completed') {
        setHasUnfinishedSession(true);
      }
    }
    initPage();
  }, []);

  // Persist session changes to localStorage
  useEffect(() => {
    if (session) {
      saveBookshelfSession(session);
    }
  }, [session]);

  const handleStartNewSession = () => {
    clearBookshelfSession();
    setHasUnfinishedSession(false);
    setPreparedImage(null);
    setAdjustedBoxes([]);
    setSelectedBoxIndex(null);
    setSession({
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      originalImagePreviewUrl: null,
      stage: 'capturing',
      spines: [],
      defaultStatus: 'want_to_read',
      totalSpinesDetected: 0,
      unresolvedCount: 0,
    });
  };

  const handleResumeSession = () => {
    const saved = loadBookshelfSession();
    if (saved) {
      setSession(saved);
      setHasUnfinishedSession(false);
    }
  };

  const handleDiscardSession = () => {
    clearBookshelfSession();
    setHasUnfinishedSession(false);
    setPreparedImage(null);
    setAdjustedBoxes([]);
    setSelectedBoxIndex(null);
    setSession(null);
  };

  const handleImageFileSelected = async (file: File) => {
    if (!file) return;

    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stagePreparing);

    try {
      const prepared = await prepareShelfImage(file);
      setPreparedImage(prepared);

      setProcessingProgressText(dict.bookshelfScan.stageDetecting);
      const boxes = detectSpineBoundingBoxes(prepared.width, prepared.height);
      setAdjustedBoxes(boxes);

      const newSession: BookshelfScanSession = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        originalImagePreviewUrl: prepared.previewUrl,
        stage: 'adjusting_spines',
        spines: [],
        defaultStatus: 'want_to_read',
        totalSpinesDetected: boxes.length,
        unresolvedCount: 0,
      };

      setSession(newSession);
      saveBookshelfSession(newSession);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setBatchNotice(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSplitBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length) return;
    const target = adjustedBoxes[index];
    const [b1, b2] = splitSpineBox(target);
    const updated = [...adjustedBoxes.slice(0, index), b1, b2, ...adjustedBoxes.slice(index + 1)];
    setAdjustedBoxes(updated);
    setSelectedBoxIndex(index);
  };

  const handleMergeNextBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length - 1) return;
    const merged = mergeSpineBoxes(adjustedBoxes[index], adjustedBoxes[index + 1]);
    const updated = [...adjustedBoxes.slice(0, index), merged, ...adjustedBoxes.slice(index + 2)];
    setAdjustedBoxes(updated);
    setSelectedBoxIndex(Math.min(index, updated.length - 1));
  };

  const handleDeleteBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length) return;
    const updated = adjustedBoxes.filter((_, i) => i !== index);
    setAdjustedBoxes(updated);
    setSelectedBoxIndex(null);
  };

  const handleAddBox = () => {
    const newBox: SpineBoundingBox = { x: 40, y: 5, width: 12, height: 90 };
    const updated = [...adjustedBoxes, newBox];
    setAdjustedBoxes(updated);
    setSelectedBoxIndex(updated.length - 1);
  };

  const handleRunOcrOnConfirmedSpines = async () => {
    if (!session || !preparedImage || adjustedBoxes.length === 0) return;

    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stageReading || 'Initializing OCR...');

    let ocrWorker: unknown = null;

    try {
      ocrWorker = await createReusableOcrWorker((_prog: number, status: string) => {
        setProcessingProgressText(status);
      });

      const detectedSpines: DetectedSpine[] = [];

      for (let i = 0; i < adjustedBoxes.length; i++) {
        const box = adjustedBoxes[i];
        const spineId = `spine-${i + 1}`;

        setProcessingProgressText(
          `${dict.bookshelfScan.stageReading} (${i + 1}/${adjustedBoxes.length})`
        );

        const croppedDataUrl = await cropSpineRegion(preparedImage.blob, box, preparedImage.width, preparedImage.height);
        const ocrRes = await recognizeSpineText(croppedDataUrl, locale, ocrWorker);

        setProcessingProgressText(
          `${dict.bookshelfScan.stageMatching} (${i + 1}/${adjustedBoxes.length})`
        );

        const matchRes = await findSpineCandidatesAction(
          ocrRes.suggestedTitle,
          ocrRes.suggestedAuthor,
          ocrRes.suggestedIsbn
        );

        const dupRes = checkSpineDuplicates(
          ocrRes.suggestedTitle || (matchRes.selectedCandidate?.title || ''),
          ocrRes.suggestedAuthor || (matchRes.selectedCandidate?.authors[0] || ''),
          ocrRes.suggestedIsbn || (matchRes.selectedCandidate?.isbn13 || null),
          userLibraryEntries,
          detectedSpines.map((s) => ({
            id: s.id,
            title: s.detectedTitle,
            author: s.detectedAuthor,
            isbn: s.detectedIsbn,
          }))
        );

        let reviewStatus = matchRes.reviewStatus;
        if (dupRes.isDuplicate && dupRes.existingEntryId) {
          reviewStatus = 'already_in_library';
        }

        detectedSpines.push({
          id: spineId,
          boundingBox: box,
          croppedSpineDataUrl: croppedDataUrl,
          ocrRawText: ocrRes.rawText,
          ocrCleanText: ocrRes.cleanText,
          detectedTitle: ocrRes.suggestedTitle || (matchRes.selectedCandidate?.title || ''),
          detectedAuthor: ocrRes.suggestedAuthor || (matchRes.selectedCandidate?.authors[0] || ''),
          detectedPublisher: ocrRes.suggestedPublisher || '',
          detectedIsbn: ocrRes.suggestedIsbn || (matchRes.selectedCandidate?.isbn13 || null),
          ocrConfidence: ocrRes.confidence,
          candidates: matchRes.candidates,
          selectedCandidate: matchRes.selectedCandidate,
          userCorrections: {},
          isSelectedForBatch: reviewStatus === 'ready_to_add',
          reviewStatus,
          duplicateWarning: dupRes.warning,
          alreadyInLibraryEntryId: dupRes.existingEntryId,
          provenance: matchRes.provenance,
        });
      }

      const updatedSession: BookshelfScanSession = {
        ...session,
        stage: 'ready_for_review',
        spines: detectedSpines,
        totalSpinesDetected: detectedSpines.length,
        unresolvedCount: detectedSpines.filter((s) => s.reviewStatus === 'unresolved').length,
      };

      setSession(updatedSession);
      saveBookshelfSession(updatedSession);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setBatchNotice(msg);
    } finally {
      await terminateReusableWorker(ocrWorker);
      setIsProcessing(false);
    }
  };

  const handleSelectAllHighConfidence = () => {
    if (!session) return;
    const updatedSpines = session.spines.map((spine) => ({
      ...spine,
      isSelectedForBatch: spine.reviewStatus === 'ready_to_add' && spine.selectedCandidate !== null,
    }));
    setSession({ ...session, spines: updatedSpines });
  };

  const handleDeselectAll = () => {
    if (!session) return;
    const updatedSpines = session.spines.map((spine) => ({ ...spine, isSelectedForBatch: false }));
    setSession({ ...session, spines: updatedSpines });
  };

  const handleBatchStatusChange = (newStatus: BookStatus) => {
    if (!session) return;
    const updatedSpines = session.spines.map((spine) => ({
      ...spine,
      userCorrections: { ...spine.userCorrections, status: newStatus },
    }));
    setSession({ ...session, defaultStatus: newStatus, spines: updatedSpines });
  };

  const handleCandidateChange = (spineId: string, candidate: BookshelfCandidate | null) => {
    if (!session) return;
    const updatedSpines = session.spines.map((spine) => {
      if (spine.id === spineId) {
        return {
          ...spine,
          selectedCandidate: candidate,
          reviewStatus: candidate ? ('ready_to_add' as const) : ('unresolved' as const),
          isSelectedForBatch: candidate !== null,
        };
      }
      return spine;
    });
    setSession({ ...session, spines: updatedSpines });
  };

  const handleFieldCorrection = (spineId: string, field: string, value: string) => {
    if (!session) return;
    const updatedSpines = session.spines.map((spine) => {
      if (spine.id === spineId) {
        const updatedCorrections = { ...spine.userCorrections, [field]: value };
        return {
          ...spine,
          userCorrections: updatedCorrections,
          reviewStatus: 'ready_to_add' as const,
          isSelectedForBatch: true,
        };
      }
      return spine;
    });
    setSession({ ...session, spines: updatedSpines });
  };

  const handleDeleteSpine = (spineId: string) => {
    if (!session) return;
    const updatedSpines = session.spines.filter((s) => s.id !== spineId);
    setSession({
      ...session,
      spines: updatedSpines,
      totalSpinesDetected: updatedSpines.length,
      unresolvedCount: updatedSpines.filter((s) => s.reviewStatus === 'unresolved').length,
    });
  };

  const handleAddManualSpine = () => {
    if (!session) return;
    const newSpineId = `spine-${session.spines.length + 1}`;
    const newSpine: DetectedSpine = {
      id: newSpineId,
      boundingBox: { x: 10, y: 10, width: 20, height: 80 },
      croppedSpineDataUrl: '',
      ocrRawText: '',
      ocrCleanText: '',
      detectedTitle: 'New Undetected Book',
      detectedAuthor: '',
      detectedPublisher: '',
      detectedIsbn: null,
      ocrConfidence: 100,
      candidates: [],
      selectedCandidate: null,
      userCorrections: { title: 'New Undetected Book' },
      isSelectedForBatch: true,
      reviewStatus: 'needs_review',
      provenance: 'Manually added region',
    };
    setSession({
      ...session,
      spines: [...session.spines, newSpine],
      totalSpinesDetected: session.spines.length + 1,
    });
    setEditingSpineId(newSpineId);
  };

  const handleEnhanceWithAi = async () => {
    if (!session) return;
    const unresolved = session.spines.filter((s) => s.reviewStatus === 'unresolved' || s.reviewStatus === 'needs_review');
    if (unresolved.length === 0) return;

    setProcessingProgressText(dict.bookshelfScan.enhancingWithAi || 'Analyzing with AI...');
    setIsProcessing(true);

    const payload = unresolved.map((u) => ({ id: u.id, ocrTitle: u.detectedTitle, ocrAuthor: u.detectedAuthor }));
    const sampleCrop = unresolved[0]?.croppedSpineDataUrl || '';

    const res = await enhanceUnresolvedSpinesAction(payload, sampleCrop);
    setIsProcessing(false);

    if (res.success && res.enhancedSpines.length > 0) {
      const updatedSpines = session.spines.map((spine) => {
        const enh = res.enhancedSpines.find((e) => e.spineId === spine.id);
        if (enh && enh.candidates.length > 0) {
          return {
            ...spine,
            detectedTitle: enh.proposedTitle || spine.detectedTitle,
            detectedAuthor: enh.proposedAuthor || spine.detectedAuthor,
            candidates: enh.candidates,
            selectedCandidate: enh.candidates[0],
            reviewStatus: 'ready_to_add' as const,
            provenance: enh.provenance,
            isSelectedForBatch: true,
          };
        }
        return spine;
      });

      setSession({
        ...session,
        spines: updatedSpines,
        unresolvedCount: updatedSpines.filter((s) => s.reviewStatus === 'unresolved').length,
      });
    } else if (res.error) {
      alert(res.error);
    }
  };

  const handleExecuteBatchAdd = async () => {
    if (!session) return;
    const selectedSpines = session.spines.filter((s) => s.isSelectedForBatch);
    if (selectedSpines.length === 0) return;

    setIsBatchAdding(true);
    setBatchNotice(null);

    const confirmedBooks: ConfirmedBookshelfBook[] = selectedSpines.map((spine) => {
      const cand = spine.selectedCandidate;
      const title = spine.userCorrections.title || (cand?.title || spine.detectedTitle);
      const authorName = spine.userCorrections.author || (cand?.authors[0] || spine.detectedAuthor || 'Unknown Author');
      const isbn = spine.userCorrections.isbn || (cand?.isbn13 || spine.detectedIsbn || null);
      const publisher = spine.userCorrections.publisher || (cand?.publisher || spine.detectedPublisher || null);
      const language = spine.userCorrections.language || (cand?.language || null);
      const status = spine.userCorrections.status || session.defaultStatus;

      return {
        spineId: spine.id,
        title,
        authorName,
        isbn,
        publisher,
        publicationYear: cand?.publicationYear || null,
        language,
        status,
        provider: cand ? cand.provider : 'manual',
        providerId: cand?.providerId,
        matchType: cand ? cand.matchType : 'manual',
        candidateCoverUrl: cand?.coverUrl || null,
        userCapturedCoverPath: spine.userCorrections.userCoverPath || null,
        forceNoCover: spine.userCorrections.forceNoCover || false,
      };
    });

    try {
      const result = await batchAddBookshelfBooksAction(confirmedBooks);
      setIsBatchAdding(false);

      if (result.success || result.totalAdded > 0) {
        clearBookshelfSession();
        setBatchNotice(
          `${result.totalAdded} ${dict.bookshelfScan.batchAddSuccess}`
        );
        setTimeout(() => {
          router.push('/library');
        }, 1500);
      } else {
        setBatchNotice(result.errors[0] || dict.addBook.errorMessage);
      }
    } catch (err: unknown) {
      setIsBatchAdding(false);
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setBatchNotice(msg);
    }
  };

  const selectedCount = session ? session.spines.filter((s) => s.isSelectedForBatch).length : 0;

  return (
    <AppPageContainer testId="bookshelf-scan-page">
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
          <Library className="w-6 h-6 text-amber-500" />
          <span>{dict.bookshelfScan.title}</span>
        </h1>
        <p className="text-xs text-slate-400">{dict.bookshelfScan.instruction}</p>
      </div>

      {/* Unfinished Session Recovery Banner */}
      {hasUnfinishedSession && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="flex-1">
              <h3 className="text-sm font-bold text-white">{dict.bookshelfScan.unfinishedSessionNotice}</h3>
              <p className="text-xs text-slate-400">Resume your previous shelf review session without re-scanning.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleResumeSession}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl shadow-md transition-all"
            >
              {dict.bookshelfScan.btnContinueSession}
            </button>
            <button
              onClick={handleDiscardSession}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
            >
              {dict.bookshelfScan.btnDiscardSession}
            </button>
          </div>
        </div>
      )}

      {/* Main Flow */}
      {!session || session.stage === 'capturing' ? (
        <div className="space-y-6">
          {/* Photography Guidance Card */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-400" />
              <span>{dict.bookshelfScan.guidanceTitle}</span>
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <span>{dict.bookshelfScan.guidanceRow}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <span>{dict.bookshelfScan.guidanceParallel}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <span>{dict.bookshelfScan.guidanceHeight}</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                <span>{dict.bookshelfScan.guidanceLighting}</span>
              </li>
            </ul>
          </div>

          {/* Capture Controls */}
          <div className="border-2 border-dashed border-slate-800 hover:border-amber-500/50 bg-slate-900/40 rounded-2xl p-10 text-center space-y-6 transition-colors">
            <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto text-amber-400">
              <Camera className="w-8 h-8" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="text-base font-bold text-white">{dict.bookshelfScan.title}</h3>
              <p className="text-xs text-slate-400">{dict.bookshelfScan.instruction}</p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>{dict.bookshelfScan.btnStartScan}</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4 text-slate-400" />
                <span>{dict.bookshelfScan.btnUploadGallery}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageFileSelected(file);
                }}
                className="hidden"
              />
            </div>
          </div>
        </div>
      ) : session.stage === 'adjusting_spines' && preparedImage ? (
        /* Interactive Spine Region Adjuster UI */
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>Adjust Spine Regions</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    {adjustedBoxes.length} Spines Detected
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Verify or adjust book boundaries before running OCR. Click any spine region to select it.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedBoxIndex !== null && (
                  <>
                    <button
                      onClick={() => handleSplitBox(selectedBoxIndex)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-400 rounded-xl border border-slate-700 transition-colors"
                    >
                      Split Region
                    </button>
                    {selectedBoxIndex < adjustedBoxes.length - 1 && (
                      <button
                        onClick={() => handleMergeNextBox(selectedBoxIndex)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-amber-400 rounded-xl border border-slate-700 transition-colors"
                      >
                        Merge Next
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteBox(selectedBoxIndex)}
                      className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-400 rounded-xl border border-rose-500/30 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
                <button
                  onClick={handleAddBox}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>Add Region</span>
                </button>
              </div>
            </div>

            {/* Interactive Image & SVG Bounding Box Overlay */}
            <div className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950">
              <img
                src={preparedImage.previewUrl}
                alt="Bookshelf photo"
                className="w-full h-auto object-contain max-h-[600px] select-none block"
              />
              <svg className="absolute inset-0 w-full h-full pointer-events-auto" viewBox="0 0 100 100" preserveAspectRatio="none">
                {adjustedBoxes.map((box, idx) => {
                  const isSelected = selectedBoxIndex === idx;
                  return (
                    <g key={idx} onClick={() => setSelectedBoxIndex(idx)} className="cursor-pointer">
                      <rect
                        x={box.x}
                        y={box.y}
                        width={box.width}
                        height={box.height}
                        fill={isSelected ? 'rgba(245, 158, 11, 0.25)' : 'rgba(59, 130, 246, 0.15)'}
                        stroke={isSelected ? '#f59e0b' : '#3b82f6'}
                        strokeWidth={isSelected ? '1.2' : '0.8'}
                        rx="0.5"
                      />
                      <text
                        x={box.x + box.width / 2}
                        y={box.y + 6}
                        fill="#ffffff"
                        fontSize="3.5"
                        fontWeight="bold"
                        textAnchor="middle"
                        className="select-none pointer-events-none drop-shadow"
                      >
                        #{idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <button
                onClick={handleStartNewSession}
                className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
              >
                Retake Photo
              </button>

              <button
                onClick={handleRunOcrOnConfirmedSpines}
                disabled={adjustedBoxes.length === 0}
                className="w-full sm:w-auto px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Regions & Run OCR ({adjustedBoxes.length})</span>
              </button>
            </div>
          </div>
        </div>
      ) : isProcessing ? (
        /* Processing Progress View */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-12 text-center space-y-6 shadow-2xl">
          <Loader2 className="w-12 h-12 text-amber-500 animate-spin mx-auto" />
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-white">{processingProgressText}</h3>
            <p className="text-xs text-slate-400">Processing shelf geometry, reading rotated spine text, and querying catalog providers.</p>
          </div>
        </div>
      ) : (
        /* Review Screen — Compact Grid & Batch Actions */
        <div className="space-y-6">
          {/* Top Review Bar & Batch Actions */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{dict.bookshelfScan.reviewTitle}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    {session.spines.length} {dict.library.booksCount}
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">{dict.bookshelfScan.reviewSubtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleSelectAllHighConfidence}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 rounded-xl border border-slate-700 transition-colors"
                >
                  {dict.bookshelfScan.btnSelectAll}
                </button>
                <button
                  onClick={handleDeselectAll}
                  className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-400 rounded-xl border border-slate-800 transition-colors"
                >
                  {dict.bookshelfScan.btnDeselectAll}
                </button>
                <button
                  onClick={handleAddManualSpine}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 rounded-xl border border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>{dict.bookshelfScan.btnAddManualSpine}</span>
                </button>
                {hasVisionProvider ? (
                  <button
                    onClick={handleEnhanceWithAi}
                    className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{dict.bookshelfScan.btnEnhanceWithAi}</span>
                  </button>
                ) : (
                  <Link
                    href="/profile/providers"
                    className="text-xs text-slate-400 hover:text-amber-400 transition-colors underline flex items-center gap-1 px-2 py-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500/70" />
                    <span>Connect an AI provider to improve unresolved matches</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Batch Status Selector & Submit Button */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <label className="text-xs font-semibold text-slate-400">{dict.bookshelfScan.btnBatchStatus}:</label>
                <select
                  value={session.defaultStatus}
                  onChange={(e) => handleBatchStatusChange(e.target.value as BookStatus)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="want_to_read">{dict.status.wantToRead}</option>
                  <option value="reading">{dict.status.reading}</option>
                  <option value="read">{dict.status.read}</option>
                  <option value="to_buy">{dict.library.filterToBuy}</option>
                </select>
              </div>

              <button
                onClick={handleExecuteBatchAdd}
                disabled={selectedCount === 0 || isBatchAdding}
                className="w-full sm:w-auto px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isBatchAdding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Adding Books...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {dict.bookshelfScan.btnBatchAdd} ({selectedCount})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Scan Quality Summary Banner */}
          {session.spines.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-white">Scan Quality Summary:</span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                  {session.spines.length} Spines Detected
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-medium">
                  {session.spines.filter((s) => s.reviewStatus === 'ready_to_add').length} High Confidence
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 font-medium">
                  {session.spines.filter((s) => s.reviewStatus === 'unresolved').length} Unreadable / Unresolved
                </span>
                {session.spines.filter((s) => s.reviewStatus === 'needs_review' || s.reviewStatus === 'multiple_matches').length > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/30 font-medium">
                    {session.spines.filter((s) => s.reviewStatus === 'needs_review' || s.reviewStatus === 'multiple_matches').length} Needs Review
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleStartNewSession}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  <span>Retake Photo</span>
                </button>
              </div>
            </div>
          )}

          {/* Batch Notice Toast */}
          {batchNotice && (
            <div className="flex items-center gap-2 p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-medium text-amber-300 shadow-md">
              <Info className="w-4 h-4 flex-shrink-0" />
              <span>{batchNotice}</span>
            </div>
          )}

          {/* Spines Review List / Grid */}
          <div className="space-y-4">
            {session.spines.map((spine, idx) => (
              <div
                key={spine.id}
                className={`bg-slate-900 border rounded-2xl p-4 sm:p-5 transition-all space-y-4 ${
                  spine.isSelectedForBatch
                    ? 'border-amber-500/50 shadow-lg'
                    : 'border-slate-800 opacity-80 hover:opacity-100'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  {/* Selection Checkbox & Spine Crop Preview */}
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <input
                      type="checkbox"
                      checked={spine.isSelectedForBatch}
                      onChange={(e) => {
                        const updatedSpines = session.spines.map((s) =>
                          s.id === spine.id ? { ...s, isSelectedForBatch: e.target.checked } : s
                        );
                        setSession({ ...session, spines: updatedSpines });
                      }}
                      className="w-5 h-5 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500 cursor-pointer"
                    />

                    {spine.croppedSpineDataUrl ? (
                      <div className="w-12 h-20 bg-slate-950 rounded-lg overflow-hidden border border-slate-800 flex-shrink-0">
                        <img
                          src={spine.croppedSpineDataUrl}
                          alt={`Spine ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-12 h-20 bg-slate-800 rounded-lg flex items-center justify-center text-slate-500 text-[10px] flex-shrink-0">
                        No Crop
                      </div>
                    )}
                  </div>

                  {/* Spine Metadata & Match Status */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                          spine.reviewStatus === 'ready_to_add'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : spine.reviewStatus === 'already_in_library'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                            : spine.reviewStatus === 'multiple_matches'
                            ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {spine.reviewStatus === 'ready_to_add'
                          ? dict.bookshelfScan.statusReadyToAdd
                          : spine.reviewStatus === 'already_in_library'
                          ? dict.bookshelfScan.statusAlreadyInLibrary
                          : spine.reviewStatus === 'multiple_matches'
                          ? dict.bookshelfScan.statusMultipleMatches
                          : dict.bookshelfScan.statusNeedsReview}
                      </span>

                      {spine.selectedCandidate && (
                        <span className="text-[10px] text-slate-500">
                          Source: {spine.selectedCandidate.provider} ({spine.selectedCandidate.matchType})
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-white truncate">
                      {spine.userCorrections.title || spine.detectedTitle || 'Untitled Book'}
                    </h3>
                    <p className="text-xs text-amber-400 truncate">
                      {spine.userCorrections.author || spine.detectedAuthor || 'Unknown Author'}
                    </p>

                    {spine.duplicateWarning && (
                      <p className="text-[11px] text-amber-300 font-medium flex items-center gap-1 mt-1">
                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{spine.duplicateWarning}</span>
                      </p>
                    )}

                    <p className="text-[10px] text-slate-500">{spine.provenance}</p>
                  </div>

                  {/* Actions (Edit / Delete) */}
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => setEditingSpineId(editingSpineId === spine.id ? null : spine.id)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleDeleteSpine(spine.id)}
                      className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Inline Editing & Candidate Selection Panel */}
                {editingSpineId === spine.id && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4 mt-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Title</label>
                        <input
                          type="text"
                          value={spine.userCorrections.title || spine.detectedTitle}
                          onChange={(e) => handleFieldCorrection(spine.id, 'title', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Author</label>
                        <input
                          type="text"
                          value={spine.userCorrections.author || spine.detectedAuthor}
                          onChange={(e) => handleFieldCorrection(spine.id, 'author', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      </div>
                    </div>

                    {/* Candidate Selectors */}
                    {spine.candidates.length > 0 && (
                      <div className="space-y-2">
                        <label className="block text-[11px] font-semibold text-slate-400">Candidate Matches</label>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {spine.candidates.map((cand, cIdx) => (
                            <div
                              key={cIdx}
                              onClick={() => handleCandidateChange(spine.id, cand)}
                              className={`p-2 rounded-lg border text-xs cursor-pointer flex items-center justify-between ${
                                spine.selectedCandidate?.providerId === cand.providerId
                                  ? 'bg-amber-500/10 border-amber-500 text-amber-300 font-semibold'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <span>
                                {cand.title} — {cand.authors[0]} ({cand.provider})
                              </span>
                              <span className="text-[10px] text-slate-500">Score: {cand.score}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </AppPageContainer>
  );
}
