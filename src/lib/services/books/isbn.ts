/**
 * ISBN Normalization & Validation Utility — NU Digital Library
 */

/**
 * Remove hyphens, spaces, and normalize casing (uppercase terminal X for ISBN-10)
 */
export function cleanIsbn(raw: string): string {
  return raw.replace(/[-\s]/g, '').trim().toUpperCase();
}

/**
 * Validate ISBN-10 checksum (Modulo 11)
 */
export function isValidIsbn10(isbn10: string): boolean {
  const cleaned = cleanIsbn(isbn10);
  if (!/^\d{9}[\dX]$/.test(cleaned)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(cleaned[i], 10) * (10 - i);
  }
  const lastChar = cleaned[9];
  sum += lastChar === 'X' ? 10 : parseInt(lastChar, 10);

  return sum % 11 === 0;
}

/**
 * Validate ISBN-13 checksum (Modulo 10)
 */
export function isValidIsbn13(isbn13: string): boolean {
  const cleaned = cleanIsbn(isbn13);
  if (!/^\d{13}$/.test(cleaned)) return false;

  // Must start with 978 or 979 for books
  if (!cleaned.startsWith('978') && !cleaned.startsWith('979')) return false;

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(cleaned[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;

  return checkDigit === parseInt(cleaned[12], 10);
}

/**
 * Convert valid ISBN-10 to ISBN-13
 */
export function convertIsbn10To13(isbn10: string): string | null {
  if (!isValidIsbn10(isbn10)) return null;
  const cleaned = cleanIsbn(isbn10);
  const prefix = '978' + cleaned.substring(0, 9);

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(prefix[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;

  return prefix + checkDigit;
}

/**
 * Convert valid 978-prefix ISBN-13 to ISBN-10
 */
export function convertIsbn13To10(isbn13: string): string | null {
  if (!isValidIsbn13(isbn13)) return null;
  const cleaned = cleanIsbn(isbn13);
  if (!cleaned.startsWith('978')) return null;

  const core = cleaned.substring(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(core[i], 10) * (10 - i);
  }
  const remainder = (11 - (sum % 11)) % 11;
  const checkChar = remainder === 10 ? 'X' : String(remainder);

  const candidate10 = core + checkChar;
  return isValidIsbn10(candidate10) ? candidate10 : null;
}

export type NormalizedIsbnResult = {
  isValid: boolean;
  canonicalIsbn13: string | null;
  isbn10: string | null;
  error?: 'invalid_length' | 'invalid_checksum' | 'non_book_barcode' | 'empty';
};

/**
 * Main normalization function. Returns canonical ISBN-13, preserved ISBN-10, and error code if invalid.
 */
export function normalizeIsbn(raw: string | null | undefined): NormalizedIsbnResult {
  if (!raw || !raw.trim()) {
    return { isValid: false, canonicalIsbn13: null, isbn10: null, error: 'empty' };
  }

  const cleaned = cleanIsbn(raw);

  if (cleaned.length === 10) {
    if (!isValidIsbn10(cleaned)) {
      return { isValid: false, canonicalIsbn13: null, isbn10: null, error: 'invalid_checksum' };
    }
    const converted13 = convertIsbn10To13(cleaned);
    return {
      isValid: true,
      canonicalIsbn13: converted13,
      isbn10: cleaned,
    };
  }

  if (cleaned.length === 13) {
    if (!cleaned.startsWith('978') && !cleaned.startsWith('979')) {
      return { isValid: false, canonicalIsbn13: null, isbn10: null, error: 'non_book_barcode' };
    }
    if (!isValidIsbn13(cleaned)) {
      return { isValid: false, canonicalIsbn13: null, isbn10: null, error: 'invalid_checksum' };
    }
    const derivedIsbn10 = convertIsbn13To10(cleaned);
    return {
      isValid: true,
      canonicalIsbn13: cleaned,
      isbn10: derivedIsbn10,
    };
  }

  return { isValid: false, canonicalIsbn13: null, isbn10: null, error: 'invalid_length' };
}
