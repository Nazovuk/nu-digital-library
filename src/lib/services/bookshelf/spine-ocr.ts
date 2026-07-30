/**
 * Multi-Orientation Spine OCR & Text Extraction — NU Digital Library
 * Reads vertical, horizontal, and rotated spine text (0°, 90° CW, 90° CCW).
 * Extracts raw OCR text, clean title/author candidates, and preserves Turkish/English diacritics.
 */

import { recognizeCoverText } from '../ocr/ocr-service';
import { extractIsbnFromText } from '../books/barcode-parser';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import type { Locale } from '@/lib/utils/i18n';

export interface SpineOCRResult {
  rawText: string;
  cleanText: string;
  suggestedTitle: string;
  suggestedAuthor: string;
  suggestedPublisher: string;
  suggestedIsbn: string | null;
  confidence: number; // 0–100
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
 * Runs OCR on a cropped spine region across multiple orientations (0°, 90° CW, 270° CW).
 * Selects the orientation producing the highest OCR text quality and structured title/author lines.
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
      confidence: 0,
      bestOrientation: 0,
    };
  }

  const baseBlob = await dataUrlToBlob(croppedSpineDataUrl);
  const baseOcr = await recognizeCoverText(baseBlob, locale, undefined, existingWorker);

  let bestResult = {
    ocr: baseOcr,
    orientation: 0 as 0 | 90 | 270,
    score: evaluateOcrQuality(baseOcr.lines),
  };

  // If 0° OCR confidence is low, attempt 90° rotation (for vertical book spines)
  if (bestResult.score < 40) {
    try {
      const rot90Url = await rotateImageDataUrl(croppedSpineDataUrl, 90);
      const rot90Blob = await dataUrlToBlob(rot90Url);
      const rot90Ocr = await recognizeCoverText(rot90Blob, locale, undefined, existingWorker);
      const score90 = evaluateOcrQuality(rot90Ocr.lines);

      if (score90 > bestResult.score) {
        bestResult = { ocr: rot90Ocr, orientation: 90, score: score90 };
      }
    } catch {
      // Safe catch
    }
  }

  // If still low, attempt 270° rotation
  if (bestResult.score < 40) {
    try {
      const rot270Url = await rotateImageDataUrl(croppedSpineDataUrl, 270);
      const rot270Blob = await dataUrlToBlob(rot270Url);
      const rot270Ocr = await recognizeCoverText(rot270Blob, locale, undefined, existingWorker);
      const score270 = evaluateOcrQuality(rot270Ocr.lines);

      if (score270 > bestResult.score) {
        bestResult = { ocr: rot270Ocr, orientation: 270, score: score270 };
      }
    } catch {
      // Safe catch
    }
  }

  const rawText = bestResult.ocr.lines.join('\n');
  const cleanText = bestResult.ocr.lines.join(' ').trim();
  const isbn = extractIsbnFromText(rawText);

  // Preserve diacritics while formatting title
  const rawTitle = bestResult.ocr.suggestedTitle || (bestResult.ocr.lines[0] || '');
  const suggestedTitle = rawTitle ? normalizeBookTitle(rawTitle) : '';
  const suggestedAuthor = bestResult.ocr.suggestedAuthor || (bestResult.ocr.lines[1] || '');

  return {
    rawText,
    cleanText,
    suggestedTitle,
    suggestedAuthor,
    suggestedPublisher: '',
    suggestedIsbn: isbn,
    confidence: Math.min(100, Math.max(10, Math.round(bestResult.score))),
    bestOrientation: bestResult.orientation,
  };
}

function evaluateOcrQuality(lines: string[]): number {
  if (!lines || lines.length === 0) return 0;
  let score = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length >= 3) score += 15;
    if (/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(trimmed)) score += 10;
    if (trimmed.length > 30) score -= 5;
  }
  return Math.min(100, score);
}
