import { InternalCatalogProvider } from './internal-provider';
import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { IsbnDbProvider } from './isbndb-provider';
import { normalizeIsbn, convertIsbn13To10 } from './isbn';
import { isSearchableBookText, rankAndDeduplicateCandidates, normalizeTurkishText } from './normalization';
import { downloadCoverImageSafely, normalizeCoverUrl, type CoverDownloadErrorCode } from './ssrf-guard';
import { isValidLibraryCoverUrl } from '../bookshelf/cover-gate';
import type { BookCandidate, BarcodeWorkFallbackResult } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

const internalProvider = new InternalCatalogProvider();
const isbndbProvider = new IsbnDbProvider();

/**
 * Service Entry Point 1: resolveBarcodeEditionContext
 * Purpose: Process barcode edition lookup and work fallback with locked barcode identity.
 * Rules:
 * - Barcode context required, locked ISBN retained.
 * - Stage 1: Exact ISBN-13 lookup.
 * - Stage 2: Equivalent ISBN-10 lookup.
 * - Stage 3: Exact work fallback.
 * - Stage 4: Fuzzy work fallback.
 * - No standalone cover identification.
 * - NO provider candidate ISBN mutation.
 * - Physical edition creation uses scanned ISBN only.
 */
export async function resolveBarcodeEditionContext(
  scannedIsbn13: string,
  fallbackQuery?: { title?: string; author?: string }
): Promise<BarcodeWorkFallbackResult[]> {
  const norm = normalizeIsbn(scannedIsbn13);
  if (!norm.isValid || !norm.canonicalIsbn13) {
    return [];
  }

  const canonicalIsbn13 = norm.canonicalIsbn13;
  const equivalentIsbn10 = norm.isbn10 || convertIsbn13To10(canonicalIsbn13);

  // 1. Stage 1: Exact ISBN-13 Lookup
  const exact13Candidates = await lookupBookByIsbn(canonicalIsbn13);
  if (exact13Candidates.length > 0) {
    return exact13Candidates.map((cand) => ({
      providerCandidate: cand,
      lockedScannedIsbn13: canonicalIsbn13,
      lockedScannedIsbn10: equivalentIsbn10,
      matchLevel: 'exact_edition',
      requiresUserConfirmation: false,
    }));
  }

  // 2. Stage 2: Equivalent ISBN-10 Lookup
  if (equivalentIsbn10) {
    const exact10Candidates = await lookupBookByIsbn(equivalentIsbn10);
    if (exact10Candidates.length > 0) {
      return exact10Candidates.map((cand) => ({
        providerCandidate: cand,
        lockedScannedIsbn13: canonicalIsbn13,
        lockedScannedIsbn10: equivalentIsbn10,
        matchLevel: 'equivalent_isbn',
        requiresUserConfirmation: false,
      }));
    }
  }

  // 3. Stage 3 & Stage 4: Work Fallback (if fallbackQuery title/author is provided)
  if (fallbackQuery && (fallbackQuery.title || fallbackQuery.author)) {
    const searchQuery = `${fallbackQuery.title || ''} ${fallbackQuery.author || ''}`.trim();
    if (searchQuery.length >= 2) {
      const fallbackCandidates = await searchBookCandidates(searchQuery);

      if (fallbackCandidates.length > 0) {
        const targetNormTitle = normalizeTurkishText(fallbackQuery.title || searchQuery);
        return fallbackCandidates.map((cand) => {
          const candNormTitle = normalizeTurkishText(cand.title);
          const isExactWork = candNormTitle === targetNormTitle || candNormTitle.includes(targetNormTitle) || targetNormTitle.includes(candNormTitle);
          const matchLevel = isExactWork ? 'exact_work_fallback' : 'fuzzy_work_fallback';

          return {
            providerCandidate: cand,
            lockedScannedIsbn13: canonicalIsbn13,
            lockedScannedIsbn10: equivalentIsbn10,
            matchLevel,
            requiresUserConfirmation: true,
          };
        });
      }
    }
  }

  // 5. Stage 5: No match
  return [];
}

/**
 * Service Entry Point 2: identifyBookFromCover
 * Purpose: Standalone book identification from cover photo.
 * Rules:
 * - NO barcode context assumption.
 * - NO ISBN manufacturing.
 * - OCR and provider evidence required.
 * - False-positive rejection rules applied (DVSA Guide != Fing, author mismatch, poor OCR).
 * - Unrelated candidates return [] ("No reliable match found").
 */
export async function identifyBookFromCover(input: {
  ocrText?: string | null;
  title?: string | null;
  author?: string | null;
  ocrConfidence?: number;
}): Promise<BookCandidate[]> {
  // Rule 1: Poor OCR (< 40% confidence) cannot generate a confident match
  if (input.ocrConfidence !== undefined && input.ocrConfidence < 40) {
    console.log('[CoverIdentify] Rejected due to low OCR confidence:', input.ocrConfidence);
    return [];
  }

  const queryTitle = (input.title || input.ocrText || '').trim();
  const queryAuthor = (input.author || '').trim();

  // Rule 2: Query Quality Gate — Noisy OCR strings (e.g. "j A A > A v", "sa SE", "HARD -- ee hd") must be rejected immediately!
  if (!isSearchableBookText(queryTitle) && !isSearchableBookText(input.ocrText)) {
    console.log('[CoverIdentify] Rejected due to noisy/unsearchable OCR query:', queryTitle);
    return [];
  }

  if (!queryTitle || queryTitle.length < 3) {
    return [];
  }

  const query = `${queryTitle} ${queryAuthor}`.trim();
  const rawCandidates = await searchBookCandidates(query);

  if (rawCandidates.length === 0) {
    return [];
  }

  const normQueryTitle = normalizeTurkishText(queryTitle).replace(/[^a-z0-9\s]/g, '');
  const normQueryAuthor = normalizeTurkishText(queryAuthor).replace(/[^a-z0-9\s]/g, '');

  const filtered = rawCandidates.filter((cand) => {
    const normCandTitle = normalizeTurkishText(cand.title).replace(/[^a-z0-9\s]/g, '');
    const candAuthorsStr = (cand.authors || []).join(' ');
    const normCandAuthor = normalizeTurkishText(candAuthorsStr).replace(/[^a-z0-9\s]/g, '');

    // Rule 3: Reject candidates with Unknown Author when an explicit author was provided or expected
    if (cand.authors.includes('Unknown Author') && normQueryAuthor.length >= 3) {
      return false;
    }

    // Rule 4: Mandatory author agreement whenever author text exists in OCR/input
    let hasAuthorMatch = false;
    if (normQueryAuthor.length >= 3 && normCandAuthor.length >= 3) {
      const authorTokens = normQueryAuthor.split(/\s+/).filter((t) => t.length >= 3);
      const candAuthorTokens = new Set(normCandAuthor.split(/\s+/).filter((t) => t.length >= 3));
      hasAuthorMatch = authorTokens.some((t) => candAuthorTokens.has(t));
      if (!hasAuthorMatch) {
        console.log(`[CoverIdentify] Author conflict rejected: "${queryAuthor}" vs "${candAuthorsStr}"`);
        return false;
      }
    }

    // Rule 5: Visible title conflict check & Title Equivalence (e.g. 1984 <-> Nineteen Eighty-Four <-> Bin Dokuz Yüz Seksen Dört)
    const titleTokens1 = new Set(normQueryTitle.split(/\s+/).filter((t) => t.length >= 2));
    const titleTokens2 = new Set(normCandTitle.split(/\s+/).filter((t) => t.length >= 2));

    if (titleTokens1.size === 0 || titleTokens2.size === 0) return false;

    let overlap = 0;
    for (const t of titleTokens1) {
      if (titleTokens2.has(t)) overlap++;
    }
    const overlapRatio = overlap / Math.max(titleTokens1.size, titleTokens2.size);

    const norm1 = normQueryTitle
      .replace(/\b1984\b/g, 'nineteen eighty four')
      .replace(/\bbin dokuz yuz seksen dort\b/g, 'nineteen eighty four')
      .replace(/\bnineteen eighty-four\b/g, 'nineteen eighty four');
    const norm2 = normCandTitle
      .replace(/\b1984\b/g, 'nineteen eighty four')
      .replace(/\bbin dokuz yuz seksen dort\b/g, 'nineteen eighty four')
      .replace(/\bnineteen eighty-four\b/g, 'nineteen eighty four');

    const isTitleEquivalent = norm1 === norm2 || norm1.includes(norm2) || norm2.includes(norm1);

    // Rule 6: Short-title protection (e.g. <= 4 chars or 1 short word requires exact token match or title/author equivalence)
    if (normQueryTitle.length <= 4 || titleTokens1.size === 1) {
      if (!isTitleEquivalent && !hasAuthorMatch && normQueryTitle !== normCandTitle && overlapRatio < 1.0) {
        console.log(`[CoverIdentify] Short-title conflict rejected: "${queryTitle}" vs "${cand.title}"`);
        return false;
      }
    }

    // Rule 7: General title disagreement threshold (must have at least 0.35 token overlap, title equivalence, or author match)
    if (!isTitleEquivalent && !hasAuthorMatch && overlapRatio < 0.35 && !normCandTitle.includes(normQueryTitle) && !normQueryTitle.includes(normCandTitle)) {
      console.log(`[CoverIdentify] Title conflict rejected: "${queryTitle}" vs "${cand.title}" (overlap: ${overlapRatio})`);
      return false;
    }

    return true;
  });

  return rankAndDeduplicateCandidates(filtered, query);
}

/**
 * Searches candidates by exact ISBN across internal catalog and configured external providers.
 * If exact ISBN lookup yields no records, automatically performs a 2nd-stage title/author/work search.
 */
export async function lookupBookByIsbn(
  isbn: string,
  fallbackQuery?: { title?: string; author?: string; publisher?: string; year?: number }
): Promise<BookCandidate[]> {
  // 1. Check local internal catalog
  const internalResults = await internalProvider.lookupByIsbn(isbn);
  const internalTop = internalResults[0];

  if (internalTop?.coverUrl) {
    internalTop.coverUrl = normalizeCoverUrl(internalTop.coverUrl);
  }

  const internalHasAuthor = internalTop?.authors && internalTop.authors.length > 0 && !internalTop.authors.includes('Unknown Author');
  const internalHasValidCover = internalTop?.coverUrl && isValidLibraryCoverUrl(internalTop.coverUrl);

  // If internal catalog record has both a valid author and a valid cover URL, return directly
  if (internalTop && internalHasAuthor && internalHasValidCover) {
    return internalResults;
  }

  // 2. Query external providers concurrently by exact ISBN
  const [googleResults, openLibraryResults, isbndbResults] = await Promise.all([
    lookupByIsbnGoogleBooks(isbn),
    lookupByIsbnOpenLibrary(isbn),
    isbndbProvider.lookupByIsbn(isbn),
  ]);

  const exactIsbnResults = [...googleResults, ...openLibraryResults, ...isbndbResults];
  const rankedExact = rankAndDeduplicateCandidates(exactIsbnResults);

  if (internalTop) {
    const externalTop = rankedExact[0];
    if (externalTop) {
      if (!internalHasAuthor && externalTop.authors && externalTop.authors.length > 0 && !externalTop.authors.includes('Unknown Author')) {
        internalTop.authors = externalTop.authors;
      }
      if (!internalHasValidCover && externalTop.coverUrl && isValidLibraryCoverUrl(externalTop.coverUrl)) {
        internalTop.coverUrl = externalTop.coverUrl;
      }
      if (!internalTop.publisher && externalTop.publisher) {
        internalTop.publisher = externalTop.publisher;
      }
      if (!internalTop.publicationYear && externalTop.publicationYear) {
        internalTop.publicationYear = externalTop.publicationYear;
      }
    }
    return [internalTop];
  }

  if (rankedExact.length > 0) {
    return rankedExact;
  }

  // 3. 2nd-Stage Search Fallback: ONLY initiate title/author fallback search if an explicit title/author fallbackQuery is provided.
  if (fallbackQuery && fallbackQuery.title && fallbackQuery.title.trim()) {
    const searchQuery = `${fallbackQuery.title} ${fallbackQuery.author || ''}`.trim();
    console.log(`[ProviderOrchestrator] 2nd-stage search fallback initiated for: "${searchQuery}" (ISBN: ${isbn})`);

    const [googleFallback, openLibraryFallback, isbndbFallback] = await Promise.all([
      searchGoogleBooks(searchQuery),
      searchOpenLibrary(searchQuery),
      isbndbProvider.searchByTitleAuthor({ title: searchQuery, author: fallbackQuery.author }),
    ]);

    const combinedFallback = [...googleFallback, ...openLibraryFallback, ...isbndbFallback];
    return rankAndDeduplicateCandidates(combinedFallback);
  }

  console.log(`[ProviderOrchestrator] No live provider record found for ISBN: ${isbn}.`);
  return [];
}

/**
 * Searches candidates by general title/author query across internal catalog and external providers.
 */
export async function searchBookCandidates(query: string): Promise<BookCandidate[]> {
  const [internalResults, googleResults, openLibraryResults, isbndbResults] = await Promise.all([
    internalProvider.searchByTitleAuthor({ title: query }),
    searchGoogleBooks(query),
    searchOpenLibrary(query),
    isbndbProvider.searchByTitleAuthor({ title: query }),
  ]);

  const combined = [...internalResults, ...googleResults, ...openLibraryResults, ...isbndbResults];
  return rankAndDeduplicateCandidates(combined, query);
}


export type CoverMirrorResult = {
  success: boolean;
  storagePath?: string;
  publicUrl?: string;
  failureCode?: CoverDownloadErrorCode | 'STORAGE_UPLOAD_ERROR' | 'UNKNOWN_ERROR';
  failureReason?: string;
  safeMessage?: string;
  hostname?: string;
};

/**
 * Server-side cover image downloader & storage uploader with SSRF guard and structured logging.
 */
export async function mirrorProviderCoverToStorage(
  supabase: SupabaseClient,
  userId: string,
  externalCoverUrl: string
): Promise<CoverMirrorResult> {
  if (!externalCoverUrl) {
    return {
      success: false,
      failureCode: 'INVALID_URL',
      failureReason: 'No external cover URL provided',
      safeMessage: 'No provider cover URL provided',
    };
  }

  const startTime = Date.now();
  console.log(`[CoverMirror] [START] Downloading cover from ${externalCoverUrl} for user ${userId}`);

  try {
    const downloaded = await downloadCoverImageSafely(externalCoverUrl);
    if (!downloaded.success) {
      console.warn(
        `[CoverMirror] [FAILED] Code: ${downloaded.code}, Reason: ${downloaded.safeMessage}, Hostname: ${downloaded.hostname}`
      );
      return {
        success: false,
        failureCode: downloaded.code,
        failureReason: downloaded.safeMessage,
        safeMessage: downloaded.safeMessage,
        hostname: downloaded.hostname,
      };
    }

    const storagePath = `${userId}/${crypto.randomUUID()}.${downloaded.extension}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(storagePath, downloaded.buffer, {
        contentType: downloaded.mimeType,
        upsert: true,
      });

    if (uploadError) {
      console.warn(`[CoverMirror] [FAILED] Supabase storage upload error: ${uploadError.message}`);
      return {
        success: false,
        failureCode: 'STORAGE_UPLOAD_ERROR',
        failureReason: `Storage upload failure: ${uploadError.message}`,
        safeMessage: 'Storage upload failed',
      };
    }

    const { data: publicUrlData } = supabase.storage
      .from('book-covers')
      .getPublicUrl(storagePath);

    const duration = Date.now() - startTime;
    console.log(
      `[CoverMirror] [SUCCESS] Mirrored cover (${downloaded.byteLength} bytes) to ${storagePath} in ${duration}ms`
    );

    return {
      success: true,
      storagePath,
      publicUrl: publicUrlData.publicUrl,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`[CoverMirror] [EXCEPTION] ${msg}`);
    return {
      success: false,
      failureCode: 'UNKNOWN_ERROR',
      failureReason: `Exception during cover mirror download: ${msg}`,
      safeMessage: 'Cover download network exception',
    };
  }
}

export type ProviderAuditReport = {
  google_books: { status: 'CONFIGURED' | 'MISSING' | 'INACCESSIBLE'; details: string };
  open_library: { status: 'CONFIGURED' | 'MISSING' | 'INACCESSIBLE'; details: string };
  isbndb: { status: 'CONFIGURED' | 'MISSING' | 'INACCESSIBLE'; details: string };
};

export function auditProviderConfiguration(): ProviderAuditReport {
  const hasGoogleKey = !!process.env.GOOGLE_BOOKS_API_KEY;
  const hasOlEmail = !!process.env.OPEN_LIBRARY_CONTACT_EMAIL;
  const hasIsbndbKey = !!process.env.ISBNDB_API_KEY;

  return {
    google_books: {
      status: hasGoogleKey ? 'CONFIGURED' : 'MISSING',
      details: hasGoogleKey
        ? 'GOOGLE_BOOKS_API_KEY is configured.'
        : 'GOOGLE_BOOKS_API_KEY is missing. Unauthenticated requests return HTTP 429 Resource Exhausted / Quota 0 in Google Cloud v1 API.',
    },
    open_library: {
      status: hasOlEmail ? 'CONFIGURED' : 'MISSING',
      details: hasOlEmail
        ? `OPEN_LIBRARY_CONTACT_EMAIL is set (${process.env.OPEN_LIBRARY_CONTACT_EMAIL}).`
        : 'OPEN_LIBRARY_CONTACT_EMAIL is missing. Fallback header NU-Digital-Library/1.0 (contact@nudigitallibrary.com) is in use.',
    },
    isbndb: {
      status: hasIsbndbKey ? 'CONFIGURED' : 'MISSING',
      details: hasIsbndbKey
        ? 'ISBNDB_API_KEY is configured.'
        : 'ISBNDB_API_KEY is missing. Optional commercial provider is inactive.',
    },
  };
}
