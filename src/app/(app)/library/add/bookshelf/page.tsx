'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Edit3,
  Trash2,
  Plus,
  Sparkles,
  RotateCcw,
  Maximize2,
  Bug,
} from 'lucide-react';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { normalizeImageExif } from '@/lib/services/bookshelf/exif';
import {
  type NormalizedBox,
  type PixelBox,
  normalizedToSourceBox,
} from '@/lib/services/bookshelf/coordinates';
import { extractHighResCrop } from '@/lib/services/bookshelf/image-pipeline';
import { validateCropInvariants } from '@/lib/services/bookshelf/crop-validator';
import {
  segmentSpinesFromPixels,
  splitSpineBox,
  mergeSpineBoxes,
} from '@/lib/services/bookshelf/spine-detection';
import { recognizeSpineText } from '@/lib/services/bookshelf/spine-ocr';
import { createReusableOcrWorker, terminateReusableWorker } from '@/lib/services/ocr/ocr-service';
import { checkSpineDuplicates } from '@/lib/services/bookshelf/candidate-matching';
import {
  saveBookshelfSession,
  loadBookshelfSession,
  clearBookshelfSession,
} from '@/lib/services/bookshelf/session-store';
import {
  batchAddBookshelfBooksAction,
  findSpineCandidatesAction,
} from '@/lib/actions/bookshelf';
import { getConnectedProvidersMetadataAction } from '@/lib/actions/providers';
import type {
  BookshelfScanSession,
  DetectedSpine,
  ConfirmedBookshelfBook,
  BookshelfCandidate,
  SpineBoundingBox,
  SpineReviewStatus,
} from '@/lib/services/bookshelf/types';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function BookshelfScanPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');

  const [session, setSession] = useState<BookshelfScanSession | null>(null);

  // Image Lifecycle State
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [exifOrientation, setExifOrientation] = useState<number>(1);
  const [preparedImage, setPreparedImage] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  // Shelf-Row Selection State (Crop to Bookshelf Row)
  const defaultRowCrop: SpineBoundingBox = { x: 0, y: 15, width: 100, height: 70 };
  const [shelfRowCrop, setShelfRowCrop] = useState<SpineBoundingBox>(defaultRowCrop);

  // Touch Pointer Drag State
  const [activeDragTarget, setActiveDragTarget] = useState<
    'top' | 'bottom' | 'left' | 'right' | 'move' | 'region-left' | 'region-right' | 'region-top' | 'region-bottom' | null
  >(null);
  const [dragStartPoint, setDragStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [initialCropState, setInitialCropState] = useState<SpineBoundingBox | null>(null);

  // Mobile Touch Region Editor State
  const [adjustedBoxes, setAdjustedBoxes] = useState<SpineBoundingBox[]>([]);
  const [boxHistory, setBoxHistory] = useState<SpineBoundingBox[][]>([]);
  const [selectedBoxIndex, setSelectedBoxIndex] = useState<number | null>(null);
  const [selectedCropPreviewUrl, setSelectedCropPreviewUrl] = useState<string | null>(null);

  // Dev / Debug Mode State
  const [debugMode, setDebugMode] = useState(false);
  const [debugLogs, setDebugLogs] = useState<string[]>([]);
  const [cropDebugDetails, setCropDebugDetails] = useState<
    {
      spineIndex: number;
      cropHash: string;
      sourceWidth: number;
      upscaledWidth: number;
      rawConfidence: number;
      textQuality: number;
      finalConfidence: number;
      rawText: string;
    }[]
  >([]);

  const [userLibraryEntries, setUserLibraryEntries] = useState<
    { id: string; title: string; authors: string[]; isbn: string | null }[]
  >([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgressText, setProcessingProgressText] = useState('');
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const dict = getDictionary(locale);

  useEffect(() => {
    async function initPage() {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('debug') === 'true') {
          setDebugMode(true);
        }

        const cookieLocale = document.cookie
          .split('; ')
          .find((row) => row.startsWith('NEXT_LOCALE='))
          ?.split('=')[1] as Locale | undefined;
        if (cookieLocale === 'tr' || cookieLocale === 'en') {
          setLocale(cookieLocale);
        }
      }

      // Check active connected vision AI provider
      try {
        await getConnectedProvidersMetadataAction();
      } catch {
        // Safe catch
      }

      // Fetch user library for duplicate detection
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

      // Restore session if present
      const savedSession = loadBookshelfSession();
      if (savedSession && savedSession.spines.length > 0 && savedSession.stage !== 'completed') {
        // Ready for session resume
      }
    }
    initPage();
  }, []);

  useEffect(() => {
    if (session) {
      saveBookshelfSession(session);
    }
  }, [session]);

  // Update selected region zoomed crop preview
  useEffect(() => {
    async function updateZoomedPreview() {
      if (selectedBoxIndex === null || !adjustedBoxes[selectedBoxIndex] || !preparedImage) {
        setSelectedCropPreviewUrl(null);
        return;
      }
      const box = adjustedBoxes[selectedBoxIndex];
      const norm: NormalizedBox = {
        x: box.x / 100,
        y: box.y / 100,
        width: box.width / 100,
        height: box.height / 100,
      };
      const crop = await extractHighResCrop(preparedImage.previewUrl, preparedImage, norm);
      setSelectedCropPreviewUrl(crop.cropDataUrl);
    }
    updateZoomedPreview();
  }, [selectedBoxIndex, adjustedBoxes, preparedImage]);

  const addDebugLog = (msg: string) => {
    setDebugLogs((prev) => [...prev, `[${new Date().toISOString().slice(11, 19)}] ${msg}`]);
  };

  const handleStartNewSession = () => {
    clearBookshelfSession();
    setPreparedImage(null);
    setAdjustedBoxes([]);
    setBoxHistory([]);
    setSelectedBoxIndex(null);
    setOriginalFile(null);
    setCropDebugDetails([]);
    setShelfRowCrop(defaultRowCrop);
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

  // Step 1: Photo Selection & EXIF Normalization
  const handleImageFileSelected = async (file: File) => {
    if (!file) return;

    setOriginalFile(file);
    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stagePreparing);
    addDebugLog(`File selected: ${file.name} (${Math.round(file.size / 1024)} KB)`);

    try {
      // EXIF Normalization
      const normalized = await normalizeImageExif(file);
      setExifOrientation(normalized.exifOrientation);
      addDebugLog(
        `EXIF Tag: ${normalized.exifOrientation}, Upright Dimensions: ${normalized.uprightWidth}x${normalized.uprightHeight}`
      );

      const prepared = {
        blob: file,
        previewUrl: normalized.uprightDataUrl,
        width: normalized.uprightWidth,
        height: normalized.uprightHeight,
      };
      setPreparedImage(prepared);
      setShelfRowCrop(defaultRowCrop);

      const newSession: BookshelfScanSession = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        originalImagePreviewUrl: prepared.previewUrl,
        shelfRowCrop: defaultRowCrop,
        stage: 'cropping_shelf',
        spines: [],
        defaultStatus: 'want_to_read',
        totalSpinesDetected: 0,
        unresolvedCount: 0,
      };

      setSession(newSession);
      saveBookshelfSession(newSession);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setBatchNotice(msg);
      addDebugLog(`Image prep error: ${msg}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Step 2: Reset Shelf-Row Crop
  const handleResetRowCrop = () => {
    setShelfRowCrop(defaultRowCrop);
    addDebugLog(`Reset shelf-row crop to default: y=${defaultRowCrop.y}%, h=${defaultRowCrop.height}%`);
  };

  // Pointer Event Handlers for Touch Dragging
  const handlePointerDownRowCrop = (
    target: 'top' | 'bottom' | 'move',
    e: React.PointerEvent<SVGElement | HTMLDivElement>
  ) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragTarget(target);
    setDragStartPoint({ x: e.clientX, y: e.clientY });
    setInitialCropState({ ...shelfRowCrop });
  };

  const handlePointerMoveRowCrop = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (!activeDragTarget || !dragStartPoint || !initialCropState || !editorContainerRef.current) return;

    const rect = editorContainerRef.current.getBoundingClientRect();
    if (rect.height <= 0) return;

    const deltaYPercent = ((e.clientY - dragStartPoint.y) / rect.height) * 100;

    if (activeDragTarget === 'top') {
      const newY = Math.max(0, Math.min(initialCropState.y + initialCropState.height - 15, initialCropState.y + deltaYPercent));
      const newH = initialCropState.height + (initialCropState.y - newY);
      setShelfRowCrop({ ...shelfRowCrop, y: parseFloat(newY.toFixed(2)), height: parseFloat(newH.toFixed(2)) });
    } else if (activeDragTarget === 'bottom') {
      const newH = Math.max(15, Math.min(100 - initialCropState.y, initialCropState.height + deltaYPercent));
      setShelfRowCrop({ ...shelfRowCrop, height: parseFloat(newH.toFixed(2)) });
    } else if (activeDragTarget === 'move') {
      const newY = Math.max(0, Math.min(100 - initialCropState.height, initialCropState.y + deltaYPercent));
      setShelfRowCrop({ ...shelfRowCrop, y: parseFloat(newY.toFixed(2)) });
    }
  };

  const handlePointerUpRowCrop = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (activeDragTarget) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe catch
      }
      setActiveDragTarget(null);
      setDragStartPoint(null);
      setInitialCropState(null);
    }
  };

  // Step 3: Confirm Shelf Row & Run Spine Segmentation
  const handleConfirmShelfRowCrop = async () => {
    if (!session || !preparedImage) return;

    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stageDetecting);
    addDebugLog(`Confirming shelf-row crop: y=${shelfRowCrop.y}%, h=${shelfRowCrop.height}%`);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = preparedImage.width;
      canvas.height = preparedImage.height;
      const ctx = canvas.getContext('2d');

      const img = new Image();
      await new Promise((resolve) => {
        img.onload = resolve;
        img.src = preparedImage.previewUrl;
      });

      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const detected = segmentSpinesFromPixels(imgData, shelfRowCrop);

        setAdjustedBoxes(detected);
        setBoxHistory([detected]);
        addDebugLog(`Spines segmented: ${detected.length} regions within shelf row`);

        const updatedSession: BookshelfScanSession = {
          ...session,
          shelfRowCrop,
          stage: 'adjusting_spines',
          totalSpinesDetected: detected.length,
        };

        setSession(updatedSession);
        saveBookshelfSession(updatedSession);
      }
    } catch (err: unknown) {
      addDebugLog(`Segmentation error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Step 4: Interactive Touch Region Editor Handlers
  const pushBoxHistory = (newBoxes: SpineBoundingBox[]) => {
    setBoxHistory((prev) => [...prev, newBoxes]);
    setAdjustedBoxes(newBoxes);
  };

  const handleUndoRegionEdit = () => {
    if (boxHistory.length > 1) {
      const prev = boxHistory[boxHistory.length - 2];
      setBoxHistory((h) => h.slice(0, h.length - 1));
      setAdjustedBoxes(prev);
    }
  };

  const handleSplitBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length) return;
    const target = adjustedBoxes[index];
    const [b1, b2] = splitSpineBox(target);
    const updated = [...adjustedBoxes.slice(0, index), b1, b2, ...adjustedBoxes.slice(index + 1)];
    pushBoxHistory(updated);
    setSelectedBoxIndex(index);
  };

  const handleMergeNextBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length - 1) return;
    const merged = mergeSpineBoxes(adjustedBoxes[index], adjustedBoxes[index + 1]);
    const updated = [...adjustedBoxes.slice(0, index), merged, ...adjustedBoxes.slice(index + 2)];
    pushBoxHistory(updated);
    setSelectedBoxIndex(Math.min(index, updated.length - 1));
  };

  const handleDeleteBox = (index: number) => {
    if (index < 0 || index >= adjustedBoxes.length) return;
    const updated = adjustedBoxes.filter((_, i) => i !== index);
    pushBoxHistory(updated);
    setSelectedBoxIndex(null);
  };

  const handleAddBox = () => {
    const yVal = shelfRowCrop ? shelfRowCrop.y : 15;
    const hVal = shelfRowCrop ? shelfRowCrop.height : 70;
    const newBox: SpineBoundingBox = { x: 40, y: yVal, width: 12, height: hVal };
    const updated = [...adjustedBoxes, newBox];
    pushBoxHistory(updated);
    setSelectedBoxIndex(updated.length - 1);
  };

  // Step 5: High-Resolution Source-Coordinate OCR Execution
  const handleRunOcrOnConfirmedSpines = async () => {
    if (!session || !preparedImage || adjustedBoxes.length === 0) return;

    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stageReading || 'Initializing Tesseract OCR...');
    setCropDebugDetails([]);
    addDebugLog(`Running OCR on ${adjustedBoxes.length} confirmed regions...`);

    let ocrWorker: unknown = null;

    try {
      ocrWorker = await createReusableOcrWorker((_prog: number, status: string) => {
        setProcessingProgressText(status);
      });

      const detectedSpines: DetectedSpine[] = [];
      const debugDetailsList = [];

      for (let i = 0; i < adjustedBoxes.length; i++) {
        const box = adjustedBoxes[i];
        const spineId = `spine-${i + 1}`;

        setProcessingProgressText(`${dict.bookshelfScan.stageReading} (${i + 1}/${adjustedBoxes.length})`);

        const norm: NormalizedBox = {
          x: box.x / 100,
          y: box.y / 100,
          width: box.width / 100,
          height: box.height / 100,
        };

        const sourcePixelBox: PixelBox = normalizedToSourceBox(norm, preparedImage);

        // Extract high-res PNG crop directly from upright source image
        const highRes = await extractHighResCrop(preparedImage.previewUrl, preparedImage, norm);

        // Validate crop invariants & shelf-row containment before OCR
        const validation = validateCropInvariants(
          norm,
          preparedImage,
          sourcePixelBox,
          highRes.cropHash,
          shelfRowCrop
        );

        if (!validation.isValid) {
          addDebugLog(`Region #${i + 1} validation rejected: ${validation.error}`);
          detectedSpines.push({
            id: spineId,
            boundingBox: box,
            croppedSpineDataUrl: highRes.cropDataUrl,
            ocrRawText: '',
            ocrCleanText: '',
            detectedTitle: '',
            detectedAuthor: '',
            detectedPublisher: '',
            detectedIsbn: null,
            ocrConfidence: 0,
            candidates: [],
            selectedCandidate: null,
            userCorrections: {},
            isSelectedForBatch: false,
            reviewStatus: 'unresolved',
            provenance: `Rejected Crop Validation: ${validation.error}`,
          });
          continue;
        }

        // Run multi-orientation WebAssembly OCR
        const ocrRes = await recognizeSpineText(highRes.cropDataUrl, locale, ocrWorker);

        debugDetailsList.push({
          spineIndex: i + 1,
          cropHash: highRes.cropHash,
          sourceWidth: sourcePixelBox.width,
          upscaledWidth: Math.max(120, sourcePixelBox.width),
          rawConfidence: ocrRes.ocrMeanConfidence,
          textQuality: ocrRes.textQualityScore,
          finalConfidence: ocrRes.finalConfidence,
          rawText: ocrRes.rawText,
        });

        setProcessingProgressText(`${dict.bookshelfScan.stageMatching} (${i + 1}/${adjustedBoxes.length})`);

        // Search metadata providers
        let matchRes: {
          reviewStatus: SpineReviewStatus;
          candidates: BookshelfCandidate[];
          selectedCandidate: BookshelfCandidate | null;
          provenance: string;
        } = {
          reviewStatus: 'unresolved',
          candidates: [],
          selectedCandidate: null,
          provenance: 'Metadata provider query skipped',
        };

        if (ocrRes.suggestedTitle) {
          matchRes = await findSpineCandidatesAction(
            ocrRes.suggestedTitle,
            ocrRes.suggestedAuthor,
            ocrRes.suggestedIsbn
          );
        }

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
          croppedSpineDataUrl: highRes.cropDataUrl,
          ocrRawText: ocrRes.rawText,
          ocrCleanText: ocrRes.cleanText,
          detectedTitle: ocrRes.suggestedTitle || (matchRes.selectedCandidate?.title || ''),
          detectedAuthor: ocrRes.suggestedAuthor || (matchRes.selectedCandidate?.authors[0] || ''),
          detectedPublisher: ocrRes.suggestedPublisher || '',
          detectedIsbn: ocrRes.suggestedIsbn || (matchRes.selectedCandidate?.isbn13 || null),
          ocrConfidence: ocrRes.finalConfidence,
          candidates: matchRes.candidates,
          selectedCandidate: matchRes.selectedCandidate,
          userCorrections: {},
          isSelectedForBatch: reviewStatus === 'ready_to_add',
          reviewStatus,
          duplicateWarning: dupRes.warning,
          alreadyInLibraryEntryId: dupRes.existingEntryId,
          provenance: `${matchRes.provenance} | Crop SHA256: ${highRes.cropHash.slice(0, 12)}`,
        });
      }

      setCropDebugDetails(debugDetailsList);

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
      addDebugLog(`OCR error: ${msg}`);
    } finally {
      await terminateReusableWorker(ocrWorker);
      setIsProcessing(false);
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
      const authorName =
        spine.userCorrections.author || (cand?.authors[0] || spine.detectedAuthor || 'Unknown Author');
      const isbn = spine.userCorrections.isbn || (cand?.isbn13 || spine.detectedIsbn || null);
      const publisher =
        spine.userCorrections.publisher || (cand?.publisher || spine.detectedPublisher || null);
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
      const res = await batchAddBookshelfBooksAction(confirmedBooks);
      if (res.success) {
        clearBookshelfSession();
        router.push('/library');
      } else {
        setBatchNotice(res.errors.join(', '));
      }
    } catch (err: unknown) {
      setBatchNotice(err instanceof Error ? err.message : 'Batch add failed');
    } finally {
      setIsBatchAdding(false);
    }
  };

  return (
    <AppPageContainer>
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/library"
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-100">{dict.bookshelfScan.title}</h1>
            <p className="text-xs text-slate-400">{dict.bookshelfScan.instruction}</p>
          </div>
        </div>

        <button
          onClick={() => setDebugMode(!debugMode)}
          className={`px-3 py-1.5 rounded-xl border text-xs font-mono transition-colors flex items-center gap-1.5 ${
            debugMode
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Bug className="w-3.5 h-3.5" />
          <span>Debug View</span>
        </button>
      </div>

      {/* Dev / Debug Panel View */}
      {debugMode && (
        <div className="mb-6 p-4 bg-slate-950/90 border border-amber-500/30 rounded-2xl text-xs font-mono text-slate-300 space-y-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-bold text-amber-400 flex items-center gap-1.5">
              <Bug className="w-4 h-4" /> iOS Safari/PWA Diagnostic Audit
            </span>
            <span className="text-[10px] text-slate-500">EXIF Orientation: {exifOrientation}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div>
              <span className="text-slate-500">File:</span> {originalFile?.name || 'N/A'}
            </div>
            <div>
              <span className="text-slate-500">Byte Size:</span>{' '}
              {originalFile ? `${Math.round(originalFile.size / 1024)} KB` : 'N/A'}
            </div>
            <div>
              <span className="text-slate-500">EXIF Tag:</span> {exifOrientation}
            </div>
            <div>
              <span className="text-slate-500">Upright WxH:</span>{' '}
              {preparedImage ? `${preparedImage.width}x${preparedImage.height}` : 'N/A'}
            </div>
          </div>

          {cropDebugDetails.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-900">
              <div className="font-bold text-slate-400 text-[10px] uppercase">
                Crop Hashes & Honest Confidence Metrics ({cropDebugDetails.length} crops):
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1 text-[10px]">
                {cropDebugDetails.map((c) => (
                  <div key={c.spineIndex} className="p-1.5 bg-slate-900/60 rounded border border-slate-800/80">
                    <span className="text-amber-400 font-bold">Region #{c.spineIndex}</span> | Source W:{' '}
                    {c.sourceWidth}px → Upscaled W: {c.upscaledWidth}px | Hash:{' '}
                    <span className="text-emerald-400">{c.cropHash.slice(0, 16)}...</span>
                    <div className="text-slate-300">
                      Raw OCR Conf: {c.rawConfidence}% | Quality Score: {c.textQuality}% |{' '}
                      <span className="font-bold text-amber-300">Final Display Conf: {c.finalConfidence}%</span>
                    </div>
                    <div className="text-slate-400 truncate">Text: &quot;{c.rawText}&quot;</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="max-h-24 overflow-y-auto bg-black/40 p-2 rounded text-[10px] space-y-0.5 text-slate-400">
            {debugLogs.map((log, idx) => (
              <div key={idx}>{log}</div>
            ))}
          </div>
        </div>
      )}

      {/* Main Flow Views */}
      {!session || session.stage === 'capturing' ? (
        /* Stage 1: Capturing & Photo Selection */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
            <Camera className="w-8 h-8" />
          </div>

          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-lg font-bold text-slate-100">Scan Bookshelf Photograph</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Take or upload a clear photo of upright book spines. EXIF orientation and touch crop controls are fully supported.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-xs mx-auto">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Select Photograph</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImageFileSelected(file);
              }}
            />
          </div>
        </div>
      ) : session.stage === 'cropping_shelf' && preparedImage ? (
        /* Stage 2: Crop to Bookshelf Row with Pointer Events Touch Controls */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-amber-400" />
                <span>Crop to Bookshelf Row</span>
              </h2>
              <p className="text-xs text-slate-400">
                Drag the top/bottom handles to select ONLY the row of upright books.
              </p>
            </div>
            <button
              onClick={handleResetRowCrop}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Row</span>
            </button>
          </div>

          {/* Upright Photo Preview & Touch Interactive Crop Box */}
          <div
            ref={editorContainerRef}
            className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 select-none touch-none"
            style={{ touchAction: 'none' }}
            onPointerMove={handlePointerMoveRowCrop}
            onPointerUp={handlePointerUpRowCrop}
            onPointerCancel={handlePointerUpRowCrop}
          >
            <img
              src={preparedImage.previewUrl}
              alt="Upright Bookshelf"
              className="w-full h-auto object-contain max-h-[550px] block pointer-events-none"
            />
            <svg
              className="absolute inset-0 w-full h-full pointer-events-auto touch-none"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ touchAction: 'none' }}
            >
              {/* Dimmed Areas Outside Shelf Row */}
              <rect x="0" y="0" width="100" height={shelfRowCrop.y} fill="rgba(0,0,0,0.65)" />
              <rect
                x="0"
                y={shelfRowCrop.y + shelfRowCrop.height}
                width="100"
                height={100 - (shelfRowCrop.y + shelfRowCrop.height)}
                fill="rgba(0,0,0,0.65)"
              />

              {/* Active Row Selection Box */}
              <rect
                x={shelfRowCrop.x}
                y={shelfRowCrop.y}
                width={shelfRowCrop.width}
                height={shelfRowCrop.height}
                fill="rgba(245, 158, 11, 0.15)"
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeDasharray="2 1"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => handlePointerDownRowCrop('move', e)}
              />

              {/* Top Handle Line with 44px Touch Target */}
              <line
                x1="0"
                y1={shelfRowCrop.y}
                x2="100"
                y2={shelfRowCrop.y}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="cursor-ns-resize"
                onPointerDown={(e) => handlePointerDownRowCrop('top', e)}
              />

              {/* Bottom Handle Line with 44px Touch Target */}
              <line
                x1="0"
                y1={shelfRowCrop.y + shelfRowCrop.height}
                x2="100"
                y2={shelfRowCrop.y + shelfRowCrop.height}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="cursor-ns-resize"
                onPointerDown={(e) => handlePointerDownRowCrop('bottom', e)}
              />
            </svg>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2">
            <button
              onClick={handleStartNewSession}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
            >
              Retake Photo
            </button>

            <button
              onClick={handleConfirmShelfRowCrop}
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Bookshelf Row & Detect Spines</span>
            </button>
          </div>
        </div>
      ) : session.stage === 'adjusting_spines' && preparedImage ? (
        /* Stage 3: Mobile Touch Region Editor */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-400" />
                <span>Adjust Spine Regions ({adjustedBoxes.length})</span>
              </h2>
              <p className="text-xs text-slate-400">
                Tap or drag region boundaries to ensure each box covers exactly one upright book.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleUndoRegionEdit}
                disabled={boxHistory.length <= 1}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              {selectedBoxIndex !== null && (
                <>
                  <button
                    onClick={() => handleSplitBox(selectedBoxIndex)}
                    className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Split</span>
                  </button>
                  {selectedBoxIndex < adjustedBoxes.length - 1 && (
                    <button
                      onClick={() => handleMergeNextBox(selectedBoxIndex)}
                      className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1"
                    >
                      <span>Merge Next</span>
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

          {/* Interactive Touch Overlay & Region SVG */}
          <div className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 select-none touch-none" style={{ touchAction: 'none' }}>
            <img
              src={preparedImage.previewUrl}
              alt="Bookshelf photo"
              className="w-full h-auto object-contain max-h-[550px] block pointer-events-none"
            />
            <svg
              className="absolute inset-0 w-full h-full pointer-events-auto touch-none"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ touchAction: 'none' }}
            >
              {adjustedBoxes.map((box, idx) => {
                const isSelected = selectedBoxIndex === idx;
                return (
                  <g key={idx} onClick={() => setSelectedBoxIndex(idx)} className="cursor-pointer">
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.width}
                      height={box.height}
                      fill={isSelected ? 'rgba(245, 158, 11, 0.3)' : 'rgba(59, 130, 246, 0.18)'}
                      stroke={isSelected ? '#f59e0b' : '#3b82f6'}
                      strokeWidth={isSelected ? '1.5' : '0.9'}
                      rx="0.5"
                    />
                    <text
                      x={box.x + box.width / 2}
                      y={box.y + 6}
                      fill="#ffffff"
                      fontSize="3.8"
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

          {/* Selected Region Zoomed Crop Preview */}
          {selectedBoxIndex !== null && selectedCropPreviewUrl && (
            <div className="p-3 bg-slate-950/80 border border-amber-500/30 rounded-xl flex items-center gap-4">
              <div className="w-16 h-24 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden flex-shrink-0">
                <img src={selectedCropPreviewUrl} alt="Selected region crop" className="w-full h-full object-contain" />
              </div>
              <div className="text-xs space-y-1 text-slate-300">
                <div className="font-bold text-amber-400">Selected Region #{selectedBoxIndex + 1}</div>
                <div>Width: {adjustedBoxes[selectedBoxIndex].width.toFixed(1)}% | Height: {adjustedBoxes[selectedBoxIndex].height.toFixed(1)}%</div>
                <div className="text-[11px] text-slate-400">Canonical Source Box: {Math.round((adjustedBoxes[selectedBoxIndex].x / 100) * preparedImage.width)}px x {Math.round((adjustedBoxes[selectedBoxIndex].height / 100) * preparedImage.height)}px</div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <button
              onClick={() => {
                if (session) setSession({ ...session, stage: 'cropping_shelf' });
              }}
              className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
            >
              Back to Row Crop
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
      ) : isProcessing ? (
        /* Processing Progress View */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-12 text-center space-y-6 shadow-2xl">
          <Loader2 className="w-12 h-12 text-amber-500 animate-spin mx-auto" />
          <div className="space-y-2">
            <h3 className="text-base font-bold text-slate-100">{processingProgressText}</h3>
            <p className="text-xs text-slate-400">
              Running multi-orientation WebAssembly Tesseract OCR on high-resolution source crops...
            </p>
          </div>
        </div>
      ) : session && session.stage === 'ready_for_review' ? (
        /* Review & Confirmation View */
        <div className="space-y-6">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>Review Detected Books ({session.spines.length})</span>
              </h2>
              <p className="text-xs text-slate-400">
                Confirm candidate matches or edit title and author fields before adding to your library.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExecuteBatchAdd}
                disabled={isBatchAdding || session.spines.filter((s) => s.isSelectedForBatch).length === 0}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isBatchAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Add Selected Books ({session.spines.filter((s) => s.isSelectedForBatch).length})</span>
              </button>
            </div>
          </div>

          {batchNotice && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{batchNotice}</span>
            </div>
          )}

          {/* List of Detected Spine Cards */}
          <div className="space-y-4">
            {session.spines.map((spine, idx) => (
              <div key={spine.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {spine.croppedSpineDataUrl && (
                      <div className="w-12 h-20 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex-shrink-0">
                        <img src={spine.croppedSpineDataUrl} alt="Spine crop" className="w-full h-full object-contain" />
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-amber-400">Book #{idx + 1}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                          spine.ocrConfidence >= 75
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : spine.ocrConfidence >= 40
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                            : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}>
                          Confidence: {spine.ocrConfidence}%
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-100">{spine.detectedTitle || 'Unrecognized Spine'}</h3>
                      <p className="text-xs text-slate-400">{spine.detectedAuthor || 'Unknown Author'}</p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400 max-w-xs font-mono text-[10px] break-all">
                    {spine.provenance}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </AppPageContainer>
  );
}
