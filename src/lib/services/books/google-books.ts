/**
 * Google Books API Provider Adapter — NU Digital Library
 * Server-only adapter using optional GOOGLE_BOOKS_API_KEY with rate-limited keyless fallback support.
 */

import { normalizeGoogleBook } from './normalization';
import type { BookCandidate } from './types';
import { ProviderUnavailableError, type ProviderLookupOptions } from './provider-status';

/**
 * Helper to fetch Google Books with a 5000ms timeout
 */
async function fetchGoogleBooks(
  url: string,
  options: ProviderLookupOptions = {}
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      if (res.status === 429) {
        console.warn('[GoogleBooks] HTTP 429 Rate Limit Exceeded / Key Required for production quota.');
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError('google_books', 'rate_limited');
        }
      } else {
        console.warn(`[GoogleBooks] API request returned status ${res.status}`);
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError('google_books', 'http_error');
        }
      }
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    const errName = error instanceof Error ? error.name : '';
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errName === 'AbortError') {
      console.warn('[GoogleBooks] API request timed out after 5000ms');
      if (options.throwOnUnavailable) {
        throw new ProviderUnavailableError('google_books', 'timeout');
      }
    } else {
      console.warn('[GoogleBooks] API fetch error:', errMsg);
      if (options.throwOnUnavailable) {
        if (error instanceof ProviderUnavailableError) throw error;
        throw new ProviderUnavailableError('google_books', 'network');
      }
    }
    return null;
  }
}

function getGoogleBooksApiKey(): string {
  const envKey = process.env.GOOGLE_BOOKS_API_KEY || process.env.GOOGLE_AI_API_KEY || process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
  if (envKey && envKey.trim().startsWith('AIzaSy')) {
    return envKey.trim();
  }
  if (process.env.GOOGLE_BOOKS_API_KEY && !process.env.GOOGLE_BOOKS_API_KEY.startsWith('AQ.')) {
    return process.env.GOOGLE_BOOKS_API_KEY.trim();
  }
  return '';
}

/**
 * Exact ISBN lookup via Google Books API
 */
export async function lookupByIsbnGoogleBooks(
  isbn: string,
  options: ProviderLookupOptions = {}
): Promise<BookCandidate[]> {
  const apiKey = getGoogleBooksApiKey();
  const keyParam = apiKey ? `&key=${apiKey}` : '';
  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}${keyParam}`;
  const data = await fetchGoogleBooks(url, options);

  if (!data || !Array.isArray(data.items) || data.items.length === 0) {
    return [];
  }

  const candidates: BookCandidate[] = [];
  for (const item of data.items) {
    const candidate = normalizeGoogleBook(item, isbn);
    if (candidate) {
      candidates.push(candidate);
    }
  }

  return candidates;
}

/**
 * General Title / Author search via Google Books API
 */
export async function searchGoogleBooks(
  query: string,
  options: ProviderLookupOptions = {}
): Promise<BookCandidate[]> {
  if (!query || query.trim().length < 2) return [];

  const apiKey = getGoogleBooksApiKey();
  const keyParam = apiKey ? `&key=${apiKey}` : '';
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query.trim())}&maxResults=20${keyParam}`;
  const data = await fetchGoogleBooks(url, options);

  if (!data || !Array.isArray(data.items) || data.items.length === 0) {
    return [];
  }

  const candidates: BookCandidate[] = [];
  for (const item of data.items) {
    const candidate = normalizeGoogleBook(item);
    if (candidate) {
      candidates.push(candidate);
    }
  }

  return candidates;
}
