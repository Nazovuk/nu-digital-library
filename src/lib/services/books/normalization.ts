/**
 * Bibliographic Metadata Normalization & Confidence Ranking — NU Digital Library
 */

import { normalizeIsbn } from './isbn';
import type { BookCandidate, BookCandidateConfidence } from './types';

/**
 * Strips HTML tags, decodes common entities, and truncates text cleanly to max 2000 chars.
 */
export function sanitizeDescription(text?: string | null): string | null {
  if (!text) return null;
  let clean = text.replace(/<[^>]*>/g, '');
  clean = clean
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  clean = clean.trim();
  if (!clean) return null;

  if (clean.length > 2000) {
    return clean.slice(0, 1997) + '...';
  }
  return clean;
}

/**
 * Normalizes a Google Books volume item into a BookCandidate
 */
export function normalizeGoogleBook(item: Record<string, unknown>, searchIsbn?: string): BookCandidate | null {
  if (!item || typeof item !== 'object') return null;

  const volumeInfo = item.volumeInfo as Record<string, unknown> | undefined;
  if (!volumeInfo || !volumeInfo.title) return null;

  const title = String(volumeInfo.title).trim();

  const rawAuthors = Array.isArray(volumeInfo.authors) ? volumeInfo.authors.map(String) : [];
  const authors = rawAuthors.map((a) => a.trim()).filter(Boolean);

  let isbn10: string | null = null;
  let isbn13: string | null = null;

  if (Array.isArray(volumeInfo.industryIdentifiers)) {
    for (const idObj of volumeInfo.industryIdentifiers as Array<Record<string, unknown>>) {
      if (idObj.type === 'ISBN_13' && typeof idObj.identifier === 'string') {
        const norm = normalizeIsbn(idObj.identifier);
        if (norm.isValid) isbn13 = norm.canonicalIsbn13;
      }
      if (idObj.type === 'ISBN_10' && typeof idObj.identifier === 'string') {
        const norm = normalizeIsbn(idObj.identifier);
        if (norm.isValid) {
          isbn10 = norm.isbn10;
          if (!isbn13 && norm.canonicalIsbn13) isbn13 = norm.canonicalIsbn13;
        }
      }
    }
  }

  let coverUrl: string | null = null;
  const imageLinks = volumeInfo.imageLinks as Record<string, string> | undefined;
  if (imageLinks) {
    const rawUrl =
      imageLinks.extraLarge ||
      imageLinks.large ||
      imageLinks.medium ||
      imageLinks.small ||
      imageLinks.thumbnail ||
      imageLinks.smallThumbnail ||
      null;

    if (rawUrl) {
      coverUrl = rawUrl.replace(/^http:/i, 'https:');
    }
  }

  let publicationYear: number | null = null;
  const publishedDate = typeof volumeInfo.publishedDate === 'string' ? volumeInfo.publishedDate : null;
  if (publishedDate) {
    const yearMatch = publishedDate.match(/\b(1\d\d\d|20\d\d)\b/);
    if (yearMatch) publicationYear = parseInt(yearMatch[1], 10);
  }

  const matchReasons: string[] = ['Source: Google Books API'];
  let confidence: BookCandidateConfidence = 'medium';

  if (searchIsbn) {
    const normSearch = normalizeIsbn(searchIsbn);
    if (
      (normSearch.canonicalIsbn13 && normSearch.canonicalIsbn13 === isbn13) ||
      (normSearch.isbn10 && normSearch.isbn10 === isbn10)
    ) {
      confidence = 'high';
      matchReasons.push('Exact ISBN-13 match');
    }
  } else if (title && authors.length > 0 && coverUrl) {
    confidence = 'high';
    matchReasons.push('Complete metadata & cover image');
  }

  return {
    provider: 'google_books',
    providerId: String(item.id || crypto.randomUUID()),
    title,
    subtitle: typeof volumeInfo.subtitle === 'string' ? volumeInfo.subtitle.trim() : null,
    authors,
    publisher: typeof volumeInfo.publisher === 'string' ? volumeInfo.publisher.trim() : null,
    publicationYear,
    publishedDate,
    isbn10,
    isbn13,
    description: sanitizeDescription(volumeInfo.description as string | undefined),
    coverUrl,
    language: typeof volumeInfo.language === 'string' ? volumeInfo.language.toLowerCase() : null,
    editionKey: null,
    sourceUrl: typeof volumeInfo.infoLink === 'string' ? volumeInfo.infoLink : null,
    confidence,
    matchReasons,
  };
}

/**
 * Normalizes an Open Library doc into a BookCandidate
 */
export function normalizeOpenLibraryBook(doc: Record<string, unknown>, searchIsbn?: string): BookCandidate | null {
  if (!doc || typeof doc !== 'object' || !doc.title) return null;

  const title = String(doc.title).trim();

  const rawAuthors = Array.isArray(doc.author_name) ? doc.author_name.map(String) : [];
  const authors = rawAuthors.map((a) => a.trim()).filter(Boolean);

  let isbn10: string | null = null;
  let isbn13: string | null = null;

  if (Array.isArray(doc.isbn)) {
    for (const raw of doc.isbn as string[]) {
      const norm = normalizeIsbn(raw);
      if (norm.isValid) {
        if (norm.canonicalIsbn13 && !isbn13) isbn13 = norm.canonicalIsbn13;
        if (norm.isbn10 && !isbn10) isbn10 = norm.isbn10;
      }
    }
  }

  let coverUrl: string | null = null;
  if (typeof doc.cover_i === 'number') {
    coverUrl = `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
  } else if (Array.isArray(doc.cover_edition_key) && doc.cover_edition_key.length > 0) {
    coverUrl = `https://covers.openlibrary.org/b/olid/${doc.cover_edition_key[0]}-L.jpg`;
  }

  let publicationYear: number | null = typeof doc.first_publish_year === 'number' ? doc.first_publish_year : null;
  if (!publicationYear && Array.isArray(doc.publish_year) && doc.publish_year.length > 0) {
    publicationYear = Number(doc.publish_year[0]) || null;
  }

  const publisher = Array.isArray(doc.publisher) && doc.publisher.length > 0 ? String(doc.publisher[0]).trim() : null;
  const language = Array.isArray(doc.language) && doc.language.length > 0 ? String(doc.language[0]).toLowerCase() : null;

  const matchReasons: string[] = ['Source: Open Library Catalog'];
  let confidence: BookCandidateConfidence = 'medium';

  if (searchIsbn) {
    const normSearch = normalizeIsbn(searchIsbn);
    if (
      (normSearch.canonicalIsbn13 && normSearch.canonicalIsbn13 === isbn13) ||
      (normSearch.isbn10 && normSearch.isbn10 === isbn10)
    ) {
      confidence = 'high';
      matchReasons.push('Exact ISBN match in Open Library');
    }
  }

  const workKey = typeof doc.key === 'string' ? doc.key.replace(/^\/works\//, '') : crypto.randomUUID();

  return {
    provider: 'open_library',
    providerId: workKey,
    title,
    subtitle: null,
    authors,
    publisher,
    publicationYear,
    publishedDate: publicationYear ? String(publicationYear) : null,
    isbn10,
    isbn13,
    description: null,
    coverUrl,
    language,
    editionKey: Array.isArray(doc.cover_edition_key) ? String(doc.cover_edition_key[0] || '') : null,
    sourceUrl: typeof doc.key === 'string' ? `https://openlibrary.org${doc.key}` : null,
    confidence,
    matchReasons,
  };
}

/**
 * Deduplicates and ranks candidates by confidence, cover availability, and completeness
 */
export function rankAndDeduplicateCandidates(candidates: BookCandidate[]): BookCandidate[] {
  const map = new Map<string, BookCandidate>();

  for (const item of candidates) {
    const key = item.isbn13 || item.isbn10 || `${item.title.toLowerCase()}::${(item.authors[0] || '').toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, item);
    } else {
      const existing = map.get(key)!;
      if (item.confidence === 'high' && existing.confidence !== 'high') {
        map.set(key, item);
      } else if (item.coverUrl && !existing.coverUrl) {
        map.set(key, item);
      }
    }
  }

  const result = Array.from(map.values());

  const confidenceScore = { high: 3, medium: 2, low: 1 };
  result.sort((a, b) => {
    const scoreA = confidenceScore[a.confidence] + (a.coverUrl ? 1 : 0);
    const scoreB = confidenceScore[b.confidence] + (b.coverUrl ? 1 : 0);
    return scoreB - scoreA;
  });

  return result;
}
