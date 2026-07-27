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
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { normalizeIsbn } from '@/lib/services/books/isbn';
import { lookupIsbnAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';

export default function BarcodeScanPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const [activeCandidate, setActiveCandidate] = useState<BookCandidate | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<{
    isOpen: boolean;
    title?: string;
    author?: string;
    coverUrl?: string | null;
    status?: string | null;
    entryId?: string | null;
  }>({ isOpen: false });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const isProcessingRef = useRef(false);

  const dict = getDictionary(locale);

  // Fetch profile locale
  useEffect(() => {
    async function loadLocale() {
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
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Safe catch
      }
      controlsRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsScanning(false);
  };

  // Initialize ZXing reader instance with EAN-13 hints only
  useEffect(() => {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
    readerRef.current = new BrowserMultiFormatReader(hints);

    return () => {
      stopCameraStream();
    };
  }, []);

  const handleDetectedIsbn = async (rawCode: string) => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    stopCameraStream();

    const norm = normalizeIsbn(rawCode);
    if (!norm.isValid || !norm.canonicalIsbn13) {
      setIsbnError(dict.barcodeScan.invalidIsbn);
      isProcessingRef.current = false;
      return;
    }

    setIsLookingUp(true);
    setIsbnError(null);

    try {
      const res = await lookupIsbnAction(norm.canonicalIsbn13);
      setIsLookingUp(false);

      if (!res.success || res.candidates.length === 0) {
        setIsbnError(res.error || dict.search.noResultsTitle);
        isProcessingRef.current = false;
        return;
      }

      const topCandidate = res.candidates[0];
      setActiveCandidate(topCandidate);
    } catch (err: unknown) {
      setIsLookingUp(false);
      const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
      setIsbnError(msg);
    } finally {
      isProcessingRef.current = false;
    }
  };

  const startCamera = async () => {
    stopCameraStream();
    setCameraError(null);
    setIsPermissionDenied(false);

    try {
      setIsCameraActive(true);
      setIsScanning(true);

      // Fast path: Check browser-native BarcodeDetector if available
      const nav = navigator as unknown as { mediaDevices?: MediaDevices };
      const win = window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> } & { getSupportedFormats: () => Promise<string[]> } };

      if (win.BarcodeDetector && nav.mediaDevices) {
        try {
          const formats = await (win.BarcodeDetector as unknown as { getSupportedFormats: () => Promise<string[]> }).getSupportedFormats();
          if (formats.includes('ean_13')) {
            const stream = await nav.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' } },
            });
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              await videoRef.current.play();

              const detector = new win.BarcodeDetector({ formats: ['ean_13'] });
              const detectLoop = async () => {
                if (!videoRef.current || !isScanning) return;
                try {
                  const barcodes = await detector.detect(videoRef.current);
                  if (barcodes.length > 0) {
                    handleDetectedIsbn(barcodes[0].rawValue);
                    return;
                  }
                } catch {
                  // Fallback to ZXing if native fails
                }
                if (videoRef.current) {
                  requestAnimationFrame(detectLoop);
                }
              };
              detectLoop();
              return;
            }
          }
        } catch {
          // Native detector fallback to ZXing
        }
      }

      // Primary ZXing Scanner fallback
      if (readerRef.current && videoRef.current) {
        const controls = await readerRef.current.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result) {
              handleDetectedIsbn(result.getText());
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

  const handleManualIsbnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualIsbn.trim()) return;
    handleDetectedIsbn(manualIsbn);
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
          handleDetectedIsbn(result.getText());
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

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6" data-testid="barcode-scan-page">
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
      ) : (
        <div className="space-y-6">
          {/* Camera Viewport Container */}
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/9] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
              playsInline
              muted
            />

            {/* Target Reticle Overlay */}
            {isCameraActive && (
              <div className="absolute inset-0 flex items-center justify-center p-8 pointer-events-none">
                <div className="w-64 h-36 border-2 border-amber-400 rounded-xl relative shadow-2xl animate-pulse">
                  <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-amber-400"></div>
                  <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-amber-400"></div>
                  <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-amber-400"></div>
                  <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-amber-400"></div>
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

            {/* Active Controls Bar */}
            {isCameraActive && (
              <div className="absolute bottom-4 left-0 right-0 flex items-center justify-center gap-3">
                <button
                  onClick={stopCameraStream}
                  className="px-4 py-2 bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl border border-slate-700/80 backdrop-blur-md transition-colors"
                >
                  {dict.barcodeScan.stopCamera}
                </button>
              </div>
            )}
          </div>

          {/* Status / Error Toast */}
          {isLookingUp && (
            <div className="flex items-center justify-center gap-2 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-medium text-amber-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{dict.barcodeScan.scanning}</span>
            </div>
          )}

          {isbnError && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{isbnError}</span>
            </div>
          )}

          {/* Fallback Section: Manual ISBN & Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800">
            {/* Manual ISBN Input */}
            <form onSubmit={handleManualIsbnSubmit} className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
              <label className="block text-xs font-bold text-slate-300">{dict.barcodeScan.manualIsbnInput}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualIsbn}
                  onChange={(e) => setManualIsbn(e.target.value)}
                  placeholder="e.g. 9780132350884"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={!manualIsbn.trim() || isLookingUp}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-lg border border-slate-700 transition-colors disabled:opacity-50"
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
                <span>Choose Barcode File</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
