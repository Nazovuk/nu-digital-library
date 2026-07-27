/**
 * Google Books API Provider Adapter — NU Digital Library
 * Server-only adapter using optional GOOGLE_BOOKS_API_KEY with rate-limited keyless fallback support.
 */

import { normalizeGoogleBook } from './normalization';
import type { BookCandidate } from './types';

/**
 * Helper to fetch Google Books with a 5000ms timeout
 */
async function fetchGoogleBooks(url: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      if (res.status === 429) {
        console.warn('[GoogleBooks] HTTP 429 Rate Limit Exceeded / Key Required for production quota.');
      } else {
        console.warn(`[GoogleBooks] API request returned status ${res.status}`);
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
    } else {
      console.warn('[GoogleBooks] API fetch error:', errMsg);
    }
    return null;
  }
}

/**
 * Exact ISBN lookup via Google Books API
 */
export async function lookupByIsbnGoogleBooks(isbn: string): Promise<BookCandidate[]> {
  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  let url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}`;

  if (apiKey) {
    url += `&key=${apiKey}`;
  } else {
    console.warn('[GoogleBooks] GOOGLE_BOOKS_API_KEY is not configured. Attempting keyless fallback request.');
  }

  const data = await fetchGoogleBooks(url);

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
export async function searchGoogleBooks(query: string): Promise<BookCandidate[]> {
  if (!query || query.trim().length < 2) return [];

  const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
  let url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query.trim())}&maxResults=20`;

  if (apiKey) {
    url += `&key=${apiKey}`;
  } else {
    console.warn('[GoogleBooks] GOOGLE_BOOKS_API_KEY is not configured. Attempting keyless fallback request.');
  }

  const data = await fetchGoogleBooks(url);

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
