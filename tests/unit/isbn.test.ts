import { describe, it, expect } from 'vitest';
import {
  cleanIsbn,
  isValidIsbn10,
  isValidIsbn13,
  convertIsbn10To13,
  normalizeIsbn,
} from '@/lib/services/books/isbn';

describe('ISBN Utilities', () => {
  it('cleans hyphens, spaces, and normalizes casing', () => {
    expect(cleanIsbn(' 978-0-13-235088-4 ')).toBe('9780132350884');
    expect(cleanIsbn('0-8044-2957-x')).toBe('080442957X');
  });

  it('validates valid ISBN-10 checksums', () => {
    expect(isValidIsbn10('080442957X')).toBe(true);
    expect(isValidIsbn10('0132350882')).toBe(true);
    expect(isValidIsbn10('0132350889')).toBe(false); // Invalid check digit
    expect(isValidIsbn10('12345')).toBe(false);
  });

  it('validates valid ISBN-13 checksums', () => {
    expect(isValidIsbn13('9780132350884')).toBe(true);
    expect(isValidIsbn13('9780132350885')).toBe(false); // Invalid checksum
    expect(isValidIsbn13('1234567890123')).toBe(false); // Doesn't start with 978/979
  });

  it('converts valid ISBN-10 to ISBN-13', () => {
    const converted = convertIsbn10To13('0132350882');
    expect(converted).toBe('9780132350884');

    const convertedX = convertIsbn10To13('080442957X');
    expect(convertedX).toBe('9780804429573');

    expect(convertIsbn10To13('invalid')).toBeNull();
  });

  it('normalizes valid ISBN-10 and ISBN-13 inputs', () => {
    const res10 = normalizeIsbn('080442957X');
    expect(res10.isValid).toBe(true);
    expect(res10.canonicalIsbn13).toBe('9780804429573');
    expect(res10.isbn10).toBe('080442957X');

    const res13 = normalizeIsbn('978-0-13-235088-4');
    expect(res13.isValid).toBe(true);
    expect(res13.canonicalIsbn13).toBe('9780132350884');
    expect(res13.isbn10).toBe('0132350882');
  });

  it('returns clean error codes for invalid inputs', () => {
    expect(normalizeIsbn('')).toEqual({
      isValid: false,
      canonicalIsbn13: null,
      isbn10: null,
      error: 'empty',
    });

    expect(normalizeIsbn('1234567890123')).toEqual({
      isValid: false,
      canonicalIsbn13: null,
      isbn10: null,
      error: 'non_book_barcode',
    });

    expect(normalizeIsbn('9780132350885')).toEqual({
      isValid: false,
      canonicalIsbn13: null,
      isbn10: null,
      error: 'invalid_checksum',
    });

    expect(normalizeIsbn('123')).toEqual({
      isValid: false,
      canonicalIsbn13: null,
      isbn10: null,
      error: 'invalid_length',
    });
  });
});
