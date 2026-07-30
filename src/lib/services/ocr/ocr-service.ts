/**
 * Browser-side Tesseract.js OCR Runner & Line Heuristics — NU Digital Library
 */

import type { Locale } from '@/lib/utils/i18n';

export interface OcrTextResult {
  rawText: string;
  lines: string[];
  suggestedTitle: string | null;
  suggestedAuthor: string | null;
  confidence: number;
}

/**
 * Extracts title and author heuristics from raw OCR line array.
 * Filters out metadata noise (barcodes, prices, websites, publisher tags).
 */
export function extractTitleAuthorHeuristics(lines: string[]): {
  suggestedTitle: string | null;
  suggestedAuthor: string | null;
} {
  if (!lines || lines.length === 0) {
    return { suggestedTitle: null, suggestedAuthor: null };
  }

  // Filter out metadata noise lines (barcodes, prices, websites, publisher tags)
  const noiseRegex = /^(isbn|www\.|http|edition|published|printed|price|by\s*$|\$|\d{10,13}|yayinevi|yayinlari|baski)/i;
  const authorPrefixRegex = /^(by|yazan|yazar|author|edited by|translated by)[:\s]+/i;

  const cleanLines = lines
    .map((l) => l.trim())
    .filter((l) => l.length >= 2 && !noiseRegex.test(l));

  if (cleanLines.length === 0) {
    return { suggestedTitle: null, suggestedAuthor: null };
  }

  let suggestedTitle: string | null = null;
  let suggestedAuthor: string | null = null;

  // 1. Look for explicit author prefix
  const authorLineIdx = cleanLines.findIndex((l) => authorPrefixRegex.test(l));
  if (authorLineIdx !== -1) {
    suggestedAuthor = cleanLines[authorLineIdx].replace(authorPrefixRegex, '').trim();
    const titleLines = cleanLines.filter((_, idx) => idx !== authorLineIdx);
    if (titleLines.length > 0) {
      suggestedTitle = titleLines.join(' ');
    }
  } else if (cleanLines.length === 1) {
    // Single line: might contain both title and author or title only
    suggestedTitle = cleanLines[0];
  } else {
    // Multi-line layout:
    // Identify author line (typically 2-3 words, proper case/all caps, often at bottom or top)
    const authorIndex = cleanLines.findIndex((l, idx) => {
      const words = l.split(/\s+/);
      const isAuthorLength = words.length >= 1 && words.length <= 4;
      const noDigits = !/\d/.test(l);
      // Give preference to line 1 or last line if it matches author name pattern
      return isAuthorLength && noDigits && (idx === 0 || idx === cleanLines.length - 1);
    });

    if (authorIndex !== -1 && cleanLines.length > 1) {
      suggestedAuthor = cleanLines[authorIndex];
      const titleLines = cleanLines.filter((_, idx) => idx !== authorIndex);
      suggestedTitle = titleLines.join(' ');
    } else {
      suggestedTitle = cleanLines[0];
      suggestedAuthor = cleanLines[1];
    }
  }

  return { suggestedTitle, suggestedAuthor };
}

/**
 * Creates and initializes a reusable Tesseract.js worker for Turkish & English languages.
 */
export async function createReusableOcrWorker(
  onProgress?: (progress: number, status: string) => void
): Promise<unknown> {
  if (onProgress) onProgress(0.1, 'Loading OCR engine...');
  const { createWorker } = await import('tesseract.js');

  if (onProgress) onProgress(0.3, 'Initializing Turkish & English OCR models...');
  try {
    const worker = await createWorker(['tur', 'eng']);
    return worker;
  } catch {
    const worker = await createWorker('eng');
    return worker;
  }
}

/**
 * Terminates an active reusable Tesseract.js worker.
 */
export async function terminateReusableWorker(worker: unknown): Promise<void> {
  if (worker && typeof (worker as { terminate?: () => Promise<void> }).terminate === 'function') {
    try {
      await (worker as { terminate: () => Promise<void> }).terminate();
    } catch {
      // Safe catch
    }
  }
}

/**
 * Runs OCR on an image Blob using an existing reusable Tesseract.js worker instance.
 */
export async function recognizeWithWorker(
  worker: unknown,
  imageBlob: Blob
): Promise<OcrTextResult> {
  try {
    const ret = await (worker as { recognize: (b: Blob) => Promise<{ data: unknown }> }).recognize(imageBlob);

    // Filter low confidence words (< 35) to eliminate OCR symbol noise
    const rawData = ret.data as unknown as { text?: string; confidence?: number; words?: Array<{ text: string; confidence: number }> };
    const validWords = (rawData.words || [])
      .filter((w: { confidence: number; text: string }) => w.confidence >= 35 && w.text.trim().length > 0)
      .map((w: { confidence: number; text: string }) => w.text.trim());

    const rawText = (ret.data as { text?: string }).text || '';

    // Reconstruct lines from high-confidence words if available, else raw lines
    let lines = rawText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean);

    if (validWords.length > 0) {
      const cleanLine = validWords.join(' ');
      if (cleanLine.length >= 3) {
        lines = [cleanLine, ...lines.filter((l: string) => l !== cleanLine)];
      }
    }

    const confidence = (ret.data as { confidence?: number }).confidence || 0;
    const { suggestedTitle, suggestedAuthor } = extractTitleAuthorHeuristics(lines);

    return {
      rawText,
      lines,
      suggestedTitle,
      suggestedAuthor,
      confidence,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('[OCR] Worker recognize warning:', msg);
    return {
      rawText: '',
      lines: [],
      suggestedTitle: null,
      suggestedAuthor: null,
      confidence: 0,
    };
  }
}

/**
 * Runs Tesseract.js Web Worker on a preprocessed Blob or File.
 * Uses dynamic import so initial app bundle size is not penalized.
 * Supports combined Turkish ('tur') and English ('eng') languages.
 */
export async function recognizeCoverText(
  imageBlob: Blob,
  _locale: Locale = 'en',
  onProgress?: (progress: number, status: string) => void,
  existingWorker?: unknown
): Promise<OcrTextResult> {
  if (existingWorker) {
    return recognizeWithWorker(existingWorker, imageBlob);
  }

  let worker: unknown = null;
  try {
    worker = await createReusableOcrWorker(onProgress);
    const result = await recognizeWithWorker(worker, imageBlob);
    await terminateReusableWorker(worker);
    return result;
  } catch (error: unknown) {
    await terminateReusableWorker(worker);
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('[OCR] One-shot worker warning:', msg);
    return {
      rawText: '',
      lines: [],
      suggestedTitle: null,
      suggestedAuthor: null,
      confidence: 0,
    };
  }
}
