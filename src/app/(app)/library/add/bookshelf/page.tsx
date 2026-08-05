'use client';

import React, { useState, useEffect, useRef, Component, type ErrorInfo, type ReactNode } from 'react';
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
  RotateCw,
  Maximize2,
  Bug,
  HelpCircle,
  X,
  Scissors,
  Layers,
  BookOpen,
  Barcode,
  SlidersHorizontal,
  Zap,
  ShieldCheck,
  Cpu,
  Eye,
  Search,
  Image as ImageIcon,
} from 'lucide-react';
import { CoverResolutionModal } from '@/components/library/cover-resolution-modal';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { normalizeImageExif, rotateCanonicalImage } from '@/lib/services/bookshelf/exif';
import {
  type NormalizedBox,
  type PixelBox,
  normalizedToSourceBox,
} from '@/lib/services/bookshelf/coordinates';
import { extractHighResCrop, optimizeImagePayloadForVision, type OptimizedVisionPayload } from '@/lib/services/bookshelf/image-pipeline';
import { validateCropInvariants } from '@/lib/services/bookshelf/crop-validator';
import {
  segmentSpinesFromPixels,
  splitSpineBox,
  mergeSpineBoxes,
} from '@/lib/services/bookshelf/spine-detection';
import { recognizeSpineText } from '@/lib/services/bookshelf/spine-ocr';
import { isSearchableBookText } from '@/lib/services/books/normalization';
import { createReusableOcrWorker, terminateReusableWorker } from '@/lib/services/ocr/ocr-service';
import { checkSpineDuplicates } from '@/lib/services/bookshelf/candidate-matching';
import { buildBatchPayloadAndSummary } from '@/lib/services/bookshelf/batch-payload';
import { isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';
import type { BatchAddResult } from '@/lib/actions/bookshelf';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';
import {
  saveBookshelfSession,
  clearBookshelfSession,
} from '@/lib/services/bookshelf/session-store';
import {
  batchAddBookshelfBooksAction,
  findSpineCandidatesAction,
  analyzeBookshelfVisionAction,
  type EnhanceSpinesResult,
} from '@/lib/actions/bookshelf';
import {
  getConnectedProvidersMetadataAction,
  type MaskedProviderMetadata,
} from '@/lib/actions/providers';
import type {
  BookshelfScanSession,
  DetectedSpine,
  BookshelfCandidate,
  SpineBoundingBox,
  SpineReviewStatus,
  BookStatus,
} from '@/lib/services/bookshelf/types';
import type { VisionDiagnostics } from '@/lib/providers/types';
import { AppPageContainer } from '@/components/layout/app-page-container';

// ============================================================
// 1. EXACT ERROR BOUNDARY COMPONENT
// ============================================================
interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class BookshelfScanErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[BookshelfScanErrorBoundary] Caught runtime exception:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <AppPageContainer>
          <div className="bg-slate-900/90 border border-rose-500/30 rounded-2xl p-8 max-w-lg mx-auto text-center space-y-6 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-slate-100">Scan Pipeline Diagnostics Recovery</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                An unexpected image processing error occurred ({this.state.error?.message || 'Index range boundary'}). You can safely restart the scan or use alternative tools.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all"
              >
                Restart Scan
              </button>
              <Link
                href="/library/add/manual"
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition-all flex items-center justify-center"
              >
                Add Book Manually
              </Link>
            </div>
          </div>
        </AppPageContainer>
      );
    }

    return this.props.children;
  }
}

export interface RegionValidationStatus {
  isValid: boolean;
  status: 'ready' | 'background' | 'overlapping' | 'outside_row';
  label: string;
  badgeClass: string;
}

export function validateRegionUX(
  box: SpineBoundingBox,
  allBoxes: SpineBoundingBox[],
  index: number,
  shelfRowCrop?: SpineBoundingBox | null
): RegionValidationStatus {
  if (box.height <= box.width * 1.1) {
    return {
      isValid: false,
      status: 'background',
      label: 'Sideways / Stacked',
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    };
  }

  if (shelfRowCrop) {
    if (box.y < shelfRowCrop.y - 4 || box.y + box.height > shelfRowCrop.y + shelfRowCrop.height + 4) {
      return {
        isValid: false,
        status: 'outside_row',
        label: 'Outside shelf row',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
      };
    }
  }

  if (box.x > 84 && box.width > 10) {
    return {
      isValid: false,
      status: 'background',
      label: 'Background Wall',
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    };
  }

  for (let i = 0; i < allBoxes.length; i++) {
    if (i === index) continue;
    const other = allBoxes[i];
    const overlapX = Math.max(0, Math.min(box.x + box.width, other.x + other.width) - Math.max(box.x, other.x));
    if (overlapX > Math.min(box.width, other.width) * 0.45) {
      return {
        isValid: false,
        status: 'overlapping',
        label: 'Overlapping',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
      };
    }
  }

  return {
    isValid: true,
    status: 'ready',
    label: 'Ready',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  };
}

export type RowCropTarget =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'move';

function BookshelfScanPageContent() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');

  const [session, setSession] = useState<BookshelfScanSession | null>(null);

  // Connected BYOP Vision Provider State
  const [activeVisionProvider, setActiveVisionProvider] = useState<MaskedProviderMetadata | null>(null);
  const [showPrivacyConsentModal, setShowPrivacyConsentModal] = useState(false);

  // Image Lifecycle State
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [exifOrientation, setExifOrientation] = useState<number>(1);
  const [rotationDegrees, setRotationDegrees] = useState<number>(0);
  const [preparedImage, setPreparedImage] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [initialCanonicalImage, setInitialCanonicalImage] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);

  // Shelf-Row Selection State (Crop to Bookshelf Row)
  const defaultRowCrop: SpineBoundingBox = { x: 0, y: 15, width: 100, height: 70 };
  const [shelfRowCrop, setShelfRowCrop] = useState<SpineBoundingBox>(defaultRowCrop);

  // Row Crop Modified Enablement State
  const isRowCropModified =
    Math.abs(shelfRowCrop.x - defaultRowCrop.x) > 0.5 ||
    Math.abs(shelfRowCrop.y - defaultRowCrop.y) > 0.5 ||
    Math.abs(shelfRowCrop.width - defaultRowCrop.width) > 0.5 ||
    Math.abs(shelfRowCrop.height - defaultRowCrop.height) > 0.5;

  // Touch Pointer Drag State
  const [activeDragTarget, setActiveDragTarget] = useState<string | null>(null);
  const [dragStartPoint, setDragStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [initialCropState, setInitialCropState] = useState<SpineBoundingBox | null>(null);

  // Mobile Touch Region Editor State (Optional Advanced Tool)
  const [adjustedBoxes, setAdjustedBoxes] = useState<SpineBoundingBox[]>([]);
  const [boxHistory, setBoxHistory] = useState<SpineBoundingBox[][]>([]);
  const [selectedBoxIndex, setSelectedBoxIndex] = useState<number | null>(0);
  const [selectedCropPreviewUrl, setSelectedCropPreviewUrl] = useState<string | null>(null);
  const [showOnboardingHelp, setShowOnboardingHelp] = useState(false);

  // Dev / Debug Mode State
  const [debugMode, setDebugMode] = useState(false);

  const [userLibraryEntries, setUserLibraryEntries] = useState<
    { id: string; title: string; authors: string[]; isbn: string | null }[]
  >([]);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgressText, setProcessingProgressText] = useState('');
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [showBatchConfirmModal, setShowBatchConfirmModal] = useState(false);
  const [batchOutcomeResult, setBatchOutcomeResult] = useState<BatchAddResult | null>(null);
  const [editingSpineId, setEditingSpineId] = useState<string | null>(null);
  const [aiDiagnosticSummary, setAiDiagnosticSummary] = useState<string | null>(null);
  const [visionDiagnostics, setVisionDiagnostics] = useState<VisionDiagnostics | null>(null);
  const [lastOptimizedPayload, setLastOptimizedPayload] = useState<OptimizedVisionPayload | null>(null);

  // Cover Modal & Custom Upload State
  const [coverModalSpineId, setCoverModalSpineId] = useState<string | null>(null);
  const [isCoverModalOpen, setIsCoverModalOpen] = useState(false);
  const [targetModalTitle, setTargetModalTitle] = useState('');
  const [targetModalAuthor, setTargetModalAuthor] = useState('');
  const [targetModalIsbn, setTargetModalIsbn] = useState<string | null>(null);

  const uploadCoverInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadCoverTargetSpineId, setUploadCoverTargetSpineId] = useState<string | null>(null);

  const handleOpenFindCoverModal = (spine: DetectedSpine) => {
    setCoverModalSpineId(spine.id);
    setTargetModalTitle(spine.userCorrections.title || spine.detectedTitle);
    setTargetModalAuthor(spine.userCorrections.author || spine.detectedAuthor);
    setTargetModalIsbn(spine.userCorrections.isbn || spine.detectedIsbn || null);
    setIsCoverModalOpen(true);
  };

  const handleSelectModalCover = (candidate: BookshelfCandidate) => {
    if (!coverModalSpineId || !session) return;
    setSession({
      ...session,
      spines: session.spines.map((sp) => {
        if (sp.id === coverModalSpineId) {
          return {
            ...sp,
            selectedCandidate: candidate as unknown as BookshelfCandidate,
            isSelectedForBatch: true,
          };
        }
        return sp;
      }),
    });
  };

  const handleTriggerUploadCover = (spineId: string) => {
    setUploadCoverTargetSpineId(spineId);
    uploadCoverInputRef.current?.click();
  };

  const handleUploadCoverFileSelected = async (file: File) => {
    if (!uploadCoverTargetSpineId || !session) return;
    try {
      const supabase = createBrowserClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('book-covers')
        .upload(path, file, { contentType: file.type, upsert: true });

      if (uploadErr) return;

      const { data: publicUrlData } = supabase.storage.from('book-covers').getPublicUrl(path);

      setSession({
        ...session,
        spines: session.spines.map((sp) => {
          if (sp.id === uploadCoverTargetSpineId) {
            return {
              ...sp,
              userCorrections: {
                ...sp.userCorrections,
                userCoverPath: publicUrlData.publicUrl,
              },
              isSelectedForBatch: true,
            };
          }
          return sp;
        }),
      });
    } catch (err: unknown) {
      console.error('Failed to upload custom cover:', err);
    }
  };

  const handleResolveNextIssue = () => {
    if (!session) return;
    const issueSpine = session.spines.find(
      (s) =>
        s.reviewStatus !== 'already_in_library' &&
        !isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) &&
        !isValidLibraryCoverUrl(s.userCorrections.userCoverPath)
    );
    if (issueSpine) {
      const el = document.getElementById(`spine-card-${issueSpine.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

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

      try {
        const providers = await getConnectedProvidersMetadataAction();
        const vision = providers.find(
          (p) => p.isActive && (p.providerId === 'openai' || p.providerId === 'gemini' || p.providerId === 'anthropic' || p.providerId === 'custom_openai')
        );
        if (vision) {
          setActiveVisionProvider(vision);
        }
      } catch {
        // Safe catch
      }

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
    }
    initPage();
  }, []);

  useEffect(() => {
    if (session) {
      saveBookshelfSession(session);
    }
  }, [session]);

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

  const handleStartNewSession = () => {
    clearBookshelfSession();
    setPreparedImage(null);
    setInitialCanonicalImage(null);
    setRotationDegrees(0);
    setAdjustedBoxes([]);
    setBoxHistory([]);
    setSelectedBoxIndex(0);
    setOriginalFile(null);
    setShelfRowCrop(defaultRowCrop);
    setBatchNotice(null);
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

  const handleImageFileSelected = async (file: File) => {
    if (!file) return;

    setOriginalFile(file);
    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stagePreparing);

    try {
      const normalized = await normalizeImageExif(file);
      setExifOrientation(normalized.exifOrientation);
      setRotationDegrees(0);

      const prepared = {
        blob: file,
        previewUrl: normalized.uprightDataUrl,
        width: normalized.uprightWidth,
        height: normalized.uprightHeight,
      };
      setPreparedImage(prepared);
      setInitialCanonicalImage(prepared);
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
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRotateImage = async (direction: 'cw' | 'ccw') => {
    if (!preparedImage) return;
    setIsProcessing(true);
    setProcessingProgressText(`Rotating image ${direction === 'cw' ? '90° Clockwise' : '90° Counter-Clockwise'}...`);
    try {
      const rotated = await rotateCanonicalImage(preparedImage.previewUrl, direction);
      const updated = {
        ...preparedImage,
        previewUrl: rotated.uprightDataUrl,
        width: rotated.width,
        height: rotated.height,
      };
      setPreparedImage(updated);
      setRotationDegrees((prev) => (direction === 'cw' ? (prev + 90) % 360 : (prev + 270) % 360));
      setShelfRowCrop(defaultRowCrop);

      if (session) {
        setSession({ ...session, originalImagePreviewUrl: rotated.uprightDataUrl });
      }
    } catch {
      // Safe catch
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetOrientation = () => {
    if (initialCanonicalImage) {
      setPreparedImage({ ...initialCanonicalImage });
      setRotationDegrees(0);
      setShelfRowCrop(defaultRowCrop);
      if (session) {
        setSession({ ...session, originalImagePreviewUrl: initialCanonicalImage.previewUrl });
      }
    }
  };

  const handleResetRowCrop = () => {
    setShelfRowCrop(defaultRowCrop);
  };

  // Pointer Event Handlers for Full Rectangular Row Crop Dragging
  const handlePointerDownRowCrop = (
    target: RowCropTarget,
    e: React.PointerEvent<SVGElement | HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragTarget(`row-${target}`);
    setDragStartPoint({ x: e.clientX, y: e.clientY });
    setInitialCropState({ ...shelfRowCrop });
  };

  const handlePointerMoveRowCrop = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (
      !activeDragTarget ||
      !activeDragTarget.startsWith('row-') ||
      !dragStartPoint ||
      !initialCropState ||
      !editorContainerRef.current
    )
      return;

    const rect = editorContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaXPercent = ((e.clientX - dragStartPoint.x) / rect.width) * 100;
    const deltaYPercent = ((e.clientY - dragStartPoint.y) / rect.height) * 100;

    const targetType = activeDragTarget.replace('row-', '') as RowCropTarget;

    let newX = initialCropState.x;
    let newY = initialCropState.y;
    let newW = initialCropState.width;
    let newH = initialCropState.height;

    if (targetType === 'top') {
      newY = Math.max(0, Math.min(initialCropState.y + initialCropState.height - 10, initialCropState.y + deltaYPercent));
      newH = initialCropState.height + (initialCropState.y - newY);
    } else if (targetType === 'bottom') {
      newH = Math.max(10, Math.min(100 - initialCropState.y, initialCropState.height + deltaYPercent));
    } else if (targetType === 'left') {
      newX = Math.max(0, Math.min(initialCropState.x + initialCropState.width - 10, initialCropState.x + deltaXPercent));
      newW = initialCropState.width + (initialCropState.x - newX);
    } else if (targetType === 'right') {
      newW = Math.max(10, Math.min(100 - initialCropState.x, initialCropState.width + deltaXPercent));
    } else if (targetType === 'top-left') {
      newY = Math.max(0, Math.min(initialCropState.y + initialCropState.height - 10, initialCropState.y + deltaYPercent));
      newH = initialCropState.height + (initialCropState.y - newY);
      newX = Math.max(0, Math.min(initialCropState.x + initialCropState.width - 10, initialCropState.x + deltaXPercent));
      newW = initialCropState.width + (initialCropState.x - newX);
    } else if (targetType === 'top-right') {
      newY = Math.max(0, Math.min(initialCropState.y + initialCropState.height - 10, initialCropState.y + deltaYPercent));
      newH = initialCropState.height + (initialCropState.y - newY);
      newW = Math.max(10, Math.min(100 - initialCropState.x, initialCropState.width + deltaXPercent));
    } else if (targetType === 'bottom-left') {
      newH = Math.max(10, Math.min(100 - initialCropState.y, initialCropState.height + deltaYPercent));
      newX = Math.max(0, Math.min(initialCropState.x + initialCropState.width - 10, initialCropState.x + deltaXPercent));
      newW = initialCropState.width + (initialCropState.x - newX);
    } else if (targetType === 'bottom-right') {
      newH = Math.max(10, Math.min(100 - initialCropState.y, initialCropState.height + deltaYPercent));
      newW = Math.max(10, Math.min(100 - initialCropState.x, initialCropState.width + deltaXPercent));
    } else if (targetType === 'move') {
      newX = Math.max(0, Math.min(100 - initialCropState.width, initialCropState.x + deltaXPercent));
      newY = Math.max(0, Math.min(100 - initialCropState.height, initialCropState.y + deltaYPercent));
    }

    setShelfRowCrop({
      x: parseFloat(newX.toFixed(2)),
      y: parseFloat(newY.toFixed(2)),
      width: parseFloat(newW.toFixed(2)),
      height: parseFloat(newH.toFixed(2)),
    });
  };

  const handlePointerUpRowCrop = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (activeDragTarget && activeDragTarget.startsWith('row-')) {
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

  // Pointer Event Handlers for Optional Region Editor
  const handlePointerDownRegionHandle = (
    target: 'region-left' | 'region-right' | 'region-top' | 'region-bottom' | 'region-move',
    index: number,
    e: React.PointerEvent<SVGElement | HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedBoxIndex(index);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setActiveDragTarget(target);
    setDragStartPoint({ x: e.clientX, y: e.clientY });
    setInitialCropState({ ...adjustedBoxes[index] });
  };

  const handlePointerMoveRegionHandle = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (
      !activeDragTarget ||
      !dragStartPoint ||
      !initialCropState ||
      selectedBoxIndex === null ||
      !editorContainerRef.current
    )
      return;

    const rect = editorContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const deltaXPercent = ((e.clientX - dragStartPoint.x) / rect.width) * 100;
    const deltaYPercent = ((e.clientY - dragStartPoint.y) / rect.height) * 100;

    const updated = [...adjustedBoxes];
    const current = { ...initialCropState };

    if (activeDragTarget === 'region-left') {
      const newX = Math.max(0, Math.min(current.x + current.width - 2, current.x + deltaXPercent));
      const newW = current.width + (current.x - newX);
      current.x = parseFloat(newX.toFixed(2));
      current.width = parseFloat(newW.toFixed(2));
    } else if (activeDragTarget === 'region-right') {
      const newW = Math.max(2, Math.min(100 - current.x, current.width + deltaXPercent));
      current.width = parseFloat(newW.toFixed(2));
    } else if (activeDragTarget === 'region-top') {
      const newY = Math.max(0, Math.min(current.y + current.height - 5, current.y + deltaYPercent));
      const newH = current.height + (current.y - newY);
      current.y = parseFloat(newY.toFixed(2));
      current.height = parseFloat(newH.toFixed(2));
    } else if (activeDragTarget === 'region-bottom') {
      const newH = Math.max(5, Math.min(100 - current.y, current.height + deltaYPercent));
      current.height = parseFloat(newH.toFixed(2));
    } else if (activeDragTarget === 'region-move') {
      const newX = Math.max(0, Math.min(100 - current.width, current.x + deltaXPercent));
      const newY = Math.max(0, Math.min(100 - current.height, current.y + deltaYPercent));
      current.x = parseFloat(newX.toFixed(2));
      current.y = parseFloat(newY.toFixed(2));
    }

    updated[selectedBoxIndex] = current;
    setAdjustedBoxes(updated);
  };

  const handlePointerUpRegionHandle = (e: React.PointerEvent<SVGElement | HTMLDivElement>) => {
    if (activeDragTarget && activeDragTarget.startsWith('region-')) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Safe catch
      }
      pushBoxHistory(adjustedBoxes);
      setActiveDragTarget(null);
      setDragStartPoint(null);
      setInitialCropState(null);
    }
  };

  // ------------------------------------------------------------
  // MODE 1: VISION AI SCAN (BYOP Provider)
  // ------------------------------------------------------------
  const handleInitiateVisionAIScan = () => {
    if (!activeVisionProvider) return;
    setShowPrivacyConsentModal(true);
  };

  const handleRunVisionAIScan = async () => {
    setShowPrivacyConsentModal(false);
    if (!session || !preparedImage || !activeVisionProvider) return;

    setIsProcessing(true);
    setProcessingProgressText(`Analyzing whole bookshelf image with ${activeVisionProvider.preferredModel || activeVisionProvider.providerId}...`);

    try {
      const normShelfCrop: NormalizedBox = {
        x: shelfRowCrop.x / 100,
        y: shelfRowCrop.y / 100,
        width: shelfRowCrop.width / 100,
        height: shelfRowCrop.height / 100,
      };

      const scanRequestId = crypto.randomUUID();
      const highResRowCrop = await extractHighResCrop(preparedImage.previewUrl, preparedImage, normShelfCrop);

      setProcessingProgressText('Optimizing image crop payload...');
      const optimizedPayload = await optimizeImagePayloadForVision(highResRowCrop.cropDataUrl, 1600, 700 * 1024);
      setLastOptimizedPayload(optimizedPayload);

      // REQUEST-SIZE GUARD: Prevent silent browser submissions of payloads > 900 KB
      if (optimizedPayload.optimizedBytes > 900 * 1024) {
        setBatchNotice(`Image payload size (${Math.round(optimizedPayload.optimizedBytes / 1024)} KB) exceeds the 900 KB transport safety limit. Please select a tighter shelf row crop.`);
        setIsProcessing(false);
        return;
      }

      setProcessingProgressText(`Analyzing bookshelf with ${activeVisionProvider.preferredModel || activeVisionProvider.providerId}...`);

      let aiResult: EnhanceSpinesResult;
      try {
        aiResult = await analyzeBookshelfVisionAction(optimizedPayload.optimizedDataUrl, scanRequestId);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        let userError = `Server transport error: ${msg}`;
        if (msg.includes('413') || msg.includes('body size limit') || msg.includes('Too Large')) {
          userError = `Payload Too Large (413). Image payload (${Math.round(optimizedPayload.optimizedBytes / 1024)} KB) exceeded server transport limits. Please select a tighter shelf crop.`;
        } else if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          userError = `Network connection failure. Please check your internet connection and try again.`;
        }
        setBatchNotice(userError);
        setIsProcessing(false);
        return;
      }

      if (aiResult.diagnostics) {
        setVisionDiagnostics(aiResult.diagnostics);
      }

      if (aiResult.modelUsed && activeVisionProvider && activeVisionProvider.preferredModel !== aiResult.modelUsed) {
        setActiveVisionProvider({
          ...activeVisionProvider,
          preferredModel: aiResult.modelUsed,
        });
      }

      if (!aiResult.success) {
        setBatchNotice(`Vision AI error (${aiResult.errorCategory || 'api_error'}): ${aiResult.error}`);
        setIsProcessing(false);
        return;
      }

      if (!aiResult.enhancedSpines || aiResult.enhancedSpines.length === 0) {
        setBatchNotice(aiResult.error || `Gemini completed the scan but did not return any usable books. (scanRequestId: ${scanRequestId})`);
        setIsProcessing(false);
        return;
      }

      const rawCount = aiResult.rawSpines?.length || aiResult.enhancedSpines.length;
      const parsedCount = aiResult.enhancedSpines.length;

      const detectedSpines: DetectedSpine[] = [];

      for (let i = 0; i < aiResult.enhancedSpines.length; i++) {
        const item = aiResult.enhancedSpines[i];
        const spineId = item.spineId || `spine-ai-${i + 1}`;
        const topCand = item.candidates?.[0] || null;

        let box: SpineBoundingBox;
        if (item.boundingBox) {
          box = {
            x: parseFloat((item.boundingBox.x * 100).toFixed(2)),
            y: parseFloat((item.boundingBox.y * 100).toFixed(2)),
            width: parseFloat((item.boundingBox.width * 100).toFixed(2)),
            height: parseFloat((item.boundingBox.height * 100).toFixed(2)),
          };
        } else {
          box = {
            x: parseFloat((shelfRowCrop.x + (i * (shelfRowCrop.width / aiResult.enhancedSpines.length))).toFixed(2)),
            y: shelfRowCrop.y,
            width: parseFloat((shelfRowCrop.width / aiResult.enhancedSpines.length).toFixed(2)),
            height: shelfRowCrop.height,
          };
        }

        const dupRes = checkSpineDuplicates(
          item.proposedTitle,
          item.proposedAuthor,
          topCand?.isbn13 || null,
          userLibraryEntries,
          detectedSpines.map((s) => ({
            id: s.id,
            title: s.detectedTitle,
            author: s.detectedAuthor,
            isbn: s.detectedIsbn,
          }))
        );

        const isAlreadyInLib = Boolean(dupRes.isDuplicate && dupRes.existingEntryId);
        const isAmbiguousDup = Boolean(dupRes.isDuplicate && !dupRes.existingEntryId);
        const evidenceResult = computeEvidenceScore(
          item.proposedTitle,
          item.proposedAuthor,
          topCand,
          item.confidence || 80,
          isAlreadyInLib,
          isAmbiguousDup
        );
        const evidence = evidenceResult.matchingEvidence;

        // Extract individual spine crop thumbnail for this specific bounding box
        const spineCrop = await extractHighResCrop(preparedImage.previewUrl, preparedImage, box);
        const spineThumbnailUrl = spineCrop?.cropDataUrl || highResRowCrop.cropDataUrl;

        // Prevent wrong cover substitution: keep actual spine crop thumbnail unless candidate is confident!
        const displayCoverUrl =
          evidence.corroborationCategory === 'confident' && topCand?.coverUrl
            ? topCand.coverUrl
            : spineThumbnailUrl;

        const provenanceLabel =
          evidence.corroborationCategory === 'confident' && topCand
            ? item.provenance
            : `AI suggestion — verify (${aiResult.modelUsed || 'gemini'})`;

        detectedSpines.push({
          id: spineId,
          visionDetection: evidenceResult.visionDetection,
          catalogueResolution: evidenceResult.catalogueResolution,
          libraryPreflight: evidenceResult.libraryPreflight,
          boundingBox: box,
          croppedSpineDataUrl: displayCoverUrl,
          ocrRawText: item.proposedTitle,
          ocrCleanText: `${item.proposedTitle} ${item.proposedAuthor}`,
          detectedTitle: item.proposedTitle,
          detectedAuthor: item.proposedAuthor,
          detectedPublisher: topCand?.publisher || '',
          detectedIsbn: topCand?.isbn13 || null,
          ocrConfidence: evidence.finalConfidence,
          candidates: item.candidates || [],
          selectedCandidate: evidence.corroborationCategory === 'confident' ? topCand : null,
          userCorrections: { status: session?.defaultStatus || 'want_to_read' },
          isSelectedForBatch: evidence.reviewStatus === 'ready_to_add',
          reviewStatus: evidence.reviewStatus,
          duplicateWarning: dupRes.warning,
          alreadyInLibraryEntryId: dupRes.existingEntryId,
          provenance: provenanceLabel,
        });
      }

      const diagSummary = `Gemini returned ${rawCount} → parsed ${parsedCount} → displayed ${detectedSpines.length}`;
      setAiDiagnosticSummary(diagSummary);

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
      const msg = err instanceof Error ? err.message : String(err);
      setBatchNotice(`Vision AI Scan Exception: ${msg}`);
    } finally {
      setIsProcessing(false);
    }
  };

  // ------------------------------------------------------------
  // MODE 2: QUICK SCAN (Free, Best-Effort Local OCR)
  // ------------------------------------------------------------
  const handleScanBooksFromShelfRowCrop = async () => {
    if (!session || !preparedImage) return;

    setIsProcessing(true);
    setProcessingProgressText(dict.bookshelfScan.stageDetecting || 'Analyzing whole bookshelf row...');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = preparedImage.width;
      canvas.height = preparedImage.height;
      const ctx = canvas.getContext('2d');

      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error('Failed to load canvas image'));
        img.src = preparedImage.previewUrl;
      });

      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const detectedBoxes = segmentSpinesFromPixels(imgData, shelfRowCrop);

        setAdjustedBoxes(detectedBoxes);
        setBoxHistory([detectedBoxes]);
        setSelectedBoxIndex(0);

        await runOcrOnSpines(detectedBoxes);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setBatchNotice(`Quick Scan error: ${msg}`);
      setIsProcessing(false);
    }
  };

  const handleOpenAdvancedRegionEditor = async () => {
    if (!session || !preparedImage) return;

    if (adjustedBoxes.length === 0) {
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
        const detectedBoxes = segmentSpinesFromPixels(imgData, shelfRowCrop);
        setAdjustedBoxes(detectedBoxes);
        setBoxHistory([detectedBoxes]);
        setSelectedBoxIndex(0);
      }
    }

    const updatedSession: BookshelfScanSession = {
      ...session,
      shelfRowCrop,
      stage: 'adjusting_spines',
    };
    setSession(updatedSession);
    saveBookshelfSession(updatedSession);
  };

  const runOcrOnSpines = async (boxes: SpineBoundingBox[]) => {
    if (!session || !preparedImage || boxes.length === 0) {
      setIsProcessing(false);
      return;
    }

    setProcessingProgressText(dict.bookshelfScan.stageReading || 'Running Tesseract OCR...');

    let ocrWorker: unknown = null;

    try {
      ocrWorker = await createReusableOcrWorker((_prog: number, status: string) => {
        setProcessingProgressText(status);
      });

      const detectedSpines: DetectedSpine[] = [];

      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        const spineId = `spine-${i + 1}`;

        setProcessingProgressText(`${dict.bookshelfScan.stageReading} (${i + 1}/${boxes.length})`);

        const norm: NormalizedBox = {
          x: box.x / 100,
          y: box.y / 100,
          width: box.width / 100,
          height: box.height / 100,
        };

        const sourcePixelBox: PixelBox = normalizedToSourceBox(norm, preparedImage);
        const highRes = await extractHighResCrop(preparedImage.previewUrl, preparedImage, norm);

        const validation = validateCropInvariants(
          norm,
          preparedImage,
          sourcePixelBox,
          highRes.cropHash,
          shelfRowCrop
        );

        if (!validation.isValid) {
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
            userCorrections: { status: session?.defaultStatus || 'want_to_read' },
            isSelectedForBatch: false,
            reviewStatus: 'unresolved',
            provenance: `Rejected Crop Validation: ${validation.error}`,
          });
          continue;
        }

        const ocrRes = await recognizeSpineText(highRes.cropDataUrl, locale, ocrWorker);

        setProcessingProgressText(`${dict.bookshelfScan.stageMatching} (${i + 1}/${boxes.length})`);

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

        const detTitle = ocrRes.suggestedTitle || (matchRes.selectedCandidate?.title || '');
        const detAuthor = ocrRes.suggestedAuthor || (matchRes.selectedCandidate?.authors[0] || '');
        const detIsbn = ocrRes.suggestedIsbn || (matchRes.selectedCandidate?.isbn13 || null);

        const dupRes = checkSpineDuplicates(
          detTitle,
          detAuthor,
          detIsbn,
          userLibraryEntries,
          detectedSpines.map((s) => ({
            id: s.id,
            title: s.detectedTitle,
            author: s.detectedAuthor,
            isbn: s.detectedIsbn,
          }))
        );

        const isAlreadyInLib = Boolean(dupRes.isDuplicate && dupRes.existingEntryId);
        const evidenceResult = computeEvidenceScore(
          detTitle,
          detAuthor,
          matchRes.selectedCandidate,
          ocrRes.finalConfidence,
          isAlreadyInLib
        );
        const evidence = evidenceResult.matchingEvidence;

        detectedSpines.push({
          id: spineId,
          visionDetection: evidenceResult.visionDetection,
          catalogueResolution: evidenceResult.catalogueResolution,
          libraryPreflight: evidenceResult.libraryPreflight,
          boundingBox: box,
          croppedSpineDataUrl: highRes.cropDataUrl,
          ocrRawText: ocrRes.rawText,
          ocrCleanText: ocrRes.cleanText,
          detectedTitle: detTitle,
          detectedAuthor: detAuthor,
          detectedPublisher: ocrRes.suggestedPublisher || '',
          detectedIsbn: detIsbn,
          ocrConfidence: evidence.finalConfidence,
          candidates: matchRes.candidates,
          selectedCandidate: evidence.corroborationCategory === 'confident' ? matchRes.selectedCandidate : null,
          userCorrections: { status: session?.defaultStatus || 'want_to_read' },
          isSelectedForBatch: evidence.reviewStatus === 'ready_to_add',
          reviewStatus: evidence.reviewStatus,
          duplicateWarning: dupRes.warning,
          alreadyInLibraryEntryId: dupRes.existingEntryId,
          provenance: `Quick Scan best-effort OCR | ${matchRes.provenance}`,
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

  const handleSplitSelectedBox = () => {
    if (selectedBoxIndex === null || selectedBoxIndex < 0 || selectedBoxIndex >= adjustedBoxes.length) return;
    const target = adjustedBoxes[selectedBoxIndex];
    const [b1, b2] = splitSpineBox(target);
    const updated = [...adjustedBoxes.slice(0, selectedBoxIndex), b1, b2, ...adjustedBoxes.slice(selectedBoxIndex + 1)];
    pushBoxHistory(updated);
    setSelectedBoxIndex(selectedBoxIndex);
  };

  const handleMergeWithNextBox = () => {
    if (selectedBoxIndex === null || selectedBoxIndex < 0 || selectedBoxIndex >= adjustedBoxes.length - 1) return;
    const merged = mergeSpineBoxes(adjustedBoxes[selectedBoxIndex], adjustedBoxes[selectedBoxIndex + 1]);
    const updated = [...adjustedBoxes.slice(0, selectedBoxIndex), merged, ...adjustedBoxes.slice(selectedBoxIndex + 2)];
    pushBoxHistory(updated);
    setSelectedBoxIndex(Math.min(selectedBoxIndex, updated.length - 1));
  };

  const handleDeleteSelectedBox = () => {
    if (selectedBoxIndex === null || selectedBoxIndex < 0 || selectedBoxIndex >= adjustedBoxes.length) return;
    const updated = adjustedBoxes.filter((_, i) => i !== selectedBoxIndex);
    pushBoxHistory(updated);
    setSelectedBoxIndex(updated.length > 0 ? Math.min(selectedBoxIndex, updated.length - 1) : null);
  };

  const handleAddMissingBook = () => {
    const yVal = shelfRowCrop ? shelfRowCrop.y : 15;
    const hVal = shelfRowCrop ? shelfRowCrop.height : 70;
    const newBox: SpineBoundingBox = { x: 40, y: yVal, width: 10, height: hVal };
    const updated = [...adjustedBoxes, newBox];
    pushBoxHistory(updated);
    setSelectedBoxIndex(updated.length - 1);
  };

  const handleResetDetectedRegions = () => {
    if (boxHistory.length > 0) {
      setAdjustedBoxes(boxHistory[0]);
      setSelectedBoxIndex(0);
    }
  };

  const regionValidations = adjustedBoxes.map((box, idx) =>
    validateRegionUX(box, adjustedBoxes, idx, shelfRowCrop)
  );
  const invalidRegionsExist = regionValidations.some((v) => !v.isValid);
  const readyRegionCount = regionValidations.filter((v) => v.isValid).length;

  const handleExecuteBatchAdd = async () => {
    if (!session) return;
    setIsBatchAdding(true);
    setBatchNotice(null);

    const summary = buildBatchPayloadAndSummary(session.spines, session.defaultStatus || 'want_to_read');

    if (!summary.isValidForSubmission) {
      setBatchNotice(summary.submissionError || 'Cannot submit batch');
      setIsBatchAdding(false);
      return;
    }

    try {
      const res = await batchAddBookshelfBooksAction(summary.confirmedBooks);
      setBatchOutcomeResult(res);
      clearBookshelfSession();
    } catch (err: unknown) {
      setBatchNotice(err instanceof Error ? err.message : 'Batch add failed');
    } finally {
      setIsBatchAdding(false);
    }
  };

  const handleToggleSpineSelection = (spineId: string) => {
    if (!session) return;
    const updated = session.spines.map((s) =>
      s.id === spineId ? { ...s, isSelectedForBatch: !s.isSelectedForBatch } : s
    );
    setSession({ ...session, spines: updated });
  };

  const handleUpdateSpineText = (spineId: string, title: string, author: string) => {
    if (!session) return;
    const updated = session.spines.map((s) =>
      s.id === spineId
        ? {
            ...s,
            userCorrections: { ...s.userCorrections, title, author },
            isSelectedForBatch: true,
          }
        : s
    );
    setSession({ ...session, spines: updated });
  };

  const handleUpdateSpineStatusOverride = (spineId: string, status: BookStatus) => {
    if (!session) return;
    const updated = session.spines.map((s) =>
      s.id === spineId
        ? {
            ...s,
            userCorrections: { ...s.userCorrections, status },
            isSelectedForBatch: true,
          }
        : s
    );
    setSession({ ...session, spines: updated });
  };

  const handleRemoveSpineCandidate = (spineId: string) => {
    if (!session) return;
    const updated = session.spines.filter((s) => s.id !== spineId);
    setSession({ ...session, spines: updated });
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

        <div className="flex items-center gap-2">
          {session?.stage === 'adjusting_spines' && (
            <button
              onClick={() => setShowOnboardingHelp(true)}
              className="px-3 py-1.5 rounded-xl border bg-slate-900 border-slate-800 text-slate-300 hover:text-amber-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-amber-400" />
              <span>How to Adjust</span>
            </button>
          )}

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
      </div>

      {/* Dev / Debug Panel View */}
      {debugMode && (
        <div className="mb-6 p-4 bg-slate-950/90 border border-amber-500/30 rounded-2xl text-xs font-mono text-slate-300 space-y-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="font-bold text-amber-400 flex items-center gap-1.5">
              <Bug className="w-4 h-4" /> Candidate-First Shelf Scan Forensic Audit
            </span>
            <span className="text-[10px] text-slate-500">EXIF Tag: {exifOrientation} | Rotation: {rotationDegrees}°</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div>
              <span className="text-slate-500">Active Provider:</span> {activeVisionProvider ? activeVisionProvider.providerId : 'None'}
            </div>
            <div>
              <span className="text-slate-500">Byte Size:</span>{' '}
              {originalFile ? `${Math.round(originalFile.size / 1024)} KB` : 'N/A'}
            </div>
            <div>
              <span className="text-slate-500">Upright WxH:</span>{' '}
              {preparedImage ? `${preparedImage.width}x${preparedImage.height}` : 'N/A'}
            </div>
            <div>
              <span className="text-slate-500">Stage:</span> {session?.stage || 'N/A'}
            </div>
            {lastOptimizedPayload && (
              <div className="col-span-2 text-amber-300">
                <span className="text-slate-500">Payload Size:</span> Original {Math.round(lastOptimizedPayload.originalBytes / 1024)} KB → Optimised {Math.round(lastOptimizedPayload.optimizedBytes / 1024)} KB ({lastOptimizedPayload.width}x{lastOptimizedPayload.height})
              </div>
            )}
            {aiDiagnosticSummary && (
              <div className="col-span-2 text-amber-300 font-bold">
                <span className="text-slate-500">Pipeline:</span> {aiDiagnosticSummary}
              </div>
            )}
          </div>

          {visionDiagnostics && (
            <div className="pt-2 border-t border-slate-800 space-y-2 text-[11px] text-amber-200">
              <div className="font-bold text-amber-400 flex items-center justify-between">
                <span>Production Vision AI Request Diagnostics:</span>
                <span className="text-slate-500 font-normal">Path: {visionDiagnostics.parserDiagnostics?.detectedArrayPath || 'none'}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><span className="text-slate-500">Request ID:</span> {visionDiagnostics.scanRequestId}</div>
                <div><span className="text-slate-500">Model:</span> {visionDiagnostics.resolvedModel}</div>
                <div><span className="text-slate-500">Image Bytes:</span> {visionDiagnostics.decodedByteSize} bytes</div>
                <div><span className="text-slate-500">Dimensions:</span> {preparedImage ? `${preparedImage.width}x${preparedImage.height}` : 'N/A'}</div>
                <div><span className="text-slate-500">HTTP Status:</span> {visionDiagnostics.httpStatus} ({visionDiagnostics.finishReason || 'OK'})</div>
                <div><span className="text-slate-500">Raw Chars:</span> {visionDiagnostics.rawResponseCharCount}</div>
                <div><span className="text-slate-500">Raw Items:</span> {visionDiagnostics.parserDiagnostics?.rawItemCount ?? visionDiagnostics.rawBooksCount}</div>
                <div><span className="text-slate-500">Accepted / Displayed:</span> {visionDiagnostics.parserDiagnostics?.acceptedItemCount ?? visionDiagnostics.schemaValidBooksCount} / {session?.spines?.length || 0}</div>
              </div>

              {visionDiagnostics.parserDiagnostics?.rejectedItems && visionDiagnostics.parserDiagnostics.rejectedItems.length > 0 && (
                <div className="pt-1.5 border-t border-slate-800/80 text-rose-300 space-y-1">
                  <div className="font-semibold text-rose-400">Rejected Items ({visionDiagnostics.parserDiagnostics.rejectedItems.length}):</div>
                  {visionDiagnostics.parserDiagnostics.rejectedItems.slice(0, 3).map((rj, idx) => (
                    <div key={idx} className="text-[10px] text-slate-400">
                      • Item #{rj.index + 1} (Keys: {rj.availableKeys.join(', ') || 'none'}): <span className="text-rose-300">{rj.rejectionReason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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
              Take or upload a clear photo of upright book spines. Supports Vision AI analysis with your connected provider key or free Quick Scan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-xs mx-auto">
            <button
              type="button"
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
        /* Stage 2: Shelf-Row Crop & Explicit Mode Selection Choice */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Maximize2 className="w-4 h-4 text-amber-400" />
                <span>Crop to Bookshelf Row</span>
              </h2>
              <p className="text-xs text-slate-400">
                Frame your row of upright books, then choose <span className="font-bold text-amber-400">Vision AI Scan</span> or <span className="font-bold text-slate-300">Quick Scan</span> below.
              </p>
            </div>

            {/* Rotation Controls Toolbar */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleRotateImage('ccw')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>Rotate Left</span>
              </button>
              <button
                type="button"
                onClick={() => handleRotateImage('cw')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1.5 transition-colors font-semibold"
              >
                <RotateCw className="w-3.5 h-3.5 text-amber-400" />
                <span>Rotate Right</span>
              </button>
              <button
                type="button"
                onClick={handleResetRowCrop}
                disabled={!isRowCropModified}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Row</span>
              </button>
              <button
                type="button"
                onClick={handleResetOrientation}
                disabled={rotationDegrees === 0}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-xs text-slate-400 hover:text-slate-200 rounded-xl border border-slate-700 flex items-center gap-1 transition-colors"
              >
                <span>Reset Orientation</span>
              </button>
            </div>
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
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0 && (preparedImage.width === 0 || preparedImage.height === 0)) {
                  setPreparedImage((prev) => (prev ? { ...prev, width: img.naturalWidth, height: img.naturalHeight } : null));
                }
              }}
              className="w-full h-auto object-contain max-h-[550px] block pointer-events-none"
            />
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none touch-none"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ touchAction: 'none' }}
            >
              <path
                d={`M 0,0 L 100,0 L 100,100 L 0,100 Z M ${shelfRowCrop.x},${shelfRowCrop.y} L ${shelfRowCrop.x},${shelfRowCrop.y + shelfRowCrop.height} L ${shelfRowCrop.x + shelfRowCrop.width},${shelfRowCrop.y + shelfRowCrop.height} L ${shelfRowCrop.x + shelfRowCrop.width},${shelfRowCrop.y} Z`}
                fill="rgba(0,0,0,0.65)"
                fillRule="evenodd"
              />

              <rect
                x={shelfRowCrop.x}
                y={shelfRowCrop.y}
                width={shelfRowCrop.width}
                height={shelfRowCrop.height}
                fill="rgba(245, 158, 11, 0.15)"
                stroke="#f59e0b"
                strokeWidth="1.5"
                strokeDasharray="2 1"
                className="pointer-events-auto cursor-grab active:cursor-grabbing touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handlePointerDownRowCrop('move', e)}
              />

              <line
                x1={shelfRowCrop.x}
                y1={shelfRowCrop.y}
                x2={shelfRowCrop.x + shelfRowCrop.width}
                y2={shelfRowCrop.y}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="pointer-events-auto cursor-ns-resize touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handlePointerDownRowCrop('top', e)}
              />

              <line
                x1={shelfRowCrop.x}
                y1={shelfRowCrop.y + shelfRowCrop.height}
                x2={shelfRowCrop.x + shelfRowCrop.width}
                y2={shelfRowCrop.y + shelfRowCrop.height}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="pointer-events-auto cursor-ns-resize touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handlePointerDownRowCrop('bottom', e)}
              />

              <line
                x1={shelfRowCrop.x}
                y1={shelfRowCrop.y}
                x2={shelfRowCrop.x}
                y2={shelfRowCrop.y + shelfRowCrop.height}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="pointer-events-auto cursor-ew-resize touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handlePointerDownRowCrop('left', e)}
              />

              <line
                x1={shelfRowCrop.x + shelfRowCrop.width}
                y1={shelfRowCrop.y}
                x2={shelfRowCrop.x + shelfRowCrop.width}
                y2={shelfRowCrop.y + shelfRowCrop.height}
                stroke="#f59e0b"
                strokeWidth="2.5"
                className="pointer-events-auto cursor-ew-resize touch-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => handlePointerDownRowCrop('right', e)}
              />
            </svg>
          </div>

          {batchNotice && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{batchNotice}</span>
            </div>
          )}

          {/* EXPLICIT MODE CHOICE SELECTION ACTIONS */}
          <div className="space-y-4 pt-2">
            <div className="text-xs font-bold text-slate-300 uppercase tracking-wider">Choose Scan Mode</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Mode 1: Vision AI Scan (Recommended) */}
              <div className="p-4 bg-slate-950/80 border border-amber-500/30 rounded-2xl space-y-3 shadow-lg flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Vision AI Scan</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30">
                      Recommended
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Analyses the entire bookshelf row in one multimodal request using your connected AI key ({activeVisionProvider ? activeVisionProvider.preferredModel || activeVisionProvider.providerId : 'None'}).
                  </p>
                </div>

                {activeVisionProvider ? (
                  <button
                    type="button"
                    onClick={handleInitiateVisionAIScan}
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Run Vision AI Scan</span>
                  </button>
                ) : (
                  <Link
                    href="/profile/providers"
                    className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Cpu className="w-3.5 h-3.5 text-amber-400" />
                    <span>Connect a Vision Provider</span>
                  </Link>
                )}
              </div>

              {/* Mode 2: Quick Scan (Free, Best Effort) */}
              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3 shadow-lg flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-100 flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-blue-400" />
                      <span>Quick Scan</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-semibold border border-slate-700">
                      Free · Best Effort
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Lightweight local on-device Tesseract OCR. Free baseline scanning with zero third-party API calls.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleScanBooksFromShelfRowCrop}
                  className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4 text-blue-400" />
                  <span>Run Quick Scan (Free)</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={handleStartNewSession}
                className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
              >
                Retake Photo
              </button>

              <button
                type="button"
                onClick={handleOpenAdvancedRegionEditor}
                className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center justify-center gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <span>Advanced: Adjust Regions Manually</span>
              </button>
            </div>
          </div>
        </div>
      ) : session.stage === 'adjusting_spines' && preparedImage ? (
        /* Optional Advanced Region Editor (Only opened when user explicitly taps Advanced) */
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  Advanced Tool
                </span>
                <h2 className="text-sm font-bold text-slate-100">
                  Selected book region {selectedBoxIndex !== null ? selectedBoxIndex + 1 : 0} of {adjustedBoxes.length}
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Drag edges to manually fine-tune book boxes if automatic detection missed or combined spines.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleUndoRegionEdit}
                disabled={boxHistory.length <= 1}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={handleResetDetectedRegions}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-xl border border-slate-700 flex items-center gap-1 transition-colors"
              >
                <span>Reset Regions</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={handleSplitSelectedBox}
              disabled={selectedBoxIndex === null}
              className="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-40 text-xs font-semibold text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1.5"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Split Selected</span>
            </button>
            <button
              type="button"
              onClick={handleMergeWithNextBox}
              disabled={selectedBoxIndex === null || selectedBoxIndex >= adjustedBoxes.length - 1}
              className="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-40 text-xs font-semibold text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Merge with Next</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteSelectedBox}
              disabled={selectedBoxIndex === null}
              className="px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-semibold text-rose-400 rounded-xl border border-rose-500/30 transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected</span>
            </button>
            <button
              type="button"
              onClick={handleAddMissingBook}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5 ml-auto"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>Add Missing Book</span>
            </button>
          </div>

          <div
            ref={editorContainerRef}
            className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 select-none touch-none"
            style={{ touchAction: 'none' }}
            onPointerMove={handlePointerMoveRegionHandle}
            onPointerUp={handlePointerUpRegionHandle}
            onPointerCancel={handlePointerUpRegionHandle}
          >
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
                const val = regionValidations[idx];

                return (
                  <g key={idx} onClick={() => setSelectedBoxIndex(idx)} className="cursor-pointer">
                    <rect
                      x={box.x}
                      y={box.y}
                      width={box.width}
                      height={box.height}
                      fill={isSelected ? 'rgba(245, 158, 11, 0.35)' : 'rgba(59, 130, 246, 0.15)'}
                      stroke={isSelected ? '#f59e0b' : val.isValid ? '#3b82f6' : '#f43f5e'}
                      strokeWidth={isSelected ? '2' : '1'}
                      rx="0.5"
                    />

                    <rect
                      x={box.x + 0.5}
                      y={box.y + 0.5}
                      width={Math.min(box.width - 1, 9)}
                      height="4.5"
                      fill={isSelected ? '#f59e0b' : '#1e293b'}
                      rx="0.5"
                    />
                    <text
                      x={box.x + Math.min(box.width - 1, 9) / 2 + 0.5}
                      y={box.y + 3.8}
                      fill={isSelected ? '#0f172a' : '#f8fafc'}
                      fontSize="3.2"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      #{idx + 1}
                    </text>

                    {isSelected && (
                      <g>
                        <rect
                          x={box.x + box.width / 2 - 3}
                          y={box.y + box.height / 2 - 3}
                          width="6"
                          height="6"
                          fill="#f59e0b"
                          rx="1"
                          className="cursor-grab active:cursor-grabbing"
                          onPointerDown={(e) => handlePointerDownRegionHandle('region-move', idx, e)}
                        />

                        <line
                          x1={box.x}
                          y1={box.y}
                          x2={box.x}
                          y2={box.y + box.height}
                          stroke="#f59e0b"
                          strokeWidth="2"
                          className="cursor-ew-resize"
                          onPointerDown={(e) => handlePointerDownRegionHandle('region-left', idx, e)}
                        />

                        <line
                          x1={box.x + box.width}
                          y1={box.y}
                          x2={box.x + box.width}
                          y2={box.y + box.height}
                          stroke="#f59e0b"
                          strokeWidth="2"
                          className="cursor-ew-resize"
                          onPointerDown={(e) => handlePointerDownRegionHandle('region-right', idx, e)}
                        />

                        <line
                          x1={box.x}
                          y1={box.y}
                          x2={box.x + box.width}
                          y2={box.y}
                          stroke="#f59e0b"
                          strokeWidth="2"
                          className="cursor-ns-resize"
                          onPointerDown={(e) => handlePointerDownRegionHandle('region-top', idx, e)}
                        />

                        <line
                          x1={box.x}
                          y1={box.y + box.height}
                          x2={box.x + box.width}
                          y2={box.y + box.height}
                          stroke="#f59e0b"
                          strokeWidth="2"
                          className="cursor-ns-resize"
                          onPointerDown={(e) => handlePointerDownRegionHandle('region-bottom', idx, e)}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedBoxIndex !== null && selectedCropPreviewUrl && adjustedBoxes[selectedBoxIndex] && (
            <div className="p-4 bg-slate-950/80 border border-amber-500/30 rounded-2xl flex flex-col sm:flex-row items-center gap-4 shadow-lg">
              <div className="w-20 h-28 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex-shrink-0 shadow-inner">
                <img src={selectedCropPreviewUrl} alt="Selected region crop" className="w-full h-full object-contain" />
              </div>

              <div className="space-y-1.5 text-xs text-slate-300 w-full">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-400 text-sm">Selected Region #{selectedBoxIndex + 1}</span>
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${regionValidations[selectedBoxIndex]?.badgeClass}`}>
                    {regionValidations[selectedBoxIndex]?.label}
                  </span>
                </div>
                <p className="text-slate-400 text-xs">
                  Exact Source Crop Size:{' '}
                  <span className="font-bold text-slate-100">
                    {Math.round((adjustedBoxes[selectedBoxIndex].width / 100) * preparedImage.width)}px wide ×{' '}
                    {Math.round((adjustedBoxes[selectedBoxIndex].height / 100) * preparedImage.height)}px tall
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={() => {
                if (session) setSession({ ...session, stage: 'cropping_shelf' });
              }}
              className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
            >
              Back to Row Crop
            </button>

            <button
              type="button"
              onClick={() => runOcrOnSpines(adjustedBoxes)}
              disabled={adjustedBoxes.length === 0 || invalidRegionsExist}
              className="w-full sm:w-auto px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Confirm Manual Regions & Run OCR ({readyRegionCount} ready)</span>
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
              Processing whole-image crop and evaluating book candidate matches...
            </p>
          </div>
        </div>
      ) : session && session.stage === 'ready_for_review' ? (
        /* Stage 7: Candidate-First Review UI */
        <div className="space-y-6">
          {/* Reading Status for New Works Control */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-xs font-bold text-slate-200 tracking-wide uppercase flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span>Reading Status for New Works</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Applied only when creating a new work. Existing library entries will preserve their status without modification.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
              {[
                { id: 'want_to_read', label: 'Want to Read' },
                { id: 'reading', label: 'Reading' },
                { id: 'read', label: 'Read' },
                { id: 'to_buy', label: 'To Buy' },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() =>
                    setSession((prev) => (prev ? { ...prev, defaultStatus: option.id as BookStatus } : null))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    (session.defaultStatus || 'want_to_read') === option.id
                      ? 'bg-amber-500 text-slate-950 font-bold shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* Review Header Toolbar & Status Summary */}
          {session && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-bold text-slate-200">Review Summary:</span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold">
                  Ready: {session.spines.filter((s) => (s.libraryPreflight?.classification === 'new_work' || (!s.alreadyInLibraryEntryId && s.reviewStatus !== 'already_in_library')) && (isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) || isValidLibraryCoverUrl(s.userCorrections.userCoverPath))).length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-400 font-semibold">
                  Already in library: {session.spines.filter((s) => s.alreadyInLibraryEntryId || s.reviewStatus === 'already_in_library' || s.libraryPreflight?.classification === 'already_in_library').length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 font-semibold">
                  Cover required: {session.spines.filter((s) => !s.alreadyInLibraryEntryId && s.reviewStatus !== 'already_in_library' && !isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) && !isValidLibraryCoverUrl(s.userCorrections.userCoverPath)).length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 font-semibold">
                  Needs review: {session.spines.filter((s) => s.libraryPreflight?.classification === 'invalid' || s.catalogueResolution?.resolutionStatus === 'unresolved').length}
                </span>
              </div>

              {session.spines.some((s) => !s.alreadyInLibraryEntryId && s.reviewStatus !== 'already_in_library' && !isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) && !isValidLibraryCoverUrl(s.userCorrections.userCoverPath)) && (
                <button
                  type="button"
                  onClick={handleResolveNextIssue}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 shadow"
                >
                  <AlertCircle className="w-4 h-4" />
                  <span>Resolve Issues</span>
                </button>
              )}
            </div>
          )}

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>Review Detected Books ({session.spines.length})</span>
              </h2>
              <p className="text-xs text-slate-400">
                Confirm matches, edit title or author fields, or remove unneeded candidates.
                {aiDiagnosticSummary && (
                  <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-slate-950 text-amber-300 font-mono border border-amber-500/30">
                    {aiDiagnosticSummary}
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBatchConfirmModal(true)}
                disabled={
                  isBatchAdding ||
                  session.spines.filter(
                    (s) =>
                      s.isSelectedForBatch &&
                      s.reviewStatus !== 'already_in_library' &&
                      (isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) || isValidLibraryCoverUrl(s.userCorrections.userCoverPath))
                  ).length === 0
                }
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isBatchAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>
                  Process Selected Books (
                  {
                    session.spines.filter(
                      (s) =>
                        s.isSelectedForBatch &&
                        s.reviewStatus !== 'already_in_library' &&
                        (isValidLibraryCoverUrl(s.selectedCandidate?.coverUrl) || isValidLibraryCoverUrl(s.userCorrections.userCoverPath))
                    ).length
                  }
                  )
                </span>
              </button>
            </div>
          </div>

          {batchNotice && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
              <span>{batchNotice}</span>
            </div>
          )}

          {/* Candidate Book Cards */}
          <div className="space-y-4">
            {session.spines.map((spine, idx) => {
              const isEditing = editingSpineId === spine.id;
              const hasValidTitle = Boolean(spine.detectedTitle && isSearchableBookText(spine.detectedTitle) && spine.ocrConfidence >= 25);

              const matchStatusLabel =
                spine.ocrConfidence >= 75
                  ? 'Confident match'
                  : spine.ocrConfidence >= 40
                  ? 'Possible match'
                  : 'Needs review';

              const matchStatusClass =
                spine.ocrConfidence >= 75
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : spine.ocrConfidence >= 40
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-slate-800 border-slate-700 text-slate-400';

              return (
                <div
                  key={spine.id}
                  className={`bg-slate-900/80 border rounded-2xl p-5 space-y-4 shadow-xl transition-all ${
                    spine.isSelectedForBatch
                      ? 'border-amber-500/50 ring-1 ring-amber-500/20'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5 w-full sm:w-auto">
                      {spine.croppedSpineDataUrl && (
                        <div className="w-12 h-20 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex-shrink-0 shadow-inner">
                          <img src={spine.croppedSpineDataUrl} alt="Spine crop" className="w-full h-full object-contain" />
                        </div>
                      )}
                      <div className="space-y-1 w-full">
                        {/* Badges: Match Quality + Preflight Classification + Cover Gate */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-amber-400">Book #{idx + 1}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${matchStatusClass}`}>
                            {matchStatusLabel} ({spine.ocrConfidence}%)
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
                              spine.reviewStatus === 'already_in_library'
                                ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                                : spine.duplicateWarning && !spine.alreadyInLibraryEntryId
                                ? 'bg-orange-500/10 border-orange-500/30 text-orange-400'
                                : spine.selectedCandidate?.provider === 'internal_catalog'
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            }`}
                          >
                            {spine.reviewStatus === 'already_in_library'
                              ? 'Already in library'
                              : spine.duplicateWarning && !spine.alreadyInLibraryEntryId
                              ? 'Needs same-work decision'
                              : spine.selectedCandidate?.provider === 'internal_catalog'
                              ? 'New edition of existing work'
                              : 'New work'}
                          </span>
                          {spine.reviewStatus !== 'already_in_library' &&
                            !isValidLibraryCoverUrl(spine.selectedCandidate?.coverUrl) &&
                            !isValidLibraryCoverUrl(spine.userCorrections.userCoverPath) && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full border font-bold bg-rose-500/10 border-rose-500/30 text-rose-400 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-rose-400" />
                                <span>Cover Required</span>
                              </span>
                            )}
                          <span className="text-[10px] text-slate-500 font-mono">{spine.provenance}</span>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2 pt-1 max-w-sm">
                            <input
                              type="text"
                              defaultValue={spine.userCorrections.title || spine.detectedTitle}
                              placeholder="Book Title"
                              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                              onBlur={(e) =>
                                handleUpdateSpineText(
                                  spine.id,
                                  e.target.value,
                                  spine.userCorrections.author || spine.detectedAuthor
                                )
                              }
                            />
                            <input
                              type="text"
                              defaultValue={spine.userCorrections.author || spine.detectedAuthor}
                              placeholder="Author Name"
                              className="w-full px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                              onBlur={(e) =>
                                handleUpdateSpineText(
                                  spine.id,
                                  spine.userCorrections.title || spine.detectedTitle,
                                  e.target.value
                                )
                              }
                            />
                            <button
                              type="button"
                              onClick={() => setEditingSpineId(null)}
                              className="px-2.5 py-1 bg-amber-500 text-slate-950 text-[11px] font-bold rounded-md"
                            >
                              Done Editing
                            </button>
                          </div>
                        ) : (
                          <div>
                            {hasValidTitle ? (
                              <h3 className="text-sm font-bold text-slate-100">
                                {spine.userCorrections.title || spine.detectedTitle}
                              </h3>
                            ) : (
                              <h3 className="text-sm font-semibold text-slate-400 italic">
                                No reliable text detected
                              </h3>
                            )}
                            <p className="text-xs text-slate-400">
                              {spine.userCorrections.author || spine.detectedAuthor || 'Unknown Author'}
                            </p>

                            {/* Direct Card-Level Reading Status Selector */}
                            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-800/80">
                              <label htmlFor={`card-status-select-${spine.id}`} className="text-xs font-semibold text-slate-300">
                                Add as:
                              </label>
                              {spine.reviewStatus === 'already_in_library' ? (
                                <span className="px-2.5 py-1 bg-slate-950 border border-slate-800 rounded-lg text-xs font-semibold text-sky-400 cursor-not-allowed">
                                  Preserved from library
                                </span>
                              ) : (
                                <select
                                  id={`card-status-select-${spine.id}`}
                                  value={spine.userCorrections.status || session.defaultStatus || 'want_to_read'}
                                  onChange={(e) =>
                                    handleUpdateSpineStatusOverride(spine.id, e.target.value as BookStatus)
                                  }
                                  className="px-2.5 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs font-semibold text-amber-400 focus:outline-none focus:border-amber-400 shadow-sm"
                                >
                                  <option value="want_to_read">Want to Read</option>
                                  <option value="reading">Reading</option>
                                  <option value="read">Read</option>
                                  <option value="to_buy">To Buy</option>
                                </select>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-0 border-slate-800" id={`spine-card-${spine.id}`}>
                      {spine.reviewStatus === 'already_in_library' ? (
                        <>
                          {spine.alreadyInLibraryEntryId && (
                            <Link
                              href={`/library/${spine.alreadyInLibraryEntryId}`}
                              className="px-3 py-1.5 bg-sky-500/10 hover:bg-sky-500/20 text-xs font-semibold text-sky-400 rounded-xl border border-sky-500/30 transition-colors flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Book</span>
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveSpineCandidate(spine.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-rose-400 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      ) : !isValidLibraryCoverUrl(spine.selectedCandidate?.coverUrl) && !isValidLibraryCoverUrl(spine.userCorrections.userCoverPath) ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenFindCoverModal(spine)}
                            className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-400 rounded-xl border border-amber-500/30 transition-colors flex items-center gap-1"
                          >
                            <Search className="w-3.5 h-3.5" />
                            <span>Find Cover</span>
                          </button>
                          <Link
                            href="/library/add/cover"
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Camera className="w-3.5 h-3.5 text-amber-400" />
                            <span>Scan Cover</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleTriggerUploadCover(spine.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Upload className="w-3.5 h-3.5 text-amber-400" />
                            <span>Upload Cover</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSpineCandidate(spine.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-rose-400 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingSpineId(isEditing ? null : spine.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSpineCandidate(spine.id)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-rose-400 rounded-xl border border-slate-700 transition-colors flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSpineSelection(spine.id)}
                            className={`px-4 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
                              spine.isSelectedForBatch
                                ? 'bg-amber-500 text-slate-950 shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{spine.isSelectedForBatch ? 'Confirmed' : 'Select'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Honest Free-Baseline Fallback Section for Unresolved Items */}
          <div className="p-5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Unresolved Books or Missing Spines?
              </h3>
              <span className="text-[11px] text-slate-400">Choose an alternative scanner or manual tool</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
              <Link
                href="/library/add/cover"
                className="p-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl text-left transition-all flex items-center gap-2.5 group"
              >
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 group-hover:border-amber-500/40">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">Scan Cover</div>
                  <div className="text-[10px] text-slate-400">Single book cover photo</div>
                </div>
              </Link>

              <Link
                href="/library/add/barcode"
                className="p-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl text-left transition-all flex items-center gap-2.5 group"
              >
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 group-hover:border-amber-500/40">
                  <Barcode className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">Scan Barcode</div>
                  <div className="text-[10px] text-slate-400">ISBN camera reader</div>
                </div>
              </Link>

              <Link
                href="/library/add/manual"
                className="p-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl text-left transition-all flex items-center gap-2.5 group"
              >
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 group-hover:border-amber-500/40">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">Add Manually</div>
                  <div className="text-[10px] text-slate-400">Type title & author</div>
                </div>
              </Link>

              <button
                type="button"
                onClick={handleOpenAdvancedRegionEditor}
                className="p-3 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl text-left transition-all flex items-center gap-2.5 group"
              >
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 group-hover:border-amber-500/40">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">Advanced Regions</div>
                  <div className="text-[10px] text-slate-400">Adjust crop boxes</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* PRIVACY CONSENT MODAL FOR VISION AI SCAN */}
      {showPrivacyConsentModal && activeVisionProvider && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <span>Vision AI Scan Consent</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPrivacyConsentModal(false)}
                className="p-1 text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                Your confirmed bookshelf row photograph will be transmitted to your connected provider:{' '}
                <span className="font-bold text-amber-400">{activeVisionProvider.preferredModel || activeVisionProvider.providerId}</span>.
              </p>
              <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-1 text-[11px] text-slate-400">
                <div className="font-semibold text-slate-200">Privacy & Credential Safeguards:</div>
                <ul className="list-disc list-inside space-y-0.5">
                  <li>API call uses your personal connected API key.</li>
                  <li>No raw image bytes or prompts are logged by NU Digital Library.</li>
                  <li>Only non-sensitive usage metrics (latency, token count) are recorded.</li>
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPrivacyConsentModal(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRunVisionAIScan}
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>Confirm & Scan with AI</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onboarding Help Overlay Modal */}
      {showOnboardingHelp && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>How to Adjust Regions</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowOnboardingHelp(false)}
                className="p-1 text-slate-400 hover:text-slate-200 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <p>Drag region box edges or handles to adjust individual book boundaries when needed.</p>
            </div>

            <button
              type="button"
              onClick={() => setShowOnboardingHelp(false)}
              className="w-full py-2.5 bg-amber-500 text-slate-950 font-bold text-xs rounded-xl"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Batch Ingestion Confirmation Modal */}
      {showBatchConfirmModal && session && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <span>Confirm Bookshelf Ingestion</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBatchConfirmModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {session && (() => {
              const summary = buildBatchPayloadAndSummary(session.spines, session.defaultStatus || 'want_to_read');
              return (
                <div className="space-y-4 text-xs text-slate-300">
                  <div className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
                    <p className="font-bold text-slate-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-amber-400" />
                      <span>Selected Candidates: {summary.totalSelected}</span>
                    </p>

                    {summary.newWorksCount > 0 && (
                      <div className="space-y-1 pt-1 border-t border-slate-800/80">
                        <p className="text-emerald-400 font-semibold">• {summary.newWorksCount} new work(s) will be created as:</p>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {Object.entries(summary.statusGroupedCounts).map(([st, count]) =>
                            count > 0 ? (
                              <span key={st} className="px-2 py-0.5 bg-slate-900 border border-slate-700 rounded text-[11px] font-bold text-amber-400">
                                {st.replace('_', ' ').toUpperCase()}: {count}
                              </span>
                            ) : null
                          )}
                        </div>
                      </div>
                    )}

                    {summary.existingWorksCount > 0 && (
                      <p className="text-sky-400 font-semibold pt-1 border-t border-slate-800/80">
                        • {summary.existingWorksCount} candidate(s) already in your library will preserve existing status.
                      </p>
                    )}

                    {summary.rejectedMissingCoverCount > 0 && (
                      <p className="text-rose-400 font-semibold pt-1 border-t border-slate-800/80">
                        • {summary.rejectedMissingCoverCount} new work(s) lack a validated cover and will be blocked.
                      </p>
                    )}
                  </div>

                  {!summary.isValidForSubmission && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 font-semibold text-[11px] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{summary.submissionError}</span>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400">
                    Clicking &quot;Confirm & Process&quot; will transactionally persist the selected candidates. No duplicate work entries will be created.
                  </p>
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowBatchConfirmModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBatchConfirmModal(false);
                  handleExecuteBatchAdd();
                }}
                disabled={isBatchAdding || (session ? !buildBatchPayloadAndSummary(session.spines, session.defaultStatus || 'want_to_read').isValidForSubmission : true)}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                {isBatchAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Confirm & Process ({session?.spines.filter((s) => s.isSelectedForBatch).length || 0})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Processing Results Modal */}
      {batchOutcomeResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">Batch Processing Results</h3>
                  <p className="text-[11px] text-slate-400">Evaluated {batchOutcomeResult.totalProcessed} candidate(s)</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                <div className="text-base font-black text-emerald-400">
                  {batchOutcomeResult.itemOutcomes.filter((i) => i.outcome === 'added_new_work').length}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Added New Works</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                <div className="text-base font-black text-sky-400">
                  {batchOutcomeResult.itemOutcomes.filter((i) => i.outcome === 'already_in_library' || i.outcome === 'linked_new_edition').length}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Existing / Linked</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                <div className="text-base font-black text-rose-400">
                  {batchOutcomeResult.itemOutcomes.filter((i) => i.outcome === 'rejected_missing_cover').length}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Cover Required</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-xl">
                <div className="text-base font-black text-amber-400">
                  {batchOutcomeResult.itemOutcomes.filter((i) => i.outcome === 'failed').length}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Failed</div>
              </div>
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              <h4 className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Outcome Breakdown</h4>
              {batchOutcomeResult.itemOutcomes.map((item, i) => (
                <div key={i} className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800/80 rounded-xl text-xs">
                  <span className="font-semibold text-slate-200 truncate max-w-[200px]">{item.title}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${
                    item.outcome === 'added_new_work'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : item.outcome === 'already_in_library' || item.outcome === 'linked_new_edition'
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                      : item.outcome === 'rejected_missing_cover'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  }`}>
                    {item.outcome === 'added_new_work'
                      ? 'Added New'
                      : item.outcome === 'already_in_library'
                      ? 'In Library'
                      : item.outcome === 'linked_new_edition'
                      ? 'Linked Edition'
                      : item.outcome === 'rejected_missing_cover'
                      ? 'Missing Cover'
                      : 'Failed'}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => router.push('/library')}
                className="w-full sm:w-auto px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all"
              >
                Go to My Library
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Hidden File Input for Custom Local Device Cover Upload */}
      <input
        ref={uploadCoverInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUploadCoverFileSelected(file);
        }}
      />

      {/* Actionable Cover Resolution Modal */}
      <CoverResolutionModal
        isOpen={isCoverModalOpen}
        onClose={() => setIsCoverModalOpen(false)}
        title={targetModalTitle}
        author={targetModalAuthor}
        isbn={targetModalIsbn}
        onSelectCover={handleSelectModalCover}
      />
    </AppPageContainer>
  );
}

export default function BookshelfScanPage() {
  return (
    <BookshelfScanErrorBoundary>
      <BookshelfScanPageContent />
    </BookshelfScanErrorBoundary>
  );
}
