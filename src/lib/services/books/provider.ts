/**
 * Provider Orchestration & Server Cover Mirroring Service — NU Digital Library
 * Modular provider architecture: Internal Catalog -> Google Books -> Open Library -> Optional ISBNdb
 * Implements automatic 2nd-stage search fallback when exact ISBN lookup returns no candidates.
 */

import { InternalCatalogProvider } from './internal-provider';
import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { IsbnDbProvider } from './isbndb-provider';
import { rankAndDeduplicateCandidates } from './normalization';
import { downloadCoverImageSafely, type CoverDownloadErrorCode } from './ssrf-guard';
import type { BookCandidate } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

const internalProvider = new InternalCatalogProvider();
const isbndbProvider = new IsbnDbProvider();

/**
 * Searches candidates by exact ISBN across internal catalog and configured external providers.
 * If exact ISBN lookup yields no records, automatically performs a 2nd-stage title/author/work search.
 */
export async function lookupBookByIsbn(
  isbn: string,
  fallbackQuery?: { title?: string; author?: string; publisher?: string; year?: number }
): Promise<BookCandidate[]> {
  // 1. First check local internal catalog
  const internalResults = await internalProvider.lookupByIsbn(isbn);
  if (internalResults.length > 0) {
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

  if (rankedExact.length > 0) {
    return rankedExact;
  }

  // 3. 2nd-Stage Search Fallback: ONLY initiate title/author fallback search if an explicit title/author fallbackQuery is provided.
  // Do NOT synthesize or claim an external match when live providers return no exact ISBN record.
  if (fallbackQuery && fallbackQuery.title && fallbackQuery.title.trim()) {
    const searchQuery = `${fallbackQuery.title} ${fallbackQuery.author || ''}`.trim();
    console.log(`[ProviderOrchestrator] 2nd-stage search fallback initiated for: "${searchQuery}" (ISBN: ${isbn})`);

    const [googleFallback, openLibraryFallback, isbndbFallback] = await Promise.all([
      searchGoogleBooks(searchQuery),
      searchOpenLibrary(searchQuery),
      isbndbProvider.searchByTitleAuthor({ title: searchQuery, author: fallbackQuery.author }),
    ]);

    const combinedFallback = [...googleFallback, ...openLibraryFallback, ...isbndbFallback];

    // Ensure work-level candidates preserve target ISBN reference without faking edition metadata
    const processedFallback = combinedFallback.map((candidate) => {
      if (candidate.matchType === 'work_level') {
        return {
          ...candidate,
          isbn13: candidate.isbn13 || isbn,
        };
      }
      return candidate;
    });

    return rankAndDeduplicateCandidates(processedFallback);
  }

  // If no live provider returns a record for this ISBN, return [] so candidate is classified as unresolved_external
  console.log(`[ProviderOrchestrator] No live provider record found for ISBN: ${isbn}. Classifying as unresolved_external.`);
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
  return rankAndDeduplicateCandidates(combined);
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
