import { describe, it, expect } from 'vitest';
import { getDictionary, formatBookCount } from '@/lib/utils/i18n';

describe('Turkish i18n & No Mixed-Language Verification', () => {
  it('loads pure Turkish dictionary without hardcoded English UI strings', () => {
    const dict = getDictionary('tr');

    expect(dict.library.title).toBe('Kütüphanem');
    expect(dict.library.subtitle).toBe('Kişisel dijital kitaplığınız');
    expect(dict.library.addBookButton).toBe('Kitap Ekle');
    expect(dict.library.filterAll).toBe('Tüm Kitaplar');
    expect(dict.library.filterRead).toBe('Okundu');
    expect(dict.library.filterReading).toBe('Okunuyor');
    expect(dict.library.filterWantToRead).toBe('Okumak İstiyorum');
    expect(dict.library.searchPlaceholder).toBe('Başlık veya yazara göre ara...');
    expect(dict.sort.recentlyAdded).toBe('Son Eklenenler');
  });

  it('formats book counts using correct Turkish locale grammar without English -s suffix', () => {
    expect(formatBookCount(1, 'tr')).toBe('1 kitap');
    expect(formatBookCount(3, 'tr')).toBe('3 kitap');
    expect(formatBookCount(0, 'tr')).toBe('0 kitap');

    expect(formatBookCount(1, 'en')).toBe('1 book');
    expect(formatBookCount(3, 'en')).toBe('3 books');
  });

  it('prohibits forbidden English UI fragments when Turkish locale is active', () => {
    const dict = getDictionary('tr');
    const forbiddenEnglishStrings = [
      'My Library',
      'Your personal digital bookshelf',
      'Add Book',
      'All Books',
      'Search by title or author...',
      'Recently Added',
    ];

    const libraryValues = Object.values(dict.library);
    forbiddenEnglishStrings.forEach((forbidden) => {
      expect(libraryValues).not.toContain(forbidden);
    });
  });
});
