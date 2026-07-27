/**
 * Centralized, conservative book title normalization policy.
 *
 * Rules:
 * 1. Preserves established brand names (e.g., iPhone, eBay).
 * 2. Applies trusted English title fixes (e.g., "Enlightenment now" -> "Enlightenment Now").
 * 3. Minimum rule: Ensures the first alphabetic character is capitalized using locale-aware casing.
 * 4. Preserves numbers, lead punctuation, quotes, ALL CAPS, and mixed casing.
 * 5. Idempotent: repeated calls produce identical output.
 */

const KNOWN_PRESERVED_BRANDS = new Set(['iphone', 'ebay', 'ebook', 'ipad', 'ipod']);

const KNOWN_TITLE_CORRECTIONS: Record<string, string> = {
  'enlightenment now': 'Enlightenment Now',
};

export function normalizeBookTitle(title: string | null | undefined, locale: string = 'en'): string {
  if (!title) return '';

  const trimmed = title.trim();
  if (!trimmed) return '';

  // Check known brand exceptions (e.g., iPhone, eBay for Business)
  const firstWord = trimmed.split(/\s+/)[0];
  if (KNOWN_PRESERVED_BRANDS.has(firstWord.toLowerCase())) {
    return trimmed;
  }

  const lowerTrimmed = trimmed.toLowerCase();

  // Check known title corrections (e.g. Enlightenment now -> Enlightenment Now)
  const cleanKey = lowerTrimmed
    .replace(/^[^a-z0-9]+/, '')
    .replace(/^\d+\s*/, '')
    .replace(/[^a-z0-9]+$/, '')
    .trim();
  if (KNOWN_TITLE_CORRECTIONS[cleanKey]) {
    const corrected = KNOWN_TITLE_CORRECTIONS[cleanKey];
    // Reconstruct with original prefix and suffix
    const match = trimmed.match(/^([^a-zA-Z0-9]*\d*\s*)([a-zA-Z\s]+)(.*)$/);
    if (match) {
      const prefix = match[1];
      const suffix = match[3];
      return `${prefix}${corrected}${suffix}`;
    }
    return corrected;
  }

  // Handle leading quotes/punctuation before first alphabetic character
  const match = trimmed.match(/^([^a-zA-Z\u00C0-\u024F\u0130\u0131]*)([a-zA-Z\u00C0-\u024F\u0130\u0131])(.*)$/);
  if (!match) {
    // No alphabetic character found (e.g., numbers or symbols only)
    return trimmed;
  }

  const [, prefix, firstAlpha, rest] = match;

  // Check if first alphabetic character is lowercase
  const isTurkish = locale.toLowerCase().startsWith('tr');
  const upperFirstAlpha = isTurkish
    ? firstAlpha.toLocaleUpperCase('tr-TR')
    : firstAlpha.toLocaleUpperCase('en-US');

  // If first alpha was already uppercase, return trimmed as is
  if (firstAlpha === upperFirstAlpha) {
    return trimmed;
  }

  return `${prefix}${upperFirstAlpha}${rest}`;
}

/**
 * Normalizes strings for case-insensitive, Turkish-diacritic tolerant search matching.
 * Preserves original display strings while ensuring queries like "icimizdeki seytan"
 * match "İçimizdeki Şeytan".
 */
export function normalizeForSearch(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/İ/g, 'i')
    .replace(/Ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/Ş/g, 's')
    .replace(/Ö/g, 'o')
    .replace(/Ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
