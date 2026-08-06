/**
 * Bibliographic Metadata Normalization & Confidence Ranking — NU Digital Library
 * Strictly separates exact_isbn, exact_provider_edition, probable_edition, and work_level matches.
 * Enforces field population rules: work-level matches suggest title, author, and description only,
 * and cannot silently substitute edition-specific fields (ISBN, publisher, language, year, cover).
 */

import { normalizeIsbn } from './isbn';
import type { BookCandidate, BookCandidateConfidence, MatchType } from './types';

/**
 * Normalizes Turkish diacritics and special characters for search recall matching while preserving display values.
 */
export function normalizeTurkishText(text?: string | null): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/â|â/g, 'a')
    .replace(/î|î/g, 'i')
    .replace(/û|û/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/i̇/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .trim();
}

/**
 * Deterministically checks if extracted OCR text is valid and distinctive enough to query metadata providers.
 * Filters out noise, symbols, single-character tokens, and fragments like [<3, oo, Cd, II.
 */
export function isSearchableBookText(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();

  // 1. Length check: Useful book titles are at least 3 characters
  if (trimmed.length < 3) return false;

  // 2. Explicit garbage / noise fragments
  const noiseFragments = ['[<3', 'oo', 'cd', 'ii', '|:', '—{', '<3', '..', '++', '==', '--', '//', '\\\\'];
  const lower = trimmed.toLowerCase();
  if (noiseFragments.includes(lower)) return false;

  // 3. Alphabetic character count and ratio
  const alphaChars = trimmed.match(/[a-zA-ZçğıöşüÇĞİÖŞÜ]/g) || [];
  if (alphaChars.length < 2) return false;

  const alphaRatio = alphaChars.length / trimmed.length;
  if (alphaRatio < 0.40) return false;

  // 4. Must contain at least one meaningful word (3+ alphabetic letters)
  const words = trimmed
    .split(/\s+/)
    .filter((w) => (w.match(/[a-zA-ZçğıöşüÇĞİÖŞÜ]/g) || []).length >= 3);

  if (words.length === 0) return false;

  return true;
}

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
 * Normalizes a Google Books volume item into a BookCandidate with strict match classification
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

  const publisher = typeof volumeInfo.publisher === 'string' ? volumeInfo.publisher.trim() : null;
  const language = typeof volumeInfo.language === 'string' ? volumeInfo.language.toLowerCase() : null;

  const matchReasons: string[] = ['Source: Google Books API'];
  let confidence: BookCandidateConfidence = 'medium';
  let matchType: MatchType = 'probable_edition';

  if (searchIsbn) {
    const normSearch = normalizeIsbn(searchIsbn);
    if (
      (normSearch.canonicalIsbn13 && normSearch.canonicalIsbn13 === isbn13) ||
      (normSearch.isbn10 && normSearch.isbn10 === isbn10)
    ) {
      confidence = 'high';
      matchType = 'exact_isbn';
      matchReasons.push('Exact ISBN match');
    } else {
      confidence = 'low';
      matchType = 'work_level';
      matchReasons.push('Work-level title/author match (edition/ISBN differs)');
    }
  } else if (title && authors.length > 0 && coverUrl && (isbn13 || isbn10)) {
    confidence = 'high';
    matchType = 'exact_provider_edition';
    matchReasons.push('Complete edition metadata & cover image');
  }

  // Enforcement: Work-level matches suggest title, author, description only.
  // Must NOT silently substitute edition-specific fields (ISBN, publisher, language, year, cover).
  if (matchType === 'work_level') {
    return {
      provider: 'google_books',
      providerId: String(item.id || crypto.randomUUID()),
      title,
      subtitle: typeof volumeInfo.subtitle === 'string' ? volumeInfo.subtitle.trim() : null,
      authors: authors.length > 0 ? authors : ['Unknown Author'],
      publisher: null,
      publicationYear: null,
      publishedDate: null,
      isbn10: null,
      isbn13: searchIsbn ? (normalizeIsbn(searchIsbn).canonicalIsbn13 || null) : null,
      description: sanitizeDescription(volumeInfo.description as string | undefined),
      coverUrl: null, // Work-level match MUST NOT populate another edition's cover
      language: null,
      editionKey: null,
      sourceUrl: typeof volumeInfo.infoLink === 'string' ? volumeInfo.infoLink : null,
      confidence: 'low',
      matchType: 'work_level',
      matchReasons,
    };
  }

  return {
    provider: 'google_books',
    providerId: String(item.id || crypto.randomUUID()),
    title,
    subtitle: typeof volumeInfo.subtitle === 'string' ? volumeInfo.subtitle.trim() : null,
    authors: authors.length > 0 ? authors : ['Unknown Author'],
    publisher,
    publicationYear,
    publishedDate,
    isbn10,
    isbn13,
    description: sanitizeDescription(volumeInfo.description as string | undefined),
    coverUrl,
    language,
    editionKey: null,
    sourceUrl: typeof volumeInfo.infoLink === 'string' ? volumeInfo.infoLink : null,
    confidence,
    matchType,
    matchReasons,
  };
}

/**
 * Normalizes an Open Library doc into a BookCandidate with strict match classification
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
  let matchType: MatchType = 'probable_edition';

  if (searchIsbn) {
    const normSearch = normalizeIsbn(searchIsbn);
    if (
      (normSearch.canonicalIsbn13 && normSearch.canonicalIsbn13 === isbn13) ||
      (normSearch.isbn10 && normSearch.isbn10 === isbn10)
    ) {
      confidence = 'high';
      matchType = 'exact_isbn';
      matchReasons.push('Exact ISBN match in Open Library');
    } else {
      confidence = 'low';
      matchType = 'work_level';
      matchReasons.push('Work-level title/author match (edition/ISBN differs)');
    }
  }

  const workKey = typeof doc.key === 'string' ? doc.key.replace(/^\/works\//, '') : crypto.randomUUID();

  // Enforcement: Work-level matches suggest title, author, description only.
  // Must NOT silently substitute edition-specific fields (ISBN, publisher, language, year, cover).
  if (matchType === 'work_level') {
    return {
      provider: 'open_library',
      providerId: workKey,
      title,
      subtitle: null,
      authors: authors.length > 0 ? authors : ['Unknown Author'],
      publisher: null,
      publicationYear: null,
      publishedDate: null,
      isbn10: null,
      isbn13: searchIsbn ? (normalizeIsbn(searchIsbn).canonicalIsbn13 || null) : null,
      description: null,
      coverUrl: null, // Work-level match MUST NOT populate another edition's cover
      language: null,
      editionKey: null,
      sourceUrl: typeof doc.key === 'string' ? `https://openlibrary.org${doc.key}` : null,
      confidence: 'low',
      matchType: 'work_level',
      matchReasons,
    };
  }

  return {
    provider: 'open_library',
    providerId: workKey,
    title,
    subtitle: null,
    authors: authors.length > 0 ? authors : ['Unknown Author'],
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
    matchType,
    matchReasons,
  };
}

/**
 * Deduplicates and ranks candidates by matchType priority:
 * 1. exact_isbn
        * 2. exact_provider_edition
 * 3. probable_edition
 * 4. work_level
 * 5. manual
 */
export function calculateCandidateRankScore(item: BookCandidate, query?: string): number {
  const matchTypePriority: Record<MatchType, number> = {
    exact_isbn: 100,
    exact_provider_edition: 80,
    probable_edition: 60,
    work_level: 40,
    manual: 20,
  };

  let score = matchTypePriority[item.matchType] || 20;

  if (item.coverUrl) score += 5;

  const titleLower = (item.title || '').toLowerCase();
  const subtitleLower = (item.subtitle || '').toLowerCase();
  const fullText = `${titleLower} ${subtitleLower}`;

  // Derivative penalties (SparkNotes, Summaries, Study Guides, Graphic Novels, Adaptations)
  if (
    fullText.includes('sparknotes') ||
    fullText.includes('cliffsnotes') ||
    fullText.includes('study guide') ||
    fullText.includes('summary of') ||
    fullText.includes('book notes') ||
    fullText.includes('analysis of') ||
    fullText.includes('companion to')
  ) {
    score -= 150; // Massively penalize study guides / summaries
  } else if (
    fullText.includes('graphic novel') ||
    fullText.includes('adaptation') ||
    fullText.includes('dramatization')
  ) {
    score -= 80; // Penalize adaptations relative to original novel
  }

  if (query) {
    const normQuery = normalizeTurkishText(query);
    const normTitle = normalizeTurkishText(item.title);
    if (normTitle === normQuery) {
      score += 30; // Exact title match bonus
    }
  }

  return score;
}

/**
 * Deduplicates and ranks candidates using weighted derivative-aware candidate scoring.
 */
export function rankAndDeduplicateCandidates(candidates: BookCandidate[], query?: string): BookCandidate[] {
  const map = new Map<string, BookCandidate>();

  for (const item of candidates) {
    const key = item.isbn13 || item.isbn10 || `${normalizeTurkishText(item.title)}::${normalizeTurkishText(item.authors[0] || '')}`;

    if (!map.has(key)) {
      map.set(key, item);
    } else {
      const existing = map.get(key)!;
      const existingScore = calculateCandidateRankScore(existing, query);
      const itemScore = calculateCandidateRankScore(item, query);

      if (itemScore > existingScore) {
        map.set(key, item);
      }
    }
  }

  const result = Array.from(map.values());

  result.sort((a, b) => {
    const scoreA = calculateCandidateRankScore(a, query);
    const scoreB = calculateCandidateRankScore(b, query);
    return scoreB - scoreA;
  });

  return result;
}
