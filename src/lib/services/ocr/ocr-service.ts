/**
 * Browser-side Tesseract.js OCR Runner & Line Heuristics — NU Digital Library
 */

import type { Locale } from '@/lib/utils/i18n';

export interface OcrTextResult {
  rawText: string;
  lines: string[];
  suggestedTitle: string | null;
  suggestedAuthor: string | null;
  suggestedTranslator?: string | null;
  confidence: number;
}

/**
  * Edition, subtitle, and marketing phrases that must NEVER be classified as author.
  */
const EDITION_MARKETING_REGEX = /^(revised|expanded|edition|bestseller|number\s+one|volume|part|a\s+novel|special\s+edition|updated|in\s+a\s+single\s+volume|baskı|baski|cilt|yayınları|yayinevi)/i;
const TRANSLATOR_PREFIX_REGEX = /^(çeviren|çeviri|çev|translated by|translator|ed\.?|edited by)[:\s]+/i;
const NOISE_REGEX = /^(isbn|www\.|http|edition|published|printed|price|by\s*$|\$|\d{10,13}|yayinevi|yayinlari|baski)/i;
const EXPLICIT_AUTHOR_PREFIX_REGEX = /^(by|yazan|yazar|author)[:\s]+/i;

/**
 * Extracts title, author, and translator heuristics from raw OCR line array.
 * Filters out metadata noise (barcodes, prices, websites, publisher tags, edition statements).
 */
export function extractTitleAuthorHeuristics(lines: string[]): {
  suggestedTitle: string | null;
  suggestedAuthor: string | null;
  suggestedTranslator: string | null;
} {
  if (!lines || lines.length === 0) {
    return { suggestedTitle: null, suggestedAuthor: null, suggestedTranslator: null };
  }

  let suggestedTranslator: string | null = null;
  const filteredLines: string[] = [];

  for (const l of lines) {
    const trimmed = l.trim();
    if (trimmed.length < 2 || NOISE_REGEX.test(trimmed)) continue;

    if (TRANSLATOR_PREFIX_REGEX.test(trimmed) || /çeviren[:\s]/i.test(trimmed)) {
      const name = trimmed.replace(TRANSLATOR_PREFIX_REGEX, '').replace(/çeviren[:\s]*/i, '').trim();
      if (name && !suggestedTranslator) {
        suggestedTranslator = name;
      }
      continue;
    }

    filteredLines.push(trimmed);
  }

  if (filteredLines.length === 0) {
    return { suggestedTitle: null, suggestedAuthor: null, suggestedTranslator };
  }

  let suggestedTitle: string | null = null;
  let suggestedAuthor: string | null = null;

  // 1. Look for explicit author prefix (e.g. "By Josh Kaufman", "Yazan: George Orwell")
  const authorLineIdx = filteredLines.findIndex((l) => EXPLICIT_AUTHOR_PREFIX_REGEX.test(l));
  if (authorLineIdx !== -1) {
    suggestedAuthor = filteredLines[authorLineIdx].replace(EXPLICIT_AUTHOR_PREFIX_REGEX, '').trim();
    const titleLines = filteredLines.filter((_, idx) => idx !== authorLineIdx && !EDITION_MARKETING_REGEX.test(filteredLines[idx]));
    if (titleLines.length > 0) {
      suggestedTitle = titleLines[0];
    }
  } else if (filteredLines.length === 1) {
    if (!EDITION_MARKETING_REGEX.test(filteredLines[0])) {
      suggestedTitle = filteredLines[0];
      suggestedAuthor = filteredLines[0];
    }
  } else {
    // Multi-line layout:
    // Identify author line (1-4 words, no digits, NOT an edition/marketing phrase)
    // Search from bottom up because author names typically appear at the bottom or top of covers
    const candidatesForAuthor = filteredLines.map((l, idx) => {
      const words = l.split(/\s+/);
      const isAuthorLength = words.length >= 1 && words.length <= 4;
      const noDigits = !/\d/.test(l);
      const isMarketing = EDITION_MARKETING_REGEX.test(l);
      return { line: l, idx, isValid: isAuthorLength && noDigits && !isMarketing };
    });

    // Prefer last line (bottom of cover), then first line
    const bottomMatch = candidatesForAuthor.find((c) => c.isValid && c.idx === filteredLines.length - 1);
    const topMatch = candidatesForAuthor.find((c) => c.isValid && c.idx === 0);
    const authorMatch = bottomMatch || topMatch || candidatesForAuthor.find((c) => c.isValid);

    if (authorMatch && filteredLines.length > 1) {
      suggestedAuthor = authorMatch.line;
      const titleLines = filteredLines.filter((_, idx) => idx !== authorMatch.idx && !EDITION_MARKETING_REGEX.test(filteredLines[idx]));
      suggestedTitle = titleLines.length > 0 ? titleLines[0] : authorMatch.line;
    } else {
      const nonMarketingLines = filteredLines.filter((l) => !EDITION_MARKETING_REGEX.test(l));
      suggestedTitle = nonMarketingLines[0] || null;
      suggestedAuthor = nonMarketingLines[1] || nonMarketingLines[0] || null;
    }
  }

  return { suggestedTitle, suggestedAuthor, suggestedTranslator };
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
 * Preserves raw line breaks without concatenating all words into one line.
 */
export async function recognizeWithWorker(
  worker: unknown,
  imageBlob: Blob
): Promise<OcrTextResult> {
  try {
    const ret = await (worker as { recognize: (b: Blob) => Promise<{ data: unknown }> }).recognize(imageBlob);
    const rawData = ret.data as { text?: string; confidence?: number };
    const rawText = rawData.text || '';

    // Preserve actual line breaks from OCR engine
    const lines = rawText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter((l: string) => l.length >= 2);

    const confidence = rawData.confidence || 0;
    const { suggestedTitle, suggestedAuthor, suggestedTranslator } = extractTitleAuthorHeuristics(lines);

    return {
      rawText,
      lines,
      suggestedTitle,
      suggestedAuthor,
      suggestedTranslator,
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
      suggestedTranslator: null,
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
  // Locale is part of the public OCR contract; the bilingual worker currently uses both models.
  void _locale;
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
