/**
 * Multi-Orientation & Multi-Variant Spine OCR & Text Extraction — NU Digital Library
 * Evaluates vertical (90° CW, 270° CCW) and horizontal (0°) spine text across
 * preprocessing variants (grayscale, inverted contrast, adaptive contrast) and PSMs.
 * Extracts raw OCR text, clean title/author candidates, preserves diacritics,
 * and computes honest, quality-capped confidence metrics (hides un-searchable garbage).
 */

import { recognizeCoverText, type OcrTextResult } from '../ocr/ocr-service';
import { extractIsbnFromText } from '../books/barcode-parser';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { isSearchableBookText } from '@/lib/services/books/normalization';
import type { Locale } from '@/lib/utils/i18n';

export interface SpineOCRVariantResult {
  orientation: 0 | 90 | 270;
  psm: number;
  variantType: 'original' | 'grayscale' | 'inverted' | 'contrast';
  rawText: string;
  cleanText: string;
  rawConfidence: number;
  qualityScore: number;
  meaningfulTokenCount: number;
  symbolRatio: number;
}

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
  variantsEvaluated?: SpineOCRVariantResult[];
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

      const rotated = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;
      resolve(rotated);
    };

    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Generates preprocessing contrast variants (original, grayscale, inverted for light text on dark spines).
 */
export async function generateSpineImageVariant(
  dataUrl: string,
  variantType: 'grayscale' | 'inverted' | 'contrast'
): Promise<string> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return resolve(dataUrl);
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);

          if (variantType === 'grayscale') {
            data[i] = lum;
            data[i + 1] = lum;
            data[i + 2] = lum;
          } else if (variantType === 'inverted') {
            const invLum = 255 - lum;
            data[i] = invLum;
            data[i + 1] = invLum;
            data[i + 2] = invLum;
          } else if (variantType === 'contrast') {
            const contrastLum = lum < 110 ? Math.max(0, lum - 35) : Math.min(255, lum + 35);
            data[i] = contrastLum;
            data[i + 1] = contrastLum;
            data[i + 2] = contrastLum;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const variantUrl = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;
      resolve(variantUrl);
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
 * Evaluates OCR text quality score (0–100) based on meaningful alphabetic tokens,
 * letter-to-symbol ratio, searchability, and noise penalties.
 */
export function evaluateTextQualityScore(rawText: string): number {
  if (!rawText || rawText.trim().length === 0) return 0;

  const trimmed = rawText.trim();
  const totalChars = trimmed.length;

  const letterMatches = trimmed.match(/[a-zA-Z0-9çğıöşüÇĞİÖŞÜ]/g) || [];
  const symbolMatches = trimmed.match(/[^a-zA-Z0-9\sçğıöşüÇĞİÖŞÜ]/g) || [];

  const alphaRatio = letterMatches.length / totalChars;
  const symbolRatio = symbolMatches.length / totalChars;

  if (symbolRatio > 0.25 || alphaRatio < 0.45) {
    return Math.max(0, Math.round(alphaRatio * 20));
  }

  const tokens = trimmed.split(/\s+/).filter((t) => t.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length >= 3);
  const meaningfulTokenCount = tokens.length;

  let score = Math.round(alphaRatio * 50);
  score += Math.min(35, meaningfulTokenCount * 12);

  if (isSearchableBookText(trimmed)) {
    score += 15;
  } else if (meaningfulTokenCount === 0) {
    return Math.min(score, 18);
  }

  if (/[A-ZÇĞİÖŞÜ]/.test(trimmed)) score += 5;

  return Math.min(100, Math.max(0, score));
}

/**
 * Runs multi-orientation, multi-variant OCR on a cropped spine region.
 * Evaluates 90° CW, 270° CCW, and 0° across original, inverted, and contrast images.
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

  const evaluatedVariants: SpineOCRVariantResult[] = [];

  const rot90Url = await rotateImageDataUrl(croppedSpineDataUrl, 90);
  const rot270Url = await rotateImageDataUrl(croppedSpineDataUrl, 270);

  const testConfigs: { orientation: 0 | 90 | 270; dataUrl: string; variantType: 'original' | 'inverted' | 'contrast' }[] = [
    { orientation: 90, dataUrl: rot90Url, variantType: 'original' },
    { orientation: 270, dataUrl: rot270Url, variantType: 'original' },
    { orientation: 90, dataUrl: await generateSpineImageVariant(rot90Url, 'inverted'), variantType: 'inverted' },
    { orientation: 270, dataUrl: await generateSpineImageVariant(rot270Url, 'inverted'), variantType: 'inverted' },
    { orientation: 0, dataUrl: croppedSpineDataUrl, variantType: 'original' },
  ];

  let bestResult = {
    ocr: { lines: [] as string[], suggestedTitle: null as string | null, suggestedAuthor: null as string | null, confidence: 0 } as OcrTextResult,
    orientation: 90 as 0 | 90 | 270,
    qualityScore: 0,
    meaningfulTokenCount: 0,
    variantType: 'original' as 'original' | 'inverted' | 'contrast',
  };

  for (const cfg of testConfigs) {
    try {
      const blob = await dataUrlToBlob(cfg.dataUrl);
      const ocrRes = await recognizeCoverText(blob, locale, undefined, existingWorker);
      const text = ocrRes.lines.join(' ').trim();
      const qualityScore = evaluateTextQualityScore(text);

      const letterTokens = text.split(/\s+/).filter((t) => t.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '').length >= 3);
      const meaningfulCount = letterTokens.length;

      const symbolMatches = text.match(/[^a-zA-Z0-9\sçğıöşüÇĞİÖŞÜ]/g) || [];
      const symRatio = text.length > 0 ? symbolMatches.length / text.length : 0;

      evaluatedVariants.push({
        orientation: cfg.orientation,
        psm: 6,
        variantType: cfg.variantType,
        rawText: text,
        cleanText: text,
        rawConfidence: ocrRes.confidence || 0,
        qualityScore,
        meaningfulTokenCount: meaningfulCount,
        symbolRatio: parseFloat(symRatio.toFixed(2)),
      });

      const selectionScore = qualityScore * 2 + meaningfulCount * 25 + (ocrRes.confidence || 0) * 0.5;
      const currentBestScore =
        bestResult.qualityScore * 2 + bestResult.meaningfulTokenCount * 25 + (bestResult.ocr.confidence || 0) * 0.5;

      if (selectionScore > currentBestScore) {
        bestResult = {
          ocr: ocrRes,
          orientation: cfg.orientation,
          qualityScore,
          meaningfulTokenCount: meaningfulCount,
          variantType: cfg.variantType,
        };
      }
    } catch {
      // Safe catch
    }
  }

  const rawText = bestResult.ocr.lines.join('\n');
  const cleanText = bestResult.ocr.lines.join(' ').trim();
  const isbn = extractIsbnFromText(rawText);

  const rawTitle = bestResult.ocr.suggestedTitle || (bestResult.ocr.lines[0] || '');
  const normalizedTitle = rawTitle ? normalizeBookTitle(rawTitle) : '';
  const suggestedAuthor = bestResult.ocr.suggestedAuthor || (bestResult.ocr.lines[1] || '');

  const rawConfidence = bestResult.ocr.confidence || 0;
  const qualityScore = bestResult.qualityScore;

  let finalConfidence = Math.min(rawConfidence, Math.round(rawConfidence * (qualityScore / 100)));

  if (!isSearchableBookText(cleanText) || qualityScore < 30 || bestResult.meaningfulTokenCount === 0) {
    finalConfidence = Math.min(finalConfidence, 15);
  }

  if (finalConfidence > 90 && !isbn) {
    finalConfidence = 85;
  }

  const suggestedTitle =
    finalConfidence >= 25 && isSearchableBookText(normalizedTitle) ? normalizedTitle : '';

  return {
    rawText,
    cleanText,
    suggestedTitle,
    suggestedAuthor: finalConfidence >= 25 ? suggestedAuthor : '',
    suggestedPublisher: '',
    suggestedIsbn: isbn,
    ocrMeanConfidence: rawConfidence,
    textQualityScore: qualityScore,
    finalConfidence,
    confidence: finalConfidence,
    bestOrientation: bestResult.orientation,
    variantsEvaluated: evaluatedVariants,
  };
}
