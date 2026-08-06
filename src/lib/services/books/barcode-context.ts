/**
 * BarcodeResolutionContext Transport & Storage Utility — NU Digital Library
 * URL parameters = Authoritative primary source of truth
 * sessionStorage = Secondary fallback cache
 */

import { normalizeIsbn } from './isbn';
import type { BarcodeResolutionContext } from './types';

const SESSION_STORAGE_KEY = 'nu_barcode_context';

/**
 * Builds a URL string carrying full BarcodeResolutionContext query parameters.
 */
export function buildBarcodeContextUrl(
  basePath: string,
  context: Partial<BarcodeResolutionContext> & { scannedIsbn13: string }
): string {
  const norm = normalizeIsbn(context.scannedIsbn13);
  const isbn13 = norm.canonicalIsbn13 || context.scannedIsbn13;
  const isbn10 = norm.isbn10 || context.scannedIsbn10 || '';

  const params = new URLSearchParams();
  params.set('source', 'barcode');
  params.set('isbn13', isbn13);
  if (isbn10) params.set('isbn10', isbn10);
  params.set('locked', '1');
  if (context.resolvedTitle) params.set('title', context.resolvedTitle);
  if (context.resolvedAuthor) params.set('author', context.resolvedAuthor);
  if (context.resolvedWorkId) params.set('workId', context.resolvedWorkId);

  return `${basePath}?${params.toString()}`;
}

/**
 * Reconstructs BarcodeResolutionContext from URL search parameters (Primary Source of Truth).
 */
export function parseBarcodeContextFromUrl(
  searchParams: URLSearchParams | { get: (key: string) => string | null }
): BarcodeResolutionContext | null {
  const rawIsbn13 = searchParams.get('isbn13') || searchParams.get('isbn');

  if (!rawIsbn13) return null;

  const norm = normalizeIsbn(rawIsbn13);
  if (!norm.isValid || !norm.canonicalIsbn13) return null;

  const rawIsbn10 = searchParams.get('isbn10') || norm.isbn10 || null;

  const context: BarcodeResolutionContext = {
    scannedIsbn13: norm.canonicalIsbn13,
    scannedIsbn10: rawIsbn10,
    resolvedWorkId: searchParams.get('workId') || null,
    resolvedTitle: searchParams.get('title') || null,
    resolvedAuthor: searchParams.get('author') || null,
    source: 'barcode',
    identityLocked: true,
  };

  // Sync to secondary sessionStorage cache
  saveBarcodeContextToSessionStorage(context);

  return context;
}

/**
 * Saves context to secondary sessionStorage cache.
 */
export function saveBarcodeContextToSessionStorage(context: BarcodeResolutionContext): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(context));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

/**
 * Resolves current BarcodeResolutionContext:
 * Priority 1: URL Parameters (Authoritative)
 * Priority 2: Secondary sessionStorage cache
 */
export function resolveCurrentBarcodeContext(
  searchParams?: URLSearchParams | { get: (key: string) => string | null } | null
): BarcodeResolutionContext | null {
  if (searchParams) {
    const fromUrl = parseBarcodeContextFromUrl(searchParams);
    if (fromUrl) return fromUrl;
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const cachedRaw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as BarcodeResolutionContext;
        if (parsed && parsed.scannedIsbn13 && parsed.identityLocked) {
          return parsed;
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  return null;
}

/**
 * Explicitly destroys locked barcode context (Only called via user action or completion).
 */
export function abandonBarcodeContext(): void {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore errors
    }
  }
}
