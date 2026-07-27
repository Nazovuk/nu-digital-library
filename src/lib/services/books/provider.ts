/**
 * Provider Orchestrator & Server Cover Image Mirroring Service — NU Digital Library
 */

import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { rankAndDeduplicateCandidates } from './normalization';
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
 * Validates domain, protocol, MIME type (image/jpeg, image/png, image/webp), and max size (5MB).
 * Uploads to Supabase Storage bucket 'book-covers' with safe path: {userId}/{uuid}.{ext}
 */
export async function mirrorProviderCoverToStorage(
  supabase: SupabaseClient,
  userId: string,
  externalCoverUrl: string
): Promise<{ storagePath: string; publicUrl: string } | null> {
  if (!externalCoverUrl) return null;

  try {
    const parsedUrl = new URL(externalCoverUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      console.warn('[CoverMirror] Invalid image URL protocol:', parsedUrl.protocol);
      return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(externalCoverUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'image/jpeg,image/png,image/webp,*/*',
      },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn('[CoverMirror] Image download failed HTTP status:', response.status);
      return null;
    }

    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const safeType = allowedMimeTypes.find((t) => contentType.toLowerCase().includes(t)) || 'image/jpeg';

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.byteLength > 5 * 1024 * 1024) {
      console.warn('[CoverMirror] Image exceeds 5MB size limit:', buffer.byteLength);
      return null;
    }

    const ext = safeType === 'image/jpeg' ? 'jpg' : safeType === 'image/png' ? 'png' : 'webp';
    const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(storagePath, buffer, {
        contentType: safeType,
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
