import { describe, it, expect } from 'vitest';
import { formatLanguageName } from '@/lib/utils/language';

describe('Book Detail & Metadata Cleanup Protocol', () => {
  describe('1. Language Name Converter', () => {
    it('resolves raw language codes to human-readable names', () => {
      expect(formatLanguageName('eng', false)).toBe('English');
      expect(formatLanguageName('eng', true)).toBe('İngilizce');
      expect(formatLanguageName('tur', false)).toBe('Turkish');
      expect(formatLanguageName('tur', true)).toBe('Türkçe');
      expect(formatLanguageName('spa', true)).toBe('İspanyolca');
      expect(formatLanguageName('por', false)).toBe('Portuguese');
    });

    it('handles missing or empty language codes gracefully', () => {
      expect(formatLanguageName(null, false)).toBeNull();
      expect(formatLanguageName(undefined, true)).toBeNull();
      expect(formatLanguageName('', false)).toBeNull();
    });

    it('falls back to capitalized string for unknown codes', () => {
      expect(formatLanguageName('xyz', false)).toBe('XYZ');
    });
  });

  describe('2. Native Share Abort Error Handling', () => {
    it('identifies AbortError and NotAllowedError as user cancellations', () => {
      const isCancellation = (err: unknown) =>
        err && typeof err === 'object' && 'name' in err && (err.name === 'AbortError' || err.name === 'NotAllowedError');

      expect(isCancellation({ name: 'AbortError' })).toBe(true);
      expect(isCancellation({ name: 'NotAllowedError' })).toBe(true);
      expect(isCancellation({ name: 'TypeError' })).toBe(false);
      expect(isCancellation(new Error('Unknown'))).toBe(false);
    });
  });

  describe('3. Deterministic Title Sorting (Turkish Locale)', () => {
    it('sorts Turkish titles deterministically with localeCompare tr-TR', () => {
      const titles = ['Çalıkuşu', 'Amok', 'Şeker Portakalı', 'Araba Sevdası', 'İntibah'];

      const sorted = [...titles].sort((a, b) =>
        a.localeCompare(b, 'tr-TR', { sensitivity: 'base', numeric: true })
      );

      expect(sorted).toEqual(['Amok', 'Araba Sevdası', 'Çalıkuşu', 'İntibah', 'Şeker Portakalı']);
    });
  });
});
