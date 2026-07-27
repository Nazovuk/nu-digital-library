/**
 * Browser-side Tesseract.js OCR Runner & Line Heuristics — NU Digital Library
 */

import { createWorker } from 'tesseract.js';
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

  // Filter out noise patterns
  const noiseRegex = /^(isbn|www\.|http|edition|published|printed|price|by\s*$|\$|\d{10,13})/i;
  const authorPrefixRegex = /^(by|yazan|yazar|author|edited by|translated by)[:\s]+/i;

  const cleanLines = lines
    .map((l) => l.trim())
    .filter((l) => l.length > 1 && !noiseRegex.test(l));

  if (cleanLines.length === 0) {
    return { suggestedTitle: null, suggestedAuthor: null };
  }

  let suggestedTitle: string | null = null;
  let suggestedAuthor: string | null = null;

  // 1. Look for explicit author line (e.g. "by John Doe" or "Yazan: Ahmet Yılmaz")
  const authorLineIdx = cleanLines.findIndex((l) => authorPrefixRegex.test(l));
  if (authorLineIdx !== -1) {
    suggestedAuthor = cleanLines[authorLineIdx].replace(authorPrefixRegex, '').trim();
    // Title is likely the line before or first clean line
    const titleCandidates = cleanLines.filter((_, idx) => idx !== authorLineIdx);
    if (titleCandidates.length > 0) {
      suggestedTitle = titleCandidates[0];
    }
  } else {
    // 2. Default heuristic: Longest line or top prominent line is title, short line is author
    // If first line is all uppercase or prominent, treat as title
    suggestedTitle = cleanLines[0];

    if (cleanLines.length > 1) {
      // Find line with 2-3 words (typical author name)
      const potentialAuthor = cleanLines.slice(1).find((l) => {
        const words = l.split(/\s+/);
        return words.length >= 2 && words.length <= 4 && !/\d/.test(l);
      });
      if (potentialAuthor) {
        suggestedAuthor = potentialAuthor;
      } else {
        suggestedAuthor = cleanLines[1];
      }
    }
  }

  return { suggestedTitle, suggestedAuthor };
}

/**
 * Runs Tesseract.js Web Worker on a preprocessed Blob or File.
 */
export async function recognizeCoverText(
  imageBlob: Blob,
  locale: Locale = 'en',
  onProgress?: (progress: number, status: string) => void
): Promise<OcrTextResult> {
  const lang = locale === 'tr' ? 'tur' : 'eng';

  const worker = await createWorker(lang);

  if (onProgress) {
    onProgress(0.2, 'Initializing OCR worker...');
  }

  try {
    const ret = await worker.recognize(imageBlob);
    await worker.terminate();

    const rawText = ret.data.text || '';
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const confidence = ret.data.confidence || 0;
    const { suggestedTitle, suggestedAuthor } = extractTitleAuthorHeuristics(lines);

    return {
      rawText,
      lines,
      suggestedTitle,
      suggestedAuthor,
      confidence,
    };
  } catch (error: unknown) {
    await worker.terminate();
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[OCR] Worker error:', msg);
    throw new Error('Failed to extract text from cover image');
  }
}
