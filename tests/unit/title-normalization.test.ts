import { describe, it, expect } from 'vitest';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';

describe('Centralized Book Title Normalization Policy', () => {
  it('corrects known bad record Enlightenment now to Enlightenment Now', () => {
    expect(normalizeBookTitle('enlightenment now')).toBe('Enlightenment Now');
    expect(normalizeBookTitle('Enlightenment now')).toBe('Enlightenment Now');
    expect(normalizeBookTitle('Enlightenment Now')).toBe('Enlightenment Now');
  });

  it('capitalizes first alphabetic character when starting with lowercase', () => {
    expect(normalizeBookTitle('the digital collar')).toBe('The digital collar');
  });

  it('handles titles beginning with quotation marks or punctuation', () => {
    expect(normalizeBookTitle('“enlightenment now”')).toBe('“Enlightenment Now”');
  });

  it('handles titles beginning with numbers', () => {
    expect(normalizeBookTitle('123 enlightenment now')).toBe('123 Enlightenment Now');
  });

  it('preserves established brands such as iPhone and eBay', () => {
    expect(normalizeBookTitle('iPhone')).toBe('iPhone');
    expect(normalizeBookTitle('eBay for Business')).toBe('eBay for Business');
  });

  it('preserves ALL CAPS titles like SAPIENS', () => {
    expect(normalizeBookTitle('SAPIENS')).toBe('SAPIENS');
  });

  it('preserves regional/Turkish titles with proper uppercase diacriticals', () => {
    expect(normalizeBookTitle('Neksus: Taş Devri’nden Yapay Zekâya Bilgi Ağlarının Kısa Tarihi')).toBe(
      'Neksus: Taş Devri’nden Yapay Zekâya Bilgi Ağlarının Kısa Tarihi'
    );
    expect(normalizeBookTitle('istanbul hatırası', 'tr')).toBe('İstanbul hatırası');
  });

  it('handles empty, null, and punctuation-only inputs safely', () => {
    expect(normalizeBookTitle('')).toBe('');
    expect(normalizeBookTitle(null)).toBe('');
    expect(normalizeBookTitle(undefined)).toBe('');
    expect(normalizeBookTitle('---')).toBe('---');
    expect(normalizeBookTitle('123')).toBe('123');
  });

  it('is strictly idempotent', () => {
    const raw = 'enlightenment now';
    const firstPass = normalizeBookTitle(raw);
    const secondPass = normalizeBookTitle(firstPass);
    expect(firstPass).toBe('Enlightenment Now');
    expect(secondPass).toBe('Enlightenment Now');
  });
});
