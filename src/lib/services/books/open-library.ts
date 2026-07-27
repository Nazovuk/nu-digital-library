/**
 * Open Library API Provider Adapter — NU Digital Library
 * Server-only community fallback adapter with request caching, deduplication & User-Agent header
 */

import { normalizeOpenLibraryBook } from './normalization';
import type { BookCandidate } from './types';

// Simple in-memory LRU cache for search results (expires after 10 minutes)
const CACHE_TTL_MS = 10 * 60 * 1000;
const memoryCache = new Map<string, { timestamp: number; data: BookCandidate[] }>();
const inFlightRequests = new Map<string, Promise<BookCandidate[]>>();

function pruneCache() {
  const now = Date.now();
  for (const [key, item] of memoryCache.entries()) {
    if (now - item.timestamp > CACHE_TTL_MS) {
      memoryCache.delete(key);
    }
  }
}

async function fetchOpenLibrary(url: string): Promise<Record<string, unknown> | null> {
  const contactEmail = process.env.OPEN_LIBRARY_CONTACT_EMAIL || 'contact@nudigitallibrary.com';
  const userAgent = `NU-Digital-Library/1.0 (${contactEmail})`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      console.warn(`[OpenLibrary] API request returned status ${res.status}`);
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    const errName = error instanceof Error ? error.name : '';
    const errMsg = error instanceof Error ? error.message : String(error);
    if (errName === 'AbortError') {
      console.warn('[OpenLibrary] API request timed out after 5000ms');
    } else {
      console.warn('[OpenLibrary] API fetch error:', errMsg);
    }
    return null;
  }
}

export async function lookupByIsbnOpenLibrary(isbn: string): Promise<BookCandidate[]> {
  const cacheKey = `isbn:${isbn}`;
  pruneCache();

  if (memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!.data;
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const url = `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&limit=5`;
    const data = await fetchOpenLibrary(url);

    if (!data || !Array.isArray(data.docs) || data.docs.length === 0) {
      return [];
    }

    const candidates: BookCandidate[] = [];
    for (const doc of data.docs) {
      const candidate = normalizeOpenLibraryBook(doc, isbn);
      if (candidate) {
        candidates.push(candidate);
      }
    }

    memoryCache.set(cacheKey, { timestamp: Date.now(), data: candidates });
    inFlightRequests.delete(cacheKey);
    return candidates;
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

export async function searchOpenLibrary(query: string): Promise<BookCandidate[]> {
  if (!query || query.trim().length < 2) return [];

  const cacheKey = `search:${query.trim().toLowerCase()}`;
  pruneCache();

  if (memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!.data;
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
      query.trim()
    )}&limit=20`;
    const data = await fetchOpenLibrary(url);

    if (!data || !Array.isArray(data.docs) || data.docs.length === 0) {
      return [];
    }

    const candidates: BookCandidate[] = [];
    for (const doc of data.docs) {
      const candidate = normalizeOpenLibraryBook(doc);
      if (candidate) {
        candidates.push(candidate);
      }
    }

    memoryCache.set(cacheKey, { timestamp: Date.now(), data: candidates });
    inFlightRequests.delete(cacheKey);
    return candidates;
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}
