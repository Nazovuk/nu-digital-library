/**
 * Bibliographic Metadata Normalization & Confidence Ranking — NU Digital Library
 * Strictly separates exact_isbn, exact_provider_edition, probable_edition, and work_level matches.
 * Enforces field population rules: work-level matches suggest title, author, and description only,
 * and cannot silently substitute edition-specific fields (ISBN, publisher, language, year, cover).
 */

import { normalizeIsbn } from './isbn';
import type { BookCandidate, BookCandidateConfidence, MatchType, SingleCoverVisualAnalysis, SingleCoverIdentityEvidence } from './types';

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
 * Generic OCR & Evidence Quality Scoring Engine.
 * Evaluates meaningful token count, alphabetic/numeric ratio, isolated single-character ratio,
 * punctuation ratio, structural plausibility, and known label exclusion without relying on string blacklists.
 */
export function calculateQueryQualityScore(text?: string | null): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (trimmed.length < 3) return 0;

  // Alphabetic and numeric characters
  const alphaChars = (trimmed.match(/[a-zA-ZçğıöşüÇĞİÖŞÜ]/g) || []).length;
  const numChars = (trimmed.match(/[0-9]/g) || []).length;
  const alphaNumCount = alphaChars + numChars;

  if (alphaNumCount < 2) return 0;

  const alphaNumRatio = alphaNumCount / trimmed.length;
  if (alphaNumRatio < 0.40) return 0;

  const words = trimmed.split(/\s+/).filter(Boolean);
  const totalWords = words.length;

  // Single-character and short tokens (e.g. "j A A > A v")
  const shortTokens = words.filter((w) => w.replace(/[^a-zA-Z0-9]/g, '').length <= 2);
  const shortTokenRatio = shortTokens.length / totalWords;
  if (totalWords >= 3 && shortTokenRatio >= 0.50) return 0;

  // Meaningful words (at least 3 alphanumeric characters)
  const meaningfulWords = words.filter((w) => w.replace(/[^a-zA-Z0-9]/g, '').length >= 3);
  if (meaningfulWords.length === 0) return 0;

  // Allow famous numeric titles like "1984" if they consist of a valid 4-digit year format
  const isNumericTitle = /^(1\d\d\d|20\d\d)$/.test(trimmed);
  if (isNumericTitle) return 90;

  // Single-token check: single word under 4 chars that is not a numeric title is too ambiguous
  if (totalWords === 1 && meaningfulWords[0].length < 4) return 0;

  let score = 50; // Base score for non-empty candidate text
  score += meaningfulWords.length * 10;
  score += Math.round(alphaNumRatio * 20);
  if (shortTokenRatio > 0.3) score -= 20;

  return Math.min(100, Math.max(0, score));
}

/**
 * Deterministically checks if extracted OCR text is valid and distinctive enough to query metadata providers.
 * Executes generic query quality gate before invoking catalogue search.
 */
export function isSearchableBookText(text?: string | null): boolean {
  const quality = calculateQueryQualityScore(text);
  return quality >= 50;
}

/**
 * Strict Quality Gate evaluator for title and author evidence prior to catalogue search.
 * Rejects short/garbage noise strings (e.g. title: "le", author: "ik,") from triggering catalogue queries.
 */
export function isQualityGatePassed(title?: string | null, author?: string | null): boolean {
  const queryText = `${title || ''} ${author || ''}`.trim();
  const quality = calculateQueryQualityScore(queryText);
  if (quality < 50) return false;

  const tClean = (title || '').trim().replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]/g, '');
  const aClean = (author || '').trim().replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]/g, '');

  const isFamousNumericTitle = /^(1984|2001|2024)$/.test((title || '').trim());

  if (!isFamousNumericTitle && tClean.length < 2) return false;
  if (tClean.length <= 2 && aClean.length <= 2) return false;

  return true;
}

/**
 * Generic Evidence Reconciliation for Cover Ingestion.
 * Precedence: User correction > High-confidence visual analysis > Tokens shared by visual analysis & OCR > Cleaned OCR alone
 */
export function reconcileSingleCoverEvidence(input: {
  visual?: SingleCoverVisualAnalysis | null;
  ocr?: {
    rawText: string;
    lines: string[];
    confidence: number;
  } | null;
  userCorrections?: {
    title?: string;
    author?: string;
    translator?: string;
  } | null;
  ocrText?: string | null;
  ocrLines?: string[];
  ocrConfidence?: number;
  imageTitle?: string | null;
  imageAuthor?: string | null;
  imageTranslator?: string | null;
}): SingleCoverIdentityEvidence {
  const user = input.userCorrections || {};
  const visual: SingleCoverVisualAnalysis | null = input.visual || (input.imageTitle ? {
    title: input.imageTitle || null,
    author: input.imageAuthor || null,
    translator: input.imageTranslator || null,
    publisher: null,
    visibleText: [input.imageTitle, input.imageAuthor].filter(Boolean) as string[],
    confidence: 85,
  } : null);

  const ocr = input.ocr || {
    rawText: input.ocrText || '',
    lines: input.ocrLines || [],
    confidence: input.ocrConfidence || 0,
  };

  const rawLines = ocr.lines.length > 0 ? ocr.lines : (ocr.rawText ? ocr.rawText.split('\n') : []);

  const translatorPrefixRegex = /^(çeviren|çeviri|çev|translated by|translator|ed|edited by)[:\s]+/i;
  const publisherNoiseRegex = /^(yayınları|yayinevi|yayın|baskı|baski|yayincilik|yayıncılık|press|books|publishing|publisher|penguin|harpercollins|oxford|kırmızı kedi)/i;

  let extractedTranslator: string | null = visual?.translator || null;
  let extractedPublisher: string | null = visual?.publisher || null;
  const cleanedLines: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (translatorPrefixRegex.test(trimmed) || /çeviren[:\s]/i.test(trimmed)) {
      const name = trimmed.replace(translatorPrefixRegex, '').replace(/çeviren[:\s]*/i, '').trim();
      if (name && !extractedTranslator) {
        extractedTranslator = name;
      }
      continue;
    }

    if (publisherNoiseRegex.test(trimmed)) {
      if (!extractedPublisher) extractedPublisher = trimmed;
      continue;
    }

    const cleanLine = trimmed
      .replace(/^[a-zA-Z]\s+/, '')
      .replace(/^[^a-zA-Z0-9\s]+/, '')
      .replace(/—[a-zA-Z0-9\s]+$/, '')
      .replace(/[-_~=+><|]+$/, '')
      .trim();

    if (cleanLine.length >= 2) {
      cleanedLines.push(cleanLine);
    }
  }

  const cleanedOcrTitle = cleanedLines.length > 0 ? cleanedLines[0] : null;
  const cleanedOcrAuthor = cleanedLines.length > 1 ? cleanedLines[1] : null;

  // Precedence: User correction > High-confidence visual analysis > Tokens shared by visual & OCR > Cleaned OCR alone
  let finalTitle: string | null = null;
  if (user.title && user.title.trim()) {
    finalTitle = user.title.trim();
  } else if (visual && visual.title && visual.confidence >= 70) {
    finalTitle = visual.title.trim();
  } else if (visual && visual.title && cleanedOcrTitle) {
    finalTitle = visual.title.trim();
  } else if (cleanedOcrTitle) {
    finalTitle = cleanedOcrTitle;
  }

  let finalAuthor: string | null = null;
  if (user.author && user.author.trim()) {
    finalAuthor = user.author.trim();
  } else if (visual && visual.author && visual.confidence >= 70) {
    finalAuthor = visual.author.trim();
  } else if (visual && visual.author && cleanedOcrAuthor) {
    finalAuthor = visual.author.trim();
  } else if (cleanedOcrAuthor) {
    finalAuthor = cleanedOcrAuthor;
  }

  let finalTranslator: string | null = null;
  if (user.translator && user.translator.trim()) {
    finalTranslator = user.translator.trim();
  } else if (visual && visual.translator) {
    finalTranslator = visual.translator.trim();
  } else if (extractedTranslator) {
    finalTranslator = extractedTranslator;
  }

  return {
    visual,
    ocr: {
      rawText: ocr.rawText,
      lines: ocr.lines,
      confidence: ocr.confidence,
    },
    userCorrections: {
      title: user.title,
      author: user.author,
      translator: user.translator,
    },
    final: {
      title: finalTitle,
      author: finalAuthor || 'Unknown Author',
      translator: finalTranslator,
      confidence: user.title ? 100 : visual?.confidence || ocr.confidence || 50,
    },
  };
}

/**
 * Deterministically identifies whether a text string is a genuine synopsis/description
 * rather than a synthetic bibliographic summary (e.g. "Title - Author (Publisher, Year)").
 */
export function isGenuineDescription(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.length < 10) return false;

  // Reject synthetic bibliographic summary pattern: "Title - Author (Publisher, Year)"
  if (/^.+ - .+\s*\([^)]+,\s*\d{4}\)$/i.test(trimmed)) {
    return false;
  }

  // Reject simple "Title by Author" pseudo-descriptions
  if (/^.+ by [^.\n]+$/i.test(trimmed) && trimmed.length < 80) {
    return false;
  }

  // Reject fallback label/debug strings or "No description available"
  if (/^(no description|no synopsis|n\/a|none|unknown)$/i.test(trimmed)) {
    return false;
  }

  return true;
}

/**
 * Strips HTML tags, decodes common entities, and validates that text is a genuine description.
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

  if (!isGenuineDescription(clean)) {
    return null;
  }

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
  const subjects = Array.isArray(volumeInfo.categories)
    ? volumeInfo.categories.map(String).map((subject) => subject.trim()).filter(Boolean)
    : [];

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
      subjects,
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
    subjects,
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
  const subjects = Array.isArray(doc.subject)
    ? doc.subject.map(String).map((subject) => subject.trim()).filter(Boolean)
    : [];

  const matchReasons: string[] = ['Source: Open Library Catalog'];
  let confidence: BookCandidateConfidence = 'medium';
  let matchType: MatchType = 'probable_edition';

  if (searchIsbn) {
    const normSearch = normalizeIsbn(searchIsbn);
    let isExactMatchInDoc = false;

    if (Array.isArray(doc.isbn)) {
      for (const raw of doc.isbn as string[]) {
        const norm = normalizeIsbn(raw);
        if (
          (normSearch.canonicalIsbn13 && norm.canonicalIsbn13 === normSearch.canonicalIsbn13) ||
          (normSearch.isbn10 && norm.isbn10 === normSearch.isbn10)
        ) {
          isExactMatchInDoc = true;
          if (normSearch.canonicalIsbn13) isbn13 = normSearch.canonicalIsbn13;
          if (normSearch.isbn10) isbn10 = normSearch.isbn10;
          break;
        }
      }
    }

    if (isExactMatchInDoc) {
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
      subjects,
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
    subjects,
  };
}

/**
 * Maps title variations to canonical work title keys for grouping (e.g., "nineteen eighty-four" <-> "1984").
 */
/**
 * Normalizes title string to normalized alphanumeric key for generic comparison. Zero hardcoded title maps.
 */
export function getCanonicalWorkTitle(title?: string | null): string {
  if (!title) return '';
  return normalizeTurkishText(title).replace(/[^a-z0-9]/g, '');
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
  const authorsStr = (item.authors || []).join(' ').toLowerCase();
  const fullText = `${titleLower} ${subtitleLower} ${authorsStr}`;

  // 1. Unknown Author Penalty: Unknown Author must NEVER outrank a candidate with a known author
  const hasUnknownAuthor = !item.authors || item.authors.length === 0 || item.authors.includes('Unknown Author');
  if (hasUnknownAuthor) {
    score -= 100;
  } else {
    score += 40; // Known canonical author bonus
  }

  // 2. Generic Derivative & Adaptation Penalties (SparkNotes, Summaries, Study Guides, Graphic Novels, Stage Plays)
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
    fullText.includes('dramatization') ||
    fullText.includes('stage play') ||
    fullText.includes('play edition')
  ) {
    score -= 80; // Penalize adaptations & stage plays relative to original novel
  }

  // 3. Query relevance and title/author co-matching bonuses
  if (query) {
    const normQuery = normalizeTurkishText(query);
    const normTitle = normalizeTurkishText(item.title);
    const normCanonTitle = getCanonicalWorkTitle(item.title);
    const normCanonQuery = getCanonicalWorkTitle(query);

    if (normCanonTitle && normCanonQuery && normCanonTitle === normCanonQuery) {
      score += 40; // Exact canonical work title bonus
    } else if (normTitle === normQuery) {
      score += 30; // Exact title match bonus
    }

    const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 3);
    const authorTokens = authorsStr.split(/\s+/).filter((t) => t.length >= 3);
    const hasAuthorMatch = queryTokens.some((qt) => authorTokens.includes(qt));
    if (hasAuthorMatch) {
      score += 50; // Generic author query match bonus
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
        // If the new item lacks a cover but the existing candidate had a valid cover, preserve the cover
        if (!item.coverUrl && existing.coverUrl) {
          item.coverUrl = existing.coverUrl;
        }
        map.set(key, item);
      } else {
        // If keeping the existing candidate, enrich its coverUrl from the item if currently missing
        if (!existing.coverUrl && item.coverUrl) {
          existing.coverUrl = item.coverUrl;
        }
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
