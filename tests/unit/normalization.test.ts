import { describe, it, expect } from 'vitest';
import {
  normalizeTitleText,
  normalizeAuthorName,
  isbn10ToIsbn13,
  getCanonicalIsbn13,
} from '@/lib/services/catalog/normalization';

describe('Shared Normalization Suite', () => {
  it('normalizes Turkish diacritics and produces matching strings', () => {
    const t1 = normalizeTitleText('Yaşar Ne Yaşar Ne Yasamaz');
    const t2 = normalizeTitleText('Yasar Ne Yasar Ne Yasamaz');
    expect(t1).toBe('yasar ne yasar ne yasamaz');
    expect(t2).toBe('yasar ne yasar ne yasamaz');
    expect(t1).toBe(t2);
  });

  it('handles Turkish dotted/dotless I correctly', () => {
    const titleWithDotted = normalizeTitleText('İSTANBUL VE İNSANLAR');
    const titleWithDotless = normalizeTitleText('istanbul ve insanlar');
    expect(titleWithDotted).toBe(titleWithDotless);
  });

  it('normalizes author names handling initials and punctuation', () => {
    const a1 = normalizeAuthorName('J.K. Rowling');
    const a2 = normalizeAuthorName('jk rowling');
    const a3 = normalizeAuthorName('J. K. Rowling');
    expect(a1).toBe('j k rowling');
    expect(a2).toBe('jk rowling');
    expect(normalizeAuthorName(a1)).toBe(normalizeAuthorName(a3));
  });

  it('converts ISBN-10 to canonical ISBN-13 identity', () => {
    const isbn10 = '0307476463';
    const canonical = isbn10ToIsbn13(isbn10);
    expect(canonical).toBe('9780307476463');

    const resultFromHelper = getCanonicalIsbn13(isbn10);
    expect(resultFromHelper).toBe('9780307476463');
  });

  it('returns canonical ISBN-13 directly for 13-digit ISBNs', () => {
    const isbn13 = '9780307476463';
    expect(getCanonicalIsbn13(isbn13)).toBe('9780307476463');
  });
});
