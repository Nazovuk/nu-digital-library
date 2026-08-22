'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Barcode,
  Camera,
  CameraOff,
  Upload,
  Search,
  AlertCircle,
  Loader2,
  HelpCircle,
  Zap,
  ZapOff,
  ZoomIn,
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { parseDecodedBarcode, type DecodedBookCode } from '@/lib/services/books/barcode-parser';
import { lookupIsbnAction } from '@/lib/actions/library';
import { buildBarcodeContextUrl } from '@/lib/services/books/barcode-context';
import type { BookCandidate } from '@/lib/services/books/types';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { AppPageContainer } from '@/components/layout/app-page-container';

export interface DiagnosticTiming {
  cameraStartRequestedAt: number;
  permissionCompletedAt: number;
  videoMetadataReadyAt: number;
  firstDecodeAttemptAt: number;
  successfulDecodeAt: number;
}

export default function BarcodeScanPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [, setStatusNotice] = useState<string | null>(null);
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [scanSeconds, setScanSeconds] = useState(0);

  // Camera Hardware Capabilities
  const [hasTorch, setHasTorch] = useState(false);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [zoomCaps, setZoomCaps] = useState<{ min: number; max: number; step: number } | null>(null);
  const [currentZoom, setCurrentZoom] = useState(1);

  const [activeCandidate, setActiveCandidate] = useState<BookCandidate | null>(null);
  const [unsupportedCode, setUnsupportedCode] = useState<DecodedBookCode | null>(null);

  const [duplicateInfo, setDuplicateInfo] = useState<{
    isOpen: boolean;
    title?: string;
    author?: string;
    coverUrl?: string | null;
    status?: string | null;
    entryId?: string | null;
  }>({ isOpen: false });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const isProcessingRef = useRef(false);
  const nativeAnimFrameRef = useRef<number | null>(null);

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

  const stopCameraStream = () => {
    if (nativeAnimFrameRef.current !== null) {
      cancelAnimationFrame(nativeAnimFrameRef.current);
      nativeAnimFrameRef.current = null;
    }
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Safe catch
      }
      controlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsScanning(false);
    setIsTorchOn(false);
    setScanSeconds(0);
  };

  useEffect(() => {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.EAN_8,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.CODABAR,
      BarcodeFormat.PDF_417,
      BarcodeFormat.AZTEC,
    ]);
    readerRef.current = new BrowserMultiFormatReader(hints);

    return () => {
      stopCameraStream();
    };
  }, []);

  // Timer for alignment guidance hints
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isCameraActive) {
      interval = setInterval(() => {
        setScanSeconds((sec) => sec + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isCameraActive]);

  const handleDecodedText = async (
    rawCode: string,
    format = 'EAN_13',
    timing?: DiagnosticTiming
  ) => {
    if (isProcessingRef.current) return;

    const parsed = parseDecodedBarcode(rawCode, format);

    // Ignore standalone 5-digit EAN-5 price supplement barcodes (e.g. 90000) and continue scanning!
    if (parsed.kind === 'unknown' && /^\d{5}$/.test(rawCode.trim())) {
      console.log('[Scanner] Ignored 5-digit price supplement:', rawCode);
      return;
    }

    isProcessingRef.current = true;
    stopCameraStream();
    setIsbnError(null);
    setStatusNotice(null);

    if (timing) {
      const totalDuration = timing.successfulDecodeAt - timing.cameraStartRequestedAt;
      const decodeDuration = timing.successfulDecodeAt - timing.firstDecodeAttemptAt;
      console.log(
        `[ScannerDiagnostics] Total scan duration: ${totalDuration}ms (Camera start -> metadata: ${
          timing.videoMetadataReadyAt - timing.cameraStartRequestedAt
        }ms, Decode duration: ${decodeDuration}ms)`
      );
    }

    if (parsed.kind === 'isbn') {
      setIsLookingUp(true);
      try {
        const res = await lookupIsbnAction(parsed.isbn13);
        setIsLookingUp(false);

        if (!res.success || res.results.length === 0) {
          setStatusNotice(dict.barcodeScan.noResultInstruction);
          setUnsupportedCode(parsed);
          isProcessingRef.current = false;
          return;
        }

        setActiveCandidate(res.results[0].providerCandidate);
      } catch (err: unknown) {
        setIsLookingUp(false);
        const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
        setIsbnError(msg);
      } finally {
        isProcessingRef.current = false;
      }
      return;
    }

    if ((parsed.kind === 'url' || parsed.kind === 'text') && parsed.extractedIsbn) {
      setIsLookingUp(true);
      try {
        const res = await lookupIsbnAction(parsed.extractedIsbn);
        setIsLookingUp(false);

        if (!res.success || res.results.length === 0) {
          setStatusNotice(dict.barcodeScan.noResultInstruction);
          setUnsupportedCode(parsed);
          isProcessingRef.current = false;
          return;
        }

        setActiveCandidate(res.results[0].providerCandidate);
      } catch (err: unknown) {
        setIsLookingUp(false);
        const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
        setIsbnError(msg);
      } finally {
        isProcessingRef.current = false;
      }
      return;
    }

    // Handle non-book consumer product codes or non-ISBN text/QR codes
    setUnsupportedCode(parsed);
    isProcessingRef.current = false;
  };

  const startCamera = async () => {
    stopCameraStream();
    setCameraError(null);
    setIsPermissionDenied(false);
    setUnsupportedCode(null);
    setScanSeconds(0);
    isProcessingRef.current = false;

    const cameraStartRequestedAt = Date.now();

    try {
      setIsCameraActive(true);
      setIsScanning(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 30, max: 60 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const permissionCompletedAt = Date.now();

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const videoMetadataReadyAt = Date.now();

      // Inspect Track Capabilities for Torch and Zoom
      const track = stream.getVideoTracks()[0];
      if (track && 'getCapabilities' in track) {
        const caps = track.getCapabilities() as Record<string, unknown>;
        setHasTorch(Boolean(caps.torch));
        if (caps.zoom && typeof caps.zoom === 'object') {
          const z = caps.zoom as { min?: number; max?: number; step?: number };
          setZoomCaps({ min: z.min || 1, max: z.max || 5, step: z.step || 0.1 });
        }

        const advanced: Record<string, unknown>[] = [];
        if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
          advanced.push({ focusMode: 'continuous' });
        }
        if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
          advanced.push({ exposureMode: 'continuous' });
        }
        if (advanced.length > 0) {
          try {
            await track.applyConstraints({ advanced } as MediaTrackConstraints);
          } catch {
            // Safe catch
          }
        }
      }

      const firstDecodeAttemptAt = Date.now();

      // 1. Fast-Path Engine: Web Native BarcodeDetector API (if available)
      const isNativeSupported = typeof window !== 'undefined' && 'BarcodeDetector' in window;
      if (isNativeSupported && videoRef.current) {
        try {
          const NativeDetector = (window as unknown as { BarcodeDetector: new (opts: { formats: string[] }) => { detect: (target: HTMLVideoElement) => Promise<Array<{ rawValue: string; format: string }>> } }).BarcodeDetector;
          const nativeDetector = new NativeDetector({
            formats: ['ean_13', 'upc_a', 'ean_8', 'code_128', 'code_39', 'itf', 'qr_code'],
          });

          const scanNativeFrame = async () => {
            if (!isProcessingRef.current && videoRef.current && videoRef.current.readyState >= 2) {
              try {
                const barcodes = await nativeDetector.detect(videoRef.current);
                if (barcodes && barcodes.length > 0 && !isProcessingRef.current) {
                  const b = barcodes[0];
                  console.log(
                    `[ScannerTiming] Native BarcodeDetector success in ${Date.now() - cameraStartRequestedAt}ms (${b.format}: ${b.rawValue})`
                  );
                  handleDecodedText(b.rawValue, b.format, {
                    cameraStartRequestedAt,
                    permissionCompletedAt,
                    videoMetadataReadyAt,
                    firstDecodeAttemptAt,
                    successfulDecodeAt: Date.now(),
                  });
                  return;
                }
              } catch {
                // Ignore single-frame detection errors
              }
            }
            if (!isProcessingRef.current) {
              nativeAnimFrameRef.current = requestAnimationFrame(scanNativeFrame);
            }
          };
          nativeAnimFrameRef.current = requestAnimationFrame(scanNativeFrame);
        } catch (nativeErr) {
          console.warn('[Scanner] Native BarcodeDetector init failed, using ZXing fallback:', nativeErr);
        }
      }

      // 2. Reliable Fallback / Parallel Engine: ZXing MultiFormatReader
      if (readerRef.current && videoRef.current) {
        const controls = await readerRef.current.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result && !isProcessingRef.current) {
              console.log(
                `[ScannerTiming] ZXing reader success in ${Date.now() - cameraStartRequestedAt}ms (${result.getBarcodeFormat()}: ${result.getText()})`
              );
              handleDecodedText(result.getText(), result.getBarcodeFormat().toString(), {
                cameraStartRequestedAt,
                permissionCompletedAt,
                videoMetadataReadyAt,
                firstDecodeAttemptAt,
                successfulDecodeAt: Date.now(),
              });
            }
          }
        );
        controlsRef.current = controls;
      }
    } catch (err: unknown) {
      stopCameraStream();
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setIsPermissionDenied(true);
      } else {
        setCameraError(dict.barcodeScan.cameraUnavailable);
      }
    }
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      const nextState = !isTorchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: nextState }] } as unknown as MediaTrackConstraints);
        setIsTorchOn(nextState);
      } catch {
        // Torch toggle failed
      }
    }
  };

  const handleZoomChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentZoom(val);
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track && 'applyConstraints' in track) {
      try {
        await track.applyConstraints({ advanced: [{ zoom: val }] } as unknown as MediaTrackConstraints);
      } catch {
        // Zoom change failed
      }
    }
  };

  const handleManualIsbnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualIsbn.trim()) return;
    handleDecodedText(manualIsbn, 'MANUAL');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLookingUp(true);
      const imageUrl = URL.createObjectURL(file);
      if (readerRef.current) {
        const result = await readerRef.current.decodeFromImageUrl(imageUrl);
        URL.revokeObjectURL(imageUrl);
        setIsLookingUp(false);
        if (result) {
          handleDecodedText(result.getText(), result.getBarcodeFormat().toString());
        } else {
          setIsbnError(dict.barcodeScan.invalidIsbn);
        }
      }
    } catch {
      setIsLookingUp(false);
      setIsbnError(dict.barcodeScan.invalidIsbn);
    }
  };

  const handleConfirmationSuccess = (res: { entryId: string; alreadyInLibrary: boolean }) => {
    if (res.alreadyInLibrary && activeCandidate) {
      setDuplicateInfo({
        isOpen: true,
        title: activeCandidate.title,
        author: activeCandidate.authors[0],
        coverUrl: activeCandidate.coverUrl,
        entryId: res.entryId,
      });
    } else {
      router.push('/library');
    }
  };

  const guidanceMessage =
    scanSeconds > 6
      ? dict.barcodeScan.guidanceLighting
      : scanSeconds > 4
      ? dict.barcodeScan.guidanceDistance
      : scanSeconds > 2
      ? dict.barcodeScan.guidanceHold
      : dict.barcodeScan.guidanceAlign;

  return (
    <AppPageContainer testId="barcode-scan-page">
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

      {/* Page Header */}
      <div className="space-y-1 border-b border-slate-800/80 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <Barcode className="w-6 h-6 text-amber-500" />
          <span>{dict.barcodeScan.title}</span>
        </h1>
        <p className="text-xs text-slate-400">{dict.barcodeScan.instruction}</p>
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
      {activeCandidate ? (
        <BookCandidateConfirmation
          candidate={activeCandidate}
          dict={dict}
          onSuccess={handleConfirmationSuccess}
          onCancel={() => {
            setActiveCandidate(null);
            setIsbnError(null);
          }}
        />
      ) : unsupportedCode ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl text-center" data-testid="no-result-panel">
          <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 flex items-center justify-center mx-auto">
            <HelpCircle className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            {unsupportedCode.kind === 'isbn' && (
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/10 border border-amber-500/30 rounded-full text-xs font-bold text-amber-300">
                <Barcode className="w-4 h-4 text-amber-400" />
                <span className="break-all">{dict.barcodeScan.scannedIsbn}: {unsupportedCode.isbn13}</span>
              </div>
            )}

            <h3 className="text-base font-bold text-white">
              {unsupportedCode.kind === 'isbn'
                ? dict.barcodeScan.noResultTitle
                : dict.barcodeScan.unrecognizedTitle}
            </h3>

            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {unsupportedCode.kind === 'isbn'
                ? dict.barcodeScan.noResultInstruction
                : dict.barcodeScan.unrecognizedInstruction}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center">
            {unsupportedCode.kind === 'isbn' ? (
              <>
                <Link
                  href={buildBarcodeContextUrl('/library/add/cover', { scannedIsbn13: unsupportedCode.isbn13 })}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
                >
                  {dict.barcodeScan.btnScanCover}
                </Link>
                <Link
                  href={buildBarcodeContextUrl('/library/add/manual', { scannedIsbn13: unsupportedCode.isbn13 })}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  {dict.barcodeScan.btnAddWithIsbn}
                </Link>
                <Link
                  href={buildBarcodeContextUrl('/library/add/search', { scannedIsbn13: unsupportedCode.isbn13 })}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  {dict.barcodeScan.btnSearchTitle}
                </Link>
                <button
                  onClick={startCamera}
                  className="min-h-11 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  {dict.barcodeScan.btnTryAnother}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={startCamera}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md"
                >
                  {dict.barcodeScan.btnTryAnother}
                </button>
                <Link
                  href="/library/add/search"
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
                >
                  {dict.barcodeScan.btnSearchTitle}
                </Link>
                <Link
                  href="/library/add/manual"
                  className="px-4 py-2.5 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-medium rounded-xl border border-slate-800 transition-colors"
                >
                  {dict.addHub.manualTitle}
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Camera Viewport Container with Wide Reticle Frame (90% Viewport Width) */}
          <div className="relative w-full aspect-[16/9] sm:aspect-[2/1] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
              playsInline
              muted
            />

            {/* Wide Target Reticle Overlay (90% width, landscape EAN ratio) */}
            {isCameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 pointer-events-none">
                <div className="w-[90%] h-[60%] sm:h-[70%] border-2 border-amber-400 rounded-2xl relative shadow-2xl animate-pulse">
                  <div className="absolute -top-1.5 -left-1.5 w-6 h-6 border-t-4 border-l-4 border-amber-400 rounded-tl-md"></div>
                  <div className="absolute -top-1.5 -right-1.5 w-6 h-6 border-t-4 border-r-4 border-amber-400 rounded-tr-md"></div>
                  <div className="absolute -bottom-1.5 -left-1.5 w-6 h-6 border-b-4 border-l-4 border-amber-400 rounded-bl-md"></div>
                  <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 border-b-4 border-r-4 border-amber-400 rounded-br-md"></div>
                  <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-amber-400/40"></div>
                </div>

                {/* Adaptive Alignment Guidance Toast */}
                <div className="mt-3 px-3 py-1 bg-slate-950/85 backdrop-blur-md rounded-full border border-slate-800 text-[11px] font-medium text-amber-300 transition-all">
                  {guidanceMessage}
                </div>
              </div>
            )}

            {/* Inactive or Error States */}
            {!isCameraActive && (
              <div className="flex flex-col items-center justify-center p-6 text-center space-y-4">
                {isPermissionDenied ? (
                  <div className="space-y-2 max-w-sm">
                    <CameraOff className="w-12 h-12 text-red-400 mx-auto" />
                    <h3 className="text-base font-bold text-white">{dict.barcodeScan.permissionDenied}</h3>
                    <p className="text-xs text-slate-400">{dict.barcodeScan.permissionInstruction}</p>
                  </div>
                ) : cameraError ? (
                  <div className="space-y-2">
                    <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
                    <p className="text-xs text-slate-300">{cameraError}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Camera className="w-12 h-12 text-slate-600 mx-auto" />
                    <p className="text-xs text-slate-400 max-w-xs">{dict.barcodeScan.instruction}</p>
                    <button
                      onClick={startCamera}
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition-all"
                    >
                      {dict.barcodeScan.startCamera}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Active Controls Overlay Bar (Torch & Zoom) */}
            {isCameraActive && (
              <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-3 px-4 pointer-events-auto">
                {hasTorch && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    className={`min-h-11 px-3 py-2 rounded-xl border text-xs font-semibold backdrop-blur-md transition-all flex items-center gap-1.5 ${
                      isTorchOn
                        ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-lg'
                        : 'bg-slate-900/90 text-white border-slate-700/80 hover:bg-slate-800'
                    }`}
                  >
                    {isTorchOn ? <Zap className="w-4 h-4 text-slate-950 fill-current" /> : <ZapOff className="w-4 h-4 text-slate-400" />}
                    <span>{dict.barcodeScan.torch}</span>
                  </button>
                )}

                {zoomCaps && (
                  <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-1.5 backdrop-blur-md">
                    <ZoomIn className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="range"
                      min={zoomCaps.min}
                      max={zoomCaps.max}
                      step={zoomCaps.step}
                      value={currentZoom}
                      onChange={handleZoomChange}
                      className="w-20 accent-amber-500 h-1 bg-slate-700 rounded-lg cursor-pointer"
                      aria-label={dict.barcodeScan.zoomLabel}
                    />
                    <span className="text-[10px] font-mono text-slate-300">{currentZoom.toFixed(1)}x</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="min-h-11 px-4 py-2 bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl border border-slate-700/80 backdrop-blur-md transition-colors"
                >
                  {dict.barcodeScan.stopCamera}
                </button>
              </div>
            )}
          </div>

          {/* Status / Error Toast */}
          {isLookingUp && (
            <div role="status" aria-live="polite" className="flex items-center justify-center gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-sm font-medium text-amber-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{dict.barcodeScan.scanning}</span>
            </div>
          )}

          {isbnError && (
            <div role="alert" className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{isbnError}</span>
            </div>
          )}

          {/* Fallback Section: Manual ISBN & Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
            {/* Manual ISBN Input */}
            <form onSubmit={handleManualIsbnSubmit} className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
              <label htmlFor="manual-isbn-lookup" className="block text-xs font-bold text-slate-300">{dict.barcodeScan.manualIsbnInput}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  id="manual-isbn-lookup"
                  value={manualIsbn}
                  onChange={(e) => setManualIsbn(e.target.value)}
                  placeholder="e.g. 9798257358173"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={!manualIsbn.trim() || isLookingUp}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
                  aria-label={dict.barcodeScan.searchButtonLabel}
                >
                  <Search className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Upload Barcode Image */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3 flex flex-col justify-between">
              <label className="block text-xs font-bold text-slate-300">{dict.barcodeScan.uploadImage}</label>
              <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 rounded-lg transition-colors">
                <Upload className="w-4 h-4 text-slate-400" />
                <span>{dict.barcodeScan.chooseFile}</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}
    </AppPageContainer>
  );
}
