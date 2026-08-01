/**
 * Shared Normalization Functions — NU Digital Library
 * Implements Unicode normalization, Turkish diacritic stripping, punctuation removal,
 * author name canonicalization, and ISBN-10 to ISBN-13 canonical conversion.
 */

/**
 * Normalizes title text for matching across languages, diacritics, and formatting.
 * Matches SQL `public.normalize_title_text(text)`.
 */
export function normalizeTitleText(text: string | null | undefined): string {
  if (!text) return '';

  let str = text.trim();
  if (!str) return '';

  // 1. Strip subtitle after common separators for primary title comparison if present
  // e.g. "Thinking, Fast and Slow: Two Systems" -> "Thinking, Fast and Slow"
  const subtitleIndex = str.search(/[:\-\—\–\|]/);
  if (subtitleIndex > 0) {
    str = str.slice(0, subtitleIndex);
  }

  // 2. Turkish dotted/dotless I explicit handling before lowercase
  str = str.replace(/İ/g, 'i').replace(/I/g, 'ı');

  // 3. Lowercase
  str = str.toLowerCase();

  // 4. Strip diacritical marks (Turkish & European)
  str = str
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[üÜ]/g, 'u')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // 5. Remove punctuation, apostrophes, quotes, and non-alphanumeric chars except space
  str = str.replace(/[^a-z0-9\s]/g, ' ');

  // 6. Collapse multiple whitespaces and trim
  return str.replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes author name for matching across initials, Turkish characters, and spacing variants.
 * Matches SQL `public.normalize_author_name(text)`.
 */
export function normalizeAuthorName(name: string | null | undefined): string {
  if (!name) return '';

  let str = name.trim();
  if (!str) return '';

  // Turkish dotted/dotless I explicit handling
  str = str.replace(/İ/g, 'i').replace(/I/g, 'ı');

  // Lowercase
  str = str.toLowerCase();

  // Strip diacritical marks
  str = str
    .replace(/[çÇ]/g, 'c')
    .replace(/[ğĞ]/g, 'g')
    .replace(/[ıİ]/g, 'i')
    .replace(/[öÖ]/g, 'o')
    .replace(/[şŞ]/g, 's')
    .replace(/[üÜ]/g, 'u')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Remove dots from initials e.g. "J.K. Rowling" -> "j k rowling"
  str = str.replace(/\./g, ' ');

  // Remove non-alphanumeric chars except space
  str = str.replace(/[^a-z0-9\s]/g, ' ');

  // Collapse multiple whitespaces and trim
  return str.replace(/\s+/g, ' ').trim();
}

/**
 * Cleans an ISBN string by stripping hyphens, spaces, and non-alphanumeric characters.
 */
export function cleanIsbn(isbn: string | null | undefined): string | null {
  if (!isbn) return null;
  const cleaned = isbn.replace(/[^0-9Xx]/g, '').toUpperCase();
  if (!cleaned) return null;
  return cleaned;
}

/**
 * Converts a 10-digit ISBN-10 to a canonical 13-digit ISBN-13.
 * Returns null if the input is not a valid 10-digit ISBN.
 */
export function isbn10ToIsbn13(isbn10: string): string | null {
  const cleaned = cleanIsbn(isbn10);
  if (!cleaned || cleaned.length !== 10) return null;

  const raw9 = '978' + cleaned.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(raw9[i]!, 10);
    if (isNaN(digit)) return null;
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return raw9 + checkDigit.toString();
}

/**
 * Returns the canonical ISBN-13 identity for any ISBN-10 or ISBN-13.
 */
export function getCanonicalIsbn13(isbn: string | null | undefined): string | null {
  const cleaned = cleanIsbn(isbn);
  if (!cleaned) return null;

  if (cleaned.length === 13) {
    return cleaned;
  }
  if (cleaned.length === 10) {
    return isbn10ToIsbn13(cleaned);
  }
  return null;
}
