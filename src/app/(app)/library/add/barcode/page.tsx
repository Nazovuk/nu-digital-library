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
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { getDictionary, type Locale } from '@/lib/utils/i18n';
import { createBrowserClient } from '@/lib/supabase/client';
import { parseDecodedBarcode, type DecodedBookCode } from '@/lib/services/books/barcode-parser';
import { lookupIsbnAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { AppPageContainer } from '@/components/layout/app-page-container';

export default function BarcodeScanPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState(false);
  const [manualIsbn, setManualIsbn] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [scanSeconds, setScanSeconds] = useState(0);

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
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const isProcessingRef = useRef(false);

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
    setScanSeconds(0);
  };

  useEffect(() => {
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13,
      BarcodeFormat.UPC_A,
      BarcodeFormat.EAN_8,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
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

  const handleDecodedText = async (rawCode: string, format = 'EAN_13') => {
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

    if (parsed.kind === 'isbn') {
      setIsLookingUp(true);
      try {
        const res = await lookupIsbnAction(parsed.isbn13);
        setIsLookingUp(false);

        if (!res.success || res.candidates.length === 0) {
          setStatusNotice(`Barcode read (${parsed.isbn13}), but no matching catalog record was found.`);
          setUnsupportedCode(parsed);
          isProcessingRef.current = false;
          return;
        }

        setActiveCandidate(res.candidates[0]);
      } catch (err: unknown) {
        setIsLookingUp(false);
        const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
        setIsbnError(msg);
      } finally {
        isProcessingRef.current = false;
      }
      return;
    }

    if ((parsed.kind === 'amazon_url' || parsed.kind === 'book_url') && parsed.isbn13) {
      setIsLookingUp(true);
      try {
        const res = await lookupIsbnAction(parsed.isbn13);
        setIsLookingUp(false);

        if (!res.success || res.candidates.length === 0) {
          setStatusNotice(`Book URL read, but no matching catalog record was found for ISBN ${parsed.isbn13}.`);
          setUnsupportedCode(parsed);
          isProcessingRef.current = false;
          return;
        }

        setActiveCandidate(res.candidates[0]);
      } catch (err: unknown) {
        setIsLookingUp(false);
        const msg = err instanceof Error ? err.message : dict.addBook.errorMessage;
        setIsbnError(msg);
      } finally {
        isProcessingRef.current = false;
      }
      return;
    }

    // Handle non-ISBN consumer GTIN or Amazon/QR code without ISBN
    setUnsupportedCode(parsed);
    isProcessingRef.current = false;
  };

  const startCamera = async () => {
    stopCameraStream();
    setCameraError(null);
    setIsPermissionDenied(false);
    setUnsupportedCode(null);

    try {
      setIsCameraActive(true);
      setIsScanning(true);

      if (readerRef.current && videoRef.current) {
        const controls = await readerRef.current.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result) {
              handleDecodedText(result.getText(), result.getBarcodeFormat().toString());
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
                <span>Scanned ISBN: {unsupportedCode.isbn13}</span>
              </div>
            )}

            <h3 className="text-base font-bold text-white">
              {unsupportedCode.kind === 'isbn'
                ? dict.barcodeScan.noResultTitle
                : unsupportedCode.kind === 'unsupported_gtin'
                ? 'Product Barcode Read'
                : 'Barcode Read Successfully'}
            </h3>

            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {unsupportedCode.kind === 'isbn'
                ? dict.barcodeScan.noResultInstruction
                : statusNotice || `Decoded value "${unsupportedCode.rawValue}" is not a recognized book ISBN.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {unsupportedCode.kind === 'isbn' ? (
              <>
                <Link
                  href={`/library/add/cover?isbn=${unsupportedCode.isbn13}`}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-md"
                >
                  {dict.barcodeScan.btnScanCover}
                </Link>
                <Link
                  href={`/library/add/manual?isbn=${unsupportedCode.isbn13}`}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition-colors"
                >
                  {dict.barcodeScan.btnAddWithIsbn}
                </Link>
                <Link
                  href={`/library/add/search?isbn=${unsupportedCode.isbn13}`}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-medium rounded-xl border border-slate-800 transition-colors"
                >
                  {dict.barcodeScan.btnSearchTitle}
                </Link>
                <button
                  onClick={startCamera}
                  className="px-4 py-2.5 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-medium rounded-xl border border-slate-800 transition-colors"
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
          {/* Redesigned Camera Viewport Container with Wide Frame (88–94% Viewport Width) */}
          <div className="relative w-full aspect-[16/9] sm:aspect-[2/1] bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex items-center justify-center">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
              playsInline
              muted
            />

            {/* Wide Target Reticle Overlay (88-94% width, landscape EAN ratio) */}
            {isCameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 pointer-events-none">
                <div className="w-[90%] h-[60%] sm:h-[70%] border-2 border-amber-400 rounded-2xl relative shadow-2xl animate-pulse">
                  <div className="absolute -top-1.5 -left-1.5 w-6 h-6 border-t-4 border-l-4 border-amber-400 rounded-tl-md"></div>
                  <div className="absolute -top-1.5 -right-1.5 w-6 h-6 border-t-4 border-r-4 border-amber-400 rounded-tr-md"></div>
                  <div className="absolute -bottom-1.5 -left-1.5 w-6 h-6 border-b-4 border-l-4 border-amber-400 rounded-bl-md"></div>
                  <div className="absolute -bottom-1.5 -right-1.5 w-6 h-6 border-b-4 border-r-4 border-amber-400 rounded-br-md"></div>
                  <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-amber-400/40"></div>
                </div>

                {/* Alignment Guidance Toast */}
                <div className="mt-3 px-3 py-1 bg-slate-950/80 backdrop-blur-md rounded-full border border-slate-800 text-[11px] font-medium text-amber-300">
                  {scanSeconds > 6
                    ? 'Tip: Move phone slightly farther away or adjust lighting'
                    : scanSeconds > 3
                    ? 'Keep full barcode and white margins inside the frame'
                    : 'Align barcode inside the wide frame'}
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
                  placeholder="e.g. 9798257358173"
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
    </AppPageContainer>
  );
}
