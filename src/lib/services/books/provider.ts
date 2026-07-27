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

/**
 * Server-side cover image downloader & storage uploader with SSRF guard.
 */
export async function mirrorProviderCoverToStorage(
  supabase: SupabaseClient,
  userId: string,
  externalCoverUrl: string
): Promise<{ storagePath: string; publicUrl: string } | null> {
  if (!externalCoverUrl) return null;

  try {
    const downloaded = await downloadCoverImageSafely(externalCoverUrl);
    if (!downloaded) {
      console.warn('[CoverMirror] Image download rejected by SSRF guard or failed magic byte check');
      return null;
    }

    const storagePath = `${userId}/${crypto.randomUUID()}.${downloaded.ext}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(storagePath, downloaded.buffer, {
        contentType: downloaded.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.warn('[CoverMirror] Supabase storage upload error:', uploadError.message);
      return null;
    }

    const { data: publicUrlData } = supabase.storage
      .from('book-covers')
      .getPublicUrl(storagePath);

    return {
      storagePath,
      publicUrl: publicUrlData.publicUrl,
    };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn('[CoverMirror] Exception during cover mirror download:', msg);
    return null;
  }
}
