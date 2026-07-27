/**
 * Provider Orchestration & Server Cover Mirroring Service — NU Digital Library
 * Modular provider architecture: Internal Catalog -> Google Books -> Open Library -> Optional ISBNdb
 */

import { InternalCatalogProvider } from './internal-provider';
import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { IsbnDbProvider } from './isbndb-provider';
import { rankAndDeduplicateCandidates } from './normalization';
import { downloadCoverImageSafely } from './ssrf-guard';
import type { BookCandidate } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

const internalProvider = new InternalCatalogProvider();
const isbndbProvider = new IsbnDbProvider();

/**
 * Searches candidates by exact ISBN across internal catalog and configured external providers.
 */
export async function lookupBookByIsbn(isbn: string): Promise<BookCandidate[]> {
  // 1. First check local internal catalog
  const internalResults = await internalProvider.lookupByIsbn(isbn);
  if (internalResults.length > 0) {
    return internalResults;
  }

  // 2. Query external providers concurrently
  const [googleResults, openLibraryResults, isbndbResults] = await Promise.all([
    lookupByIsbnGoogleBooks(isbn),
    lookupByIsbnOpenLibrary(isbn),
    isbndbProvider.lookupByIsbn(isbn),
  ]);

  const combined = [...googleResults, ...openLibraryResults, ...isbndbResults];
  return rankAndDeduplicateCandidates(combined);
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
  failureReason?: string;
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
    return { success: false, failureReason: 'No external cover URL provided' };
  }

  const startTime = Date.now();
  console.log(`[CoverMirror] [START] Downloading cover from ${externalCoverUrl} for user ${userId}`);

  try {
    const downloaded = await downloadCoverImageSafely(externalCoverUrl);
    if (!downloaded) {
      const reason = 'SSRF guard rejection, HTTP error, timeout, or invalid image magic bytes';
      console.warn(`[CoverMirror] [FAILED] ${reason} for URL: ${externalCoverUrl}`);
      return { success: false, failureReason: reason };
    }

    const storagePath = `${userId}/${crypto.randomUUID()}.${downloaded.ext}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(storagePath, downloaded.buffer, {
        contentType: downloaded.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.warn(`[CoverMirror] [FAILED] Supabase storage upload error: ${uploadError.message}`);
      return { success: false, failureReason: `Storage upload failure: ${uploadError.message}` };
    }

    const { data: publicUrlData } = supabase.storage
      .from('book-covers')
      .getPublicUrl(storagePath);

    const duration = Date.now() - startTime;
    console.log(`[CoverMirror] [SUCCESS] Mirrored cover to ${storagePath} in ${duration}ms`);

    return {
      success: true,
      storagePath,
      publicUrl: publicUrlData.publicUrl,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(`[CoverMirror] [EXCEPTION] ${msg}`);
    return { success: false, failureReason: `Exception during cover mirror download: ${msg}` };
  }
}
