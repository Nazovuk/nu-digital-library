/**
 * Multi-Orientation Spine OCR & Text Extraction — NU Digital Library
 * Reads vertical, horizontal, and rotated spine text (0°, 90° CW, 90° CCW).
 * Extracts raw OCR text, clean title/author candidates, preserves diacritics,
 * and computes honest, quality-capped confidence metrics (no false 100% garbage scores).
 */

import { recognizeCoverText } from '../ocr/ocr-service';
import { extractIsbnFromText } from '../books/barcode-parser';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { isSearchableBookText } from '@/lib/services/books/normalization';
import type { Locale } from '@/lib/utils/i18n';

export interface SpineOCRResult {
  rawText: string;
  cleanText: string;
  suggestedTitle: string;
  suggestedAuthor: string;
  suggestedPublisher: string;
  suggestedIsbn: string | null;
  ocrMeanConfidence: number; // Raw Tesseract mean confidence (0–100)
  textQualityScore: number;  // Text quality ratio (0–100)
  finalConfidence: number;   // Capped, honest display confidence (0–100)
  confidence: number;        // Alias for finalConfidence
  bestOrientation: 0 | 90 | 270;
}

/**
 * Rotates a Data URL image by 90° or 270° clockwise on a canvas and returns a new Data URL.
 */
export async function rotateImageDataUrl(dataUrl: string, degrees: 90 | 270): Promise<string> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return resolve(dataUrl);
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (degrees === 90 || degrees === 270) {
        canvas.width = img.height;
        canvas.height = img.width;
      } else {
        canvas.width = img.width;
        canvas.height = img.height;
      }

      if (ctx) {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((degrees * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
      }

      const rotated = canvas.toDataURL('image/jpeg', 0.85);
      canvas.width = 0;
      canvas.height = 0;
      resolve(rotated);
    };

    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Converts a Data URL to a Blob.
 */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}

/**
 * Evaluates OCR text quality score (0–100) based on alphanumeric character ratio,
 * dictionary word matches, and noise penalty.
 */
export function evaluateTextQualityScore(rawText: string): number {
  if (!rawText || rawText.trim().length === 0) return 0;

  const trimmed = rawText.trim();
  const totalChars = trimmed.length;

  // Count alphanumeric and diacritic letters
  const letterMatches = trimmed.match(/[a-zA-Z0-9çğıöşüÇĞİÖŞÜ]/g) || [];
  const symbolMatches = trimmed.match(/[^a-zA-Z0-9\sçğıöşüÇĞİÖŞÜ]/g) || [];

  // Check if text is searchable book text early
  if (!isSearchableBookText(trimmed)) {
    return 15;
  }

  const alphaRatio = letterMatches.length / totalChars;
  const symbolRatio = symbolMatches.length / totalChars;

  // Penalize symbol-heavy garbage noise (e.g. "~ | @ _ = \ ; : < >")
  if (symbolRatio > 0.3 || alphaRatio < 0.4) {
    return Math.max(0, Math.round(alphaRatio * 30));
  }

  let score = Math.round(alphaRatio * 80);
  if (totalChars >= 5 && totalChars <= 60) score += 15;
  if (/[A-ZÇĞİÖŞÜ]/.test(trimmed)) score += 5;

  return Math.min(100, Math.max(0, score));
}

/**
 * Runs OCR on a cropped spine region across multiple orientations (0°, 90° CW, 270° CW).
 * Reuses existingWorker across spine regions for maximum performance.
 */
export async function recognizeSpineText(
  croppedSpineDataUrl: string,
  locale: Locale = 'en',
  existingWorker?: unknown
): Promise<SpineOCRResult> {
  if (!croppedSpineDataUrl) {
    return {
      rawText: '',
      cleanText: '',
      suggestedTitle: '',
      suggestedAuthor: '',
      suggestedPublisher: '',
      suggestedIsbn: null,
      ocrMeanConfidence: 0,
      textQualityScore: 0,
      finalConfidence: 0,
      confidence: 0,
      bestOrientation: 0,
    };
  }

  const baseBlob = await dataUrlToBlob(croppedSpineDataUrl);
  const baseOcr = await recognizeCoverText(baseBlob, locale, undefined, existingWorker);
  const baseQuality = evaluateTextQualityScore(baseOcr.lines.join(' '));

  let bestResult = {
    ocr: baseOcr,
    orientation: 0 as 0 | 90 | 270,
    qualityScore: baseQuality,
  };

  // If 0° OCR text quality is low, attempt 90° rotation (for vertical book spines)
  if (bestResult.qualityScore < 50) {
    try {
      const rot90Url = await rotateImageDataUrl(croppedSpineDataUrl, 90);
      const rot90Blob = await dataUrlToBlob(rot90Url);
      const rot90Ocr = await recognizeCoverText(rot90Blob, locale, undefined, existingWorker);
      const rot90Quality = evaluateTextQualityScore(rot90Ocr.lines.join(' '));

      if (rot90Quality > bestResult.qualityScore) {
        bestResult = { ocr: rot90Ocr, orientation: 90, qualityScore: rot90Quality };
      }
    } catch {
      // Safe catch
    }
  }

  // If still low, attempt 270° rotation
  if (bestResult.qualityScore < 50) {
    try {
      const rot270Url = await rotateImageDataUrl(croppedSpineDataUrl, 270);
      const rot270Blob = await dataUrlToBlob(rot270Url);
      const rot270Ocr = await recognizeCoverText(rot270Blob, locale, undefined, existingWorker);
      const rot270Quality = evaluateTextQualityScore(rot270Ocr.lines.join(' '));

      if (rot270Quality > bestResult.qualityScore) {
        bestResult = { ocr: rot270Ocr, orientation: 270, qualityScore: rot270Quality };
      }
    } catch {
      // Safe catch
    }
  }

  const rawText = bestResult.ocr.lines.join('\n');
  const cleanText = bestResult.ocr.lines.join(' ').trim();
  const isbn = extractIsbnFromText(rawText);

  const rawTitle = bestResult.ocr.suggestedTitle || (bestResult.ocr.lines[0] || '');
  const suggestedTitle = rawTitle ? normalizeBookTitle(rawTitle) : '';
  const suggestedAuthor = bestResult.ocr.suggestedAuthor || (bestResult.ocr.lines[1] || '');

  // Extract raw Tesseract mean confidence
  const rawConfidence = bestResult.ocr.confidence || 0;
  const qualityScore = bestResult.qualityScore;

  // Honest confidence semantics: capped by text quality and searchability
  let finalConfidence = Math.min(rawConfidence, Math.round(rawConfidence * (qualityScore / 100)));

  if (!isSearchableBookText(cleanText) || qualityScore < 30) {
    finalConfidence = Math.min(finalConfidence, 20); // Cap un-searchable garbage noise at 20%
  }

  // 100% confidence is strictly capped unless corroborated by external metadata
  if (finalConfidence > 90 && !isbn) {
    finalConfidence = 85;
  }

  return {
    rawText,
    cleanText,
    suggestedTitle,
    suggestedAuthor,
    suggestedPublisher: '',
    suggestedIsbn: isbn,
    ocrMeanConfidence: rawConfidence,
    textQualityScore: qualityScore,
    finalConfidence,
    confidence: finalConfidence,
    bestOrientation: bestResult.orientation,
  };
}
