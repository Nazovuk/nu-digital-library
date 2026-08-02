/**
 * Bookshelf Candidate Scoring & Duplicate Detection — NU Digital Library
 * Enforces match scoring (0–100), author conflict penalties, and duplicate detection
 * across existing user library entries and same-session spines.
 */

import { normalizeTurkishText, isSearchableBookText } from '../books/normalization';
import type { BookCandidate } from '../books/types';

const COMMON_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'to', 'for', 'with', 'by',
  'bir', 've', 'ile', 'de', 'da', 'bu', 'su', 'her', 'i', 'ii', 'iii', 'iv', 'v'
]);

/**
 * Calculates a match score (0–100) comparing OCR extracted title/author against a BookCandidate.
 * Rejects candidates if OCR text is unsearchable or lacks meaningful title overlap.
 */
export function scoreCandidate(
  detectedTitle: string,
  detectedAuthor: string,
  candidate: BookCandidate
): number {
  if (!detectedTitle.trim()) return 0;
  if (!isSearchableBookText(detectedTitle) && candidate.matchType !== 'exact_isbn') {
    return 0;
  }

  const normDetTitle = normalizeTurkishText(detectedTitle);
  const normCandTitle = normalizeTurkishText(candidate.title);

  const normDetAuthor = normalizeTurkishText(detectedAuthor);
  const normCandAuthor = candidate.authors.map(normalizeTurkishText).join(' ');

  // Extract significant words (length >= 3, not stopwords, stripped of punctuation)
  const detWords = normDetTitle
    .replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
  const candWords = normCandTitle
    .replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));

  const matchingWords = detWords.filter((w) => candWords.includes(w));

  // If no significant words match and it's not an exact ISBN match, reject candidate!
  if (matchingWords.length === 0 && candidate.matchType !== 'exact_isbn') {
    return 0;
  }

  let titleScore = 0;
  if (normCandTitle === normDetTitle) {
    titleScore = 65;
  } else if (normCandTitle.includes(normDetTitle) || normDetTitle.includes(normCandTitle)) {
    titleScore = 50;
  } else if (detWords.length > 0) {
    titleScore = Math.round((matchingWords.length / detWords.length) * 45);
  }

  // Length mismatch penalty (only if primary title words don't match completely)
  const isPrimaryTitleMatch = detWords.length > 0 && detWords.every((w) => candWords.includes(w));
  if (!isPrimaryTitleMatch && (normCandTitle.length > 3.5 * normDetTitle.length || normDetTitle.length > 3.5 * normCandTitle.length)) {
    titleScore = Math.max(0, titleScore - 25);
  }

  // Short generic string penalty (< 6 chars), except numbers/classics like 1984
  if (normDetTitle.length < 6 && !/^\d+$/.test(normDetTitle) && !normCandTitle.includes(normDetTitle)) {
    titleScore = Math.max(0, titleScore - 25);
  }

  let authorScore = 0;
  if (normDetAuthor && normDetAuthor.length >= 3) {
    const detAuthWords = normDetAuthor
      .replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
    const candAuthWords = normCandAuthor
      .replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
    const authMatches = detAuthWords.filter((w) => candAuthWords.includes(w));

    if (normCandAuthor.includes(normDetAuthor) || normDetAuthor.includes(normCandAuthor)) {
      authorScore = 30;
    } else if (authMatches.length > 0) {
      authorScore = 20;
    } else if (detAuthWords.length > 0) {
      // Author conflict! Penalize score severely.
      titleScore = Math.max(0, titleScore - 40);
    }
  }

  // Bonus for exact_isbn or exact_internal match types
  let bonus = 0;
  if (candidate.matchType === 'exact_isbn') bonus += 25;
  if (candidate.provider === 'internal_catalog') bonus += 15;

  return Math.min(100, Math.max(0, titleScore + authorScore + bonus));
}

/**
 * Checks for duplicates against user's existing library entries and same-session spines.
 */
export function checkSpineDuplicates(
  spineTitle: string,
  spineAuthor: string,
  spineIsbn: string | null | undefined,
  existingUserLibrary: { title: string; authors: string[]; isbn: string | null; id: string }[],
  sessionOtherSpines: { id: string; title: string; author: string; isbn: string | null }[]
): { isDuplicate: boolean; warning: string | null; existingEntryId: string | null } {
  const normTitle = normalizeTurkishText(spineTitle);
  const normAuthor = normalizeTurkishText(spineAuthor);

  // 1. Check against user's existing library
  for (const entry of existingUserLibrary) {
    if (spineIsbn && entry.isbn && spineIsbn === entry.isbn) {
      return {
        isDuplicate: true,
        warning: `Already in your library (Matching ISBN ${spineIsbn})`,
        existingEntryId: entry.id,
      };
    }
    const entryTitle = normalizeTurkishText(entry.title);
    const entryAuth = entry.authors.map(normalizeTurkishText).join(' ');
    if (entryTitle === normTitle && (normAuthor === '' || entryAuth.includes(normAuthor))) {
      return {
        isDuplicate: true,
        warning: `Already in your library ("${entry.title}")`,
        existingEntryId: entry.id,
      };
    }
  }

  // 2. Check against same-session other spines
  for (const other of sessionOtherSpines) {
    if (spineIsbn && other.isbn && spineIsbn === other.isbn) {
      return {
        isDuplicate: true,
        warning: `Duplicate in this scan session (Same ISBN ${spineIsbn})`,
        existingEntryId: null,
      };
    }
    const otherTitle = normalizeTurkishText(other.title);
    if (otherTitle.length > 3 && otherTitle === normTitle) {
      return {
        isDuplicate: true,
        warning: `Duplicate in this scan session ("${other.title}")`,
        existingEntryId: null,
      };
    }
  }

  return { isDuplicate: false, warning: null, existingEntryId: null };
}
