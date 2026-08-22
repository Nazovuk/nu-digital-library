/**
 * Open Library API Provider Adapter — NU Digital Library
 * Server-only community fallback adapter with request caching, deduplication & User-Agent header
 */

import { normalizeOpenLibraryBook } from './normalization';
import { normalizeIsbn } from './isbn';
import type { BookCandidate } from './types';
import { ProviderUnavailableError, type ProviderLookupOptions } from './provider-status';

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

async function fetchOpenLibrary(
  url: string,
  retries = 1,
  options: ProviderLookupOptions = {}
): Promise<Record<string, unknown> | null> {
  const contactEmail = process.env.OPEN_LIBRARY_CONTACT_EMAIL || 'contact@nudigitallibrary.com';
  const userAgent = `NU-Digital-Library/1.0 (${contactEmail})`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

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
        if (res.status >= 500 && attempt < retries) continue;
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError(
            'open_library',
            res.status === 429 ? 'rate_limited' : 'http_error'
          );
        }
        return null;
      }
      return (await res.json()) as Record<string, unknown>;
    } catch (error: unknown) {
      clearTimeout(timeoutId);
      if (error instanceof ProviderUnavailableError) throw error;
      const errName = error instanceof Error ? error.name : '';
      const errMsg = error instanceof Error ? error.message : String(error);
      if (attempt < retries) {
        console.warn(`[OpenLibrary] Attempt ${attempt + 1} failed (${errName || errMsg}), retrying...`);
        continue;
      }
      if (errName === 'AbortError') {
        console.warn('[OpenLibrary] API request timed out after 10000ms');
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError('open_library', 'timeout');
        }
      } else {
        console.warn('[OpenLibrary] API fetch error:', errMsg);
        if (options.throwOnUnavailable) {
          throw new ProviderUnavailableError('open_library', 'network');
        }
      }
      return null;
    }
  }
  return null;
}

export async function lookupByIsbnOpenLibrary(
  isbn: string,
  options: ProviderLookupOptions = {}
): Promise<BookCandidate[]> {
  const cacheKey = `isbn:${isbn}`;
  pruneCache();

  if (!options.throwOnUnavailable && memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!.data;
  }

  if (!options.throwOnUnavailable && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const bibUrl = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
    const searchUrl = `https://openlibrary.org/search.json?isbn=${encodeURIComponent(isbn)}&limit=5`;

    // Concurrently fetch direct Books API and Search API to prevent sequential timeout cascades
    const [bibResult, searchResult] = await Promise.allSettled([
      fetchOpenLibrary(bibUrl, 1, options),
      fetchOpenLibrary(searchUrl, 1, options),
    ]);
    if (bibResult.status === 'rejected' && searchResult.status === 'rejected') {
      inFlightRequests.delete(cacheKey);
      throw bibResult.reason;
    }
    const bibData = bibResult.status === 'fulfilled' ? bibResult.value : null;
    const searchData = searchResult.status === 'fulfilled' ? searchResult.value : null;

    const candidates: BookCandidate[] = [];

    // 1. Process direct Open Library Books API candidate
    if (bibData) {
      const bibKey = `ISBN:${isbn}`;
      const item = bibData[bibKey] as Record<string, unknown> | undefined;
      if (item && typeof item === 'object' && item.title) {
        const title = String(item.title).trim();
        const rawAuthors = Array.isArray(item.authors)
          ? item.authors.map((a: Record<string, unknown>) => (a && typeof a.name === 'string' ? a.name.trim() : '')).filter(Boolean)
          : [];
        const authors = rawAuthors.length > 0 ? rawAuthors : ['Unknown Author'];

        let coverUrl: string | null = null;
        if (item.cover && typeof item.cover === 'object') {
          const c = item.cover as Record<string, string>;
          coverUrl = c.large || c.medium || c.small || null;
        }

        const publishers = Array.isArray(item.publishers)
          ? item.publishers.map((p: Record<string, unknown>) => (p && typeof p.name === 'string' ? p.name.trim() : '')).filter(Boolean)
          : [];

        const pubDateStr = typeof item.publish_date === 'string' ? item.publish_date : null;
        let publicationYear: number | null = null;
        if (pubDateStr) {
          const m = pubDateStr.match(/\b(1\d\d\d|20\d\d)\b/);
          if (m) publicationYear = parseInt(m[1], 10);
        }

        const normIsbn = normalizeIsbn(isbn);
        const subjects = Array.isArray(item.subjects)
          ? item.subjects
              .map((subject: unknown) => {
                if (typeof subject === 'string') return subject.trim();
                if (subject && typeof subject === 'object' && 'name' in subject) {
                  return String((subject as { name: unknown }).name).trim();
                }
                return '';
              })
              .filter(Boolean)
          : [];
        candidates.push({
          provider: 'open_library',
          providerId: `ol-bib-${isbn}`,
          title,
          subtitle: typeof item.subtitle === 'string' ? item.subtitle.trim() : null,
          authors,
          publisher: publishers[0] || null,
          publicationYear,
          publishedDate: pubDateStr,
          isbn10: normIsbn.isbn10 || null,
          isbn13: normIsbn.canonicalIsbn13 || null,
          description: null,
          coverUrl,
          language: null,
          editionKey: typeof item.url === 'string' ? (item.url.match(/OL\d+M/)?.[0] || null) : null,
          sourceUrl: typeof item.url === 'string' ? item.url : `https://openlibrary.org/isbn/${isbn}`,
          confidence: 'high',
          matchType: 'exact_isbn',
          matchReasons: ['Source: Open Library Books API', 'Exact ISBN match in Open Library'],
          subjects,
        });
      }
    }

    // 2. Open Library Search API fallback/corroboration
    if (searchData && Array.isArray(searchData.docs)) {
      for (const doc of searchData.docs) {
        const candidate = normalizeOpenLibraryBook(doc, isbn);
        if (candidate) {
          candidates.push(candidate);
        }
      }
    }

    if (!options.throwOnUnavailable) {
      memoryCache.set(cacheKey, { timestamp: Date.now(), data: candidates });
    }
    inFlightRequests.delete(cacheKey);
    return candidates;
  })();

  if (!options.throwOnUnavailable) inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

export async function searchOpenLibrary(
  query: string,
  options: ProviderLookupOptions = {}
): Promise<BookCandidate[]> {
  if (!query || query.trim().length < 2) return [];

  const cacheKey = `search:${query.trim().toLowerCase()}`;
  pruneCache();

  if (!options.throwOnUnavailable && memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!.data;
  }

  if (!options.throwOnUnavailable && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
      query.trim()
    )}&limit=20`;
    const data = await fetchOpenLibrary(url, 1, options);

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

    if (!options.throwOnUnavailable) {
      memoryCache.set(cacheKey, { timestamp: Date.now(), data: candidates });
    }
    inFlightRequests.delete(cacheKey);
    return candidates;
  })();

  if (!options.throwOnUnavailable) inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}
