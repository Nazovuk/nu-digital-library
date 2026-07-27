/**
 * Provider Orchestrator & Server Cover Image Mirroring Service — NU Digital Library
 */

import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { rankAndDeduplicateCandidates } from './normalization';
import { downloadCoverImageSafely } from './ssrf-guard';
import type { BookCandidate } from './types';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Searches candidates by exact ISBN across providers.
 */
export async function lookupBookByIsbn(isbn: string): Promise<BookCandidate[]> {
  const [googleResults, openLibraryResults] = await Promise.all([
    lookupByIsbnGoogleBooks(isbn),
    lookupByIsbnOpenLibrary(isbn),
  ]);

  const combined = [...googleResults, ...openLibraryResults];
  return rankAndDeduplicateCandidates(combined);
}

/**
 * Searches candidates by general title/author query across providers.
 */
export async function searchBookCandidates(query: string): Promise<BookCandidate[]> {
  const [googleResults, openLibraryResults] = await Promise.all([
    searchGoogleBooks(query),
    searchOpenLibrary(query),
  ]);

  const combined = [...googleResults, ...openLibraryResults];
  return rankAndDeduplicateCandidates(combined);
}

/**
 * Server-side cover image downloader & storage uploader.
 * Uses SSRF guard: validates domain allowlist, blocks loopback/private IPs, intercepts redirects,
 * bounds stream size to 5MB, and validates magic bytes.
 * Uploads to Supabase Storage bucket 'book-covers' with safe path: {userId}/{uuid}.{ext}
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
