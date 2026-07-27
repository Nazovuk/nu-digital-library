import { describe, it, expect } from 'vitest';
import { getDictionary } from '@/lib/utils/i18n';

describe('Phase 3 i18n Dictionaries', () => {
  it('contains all required library, bookDetail, and addBook keys in English', () => {
    const dict = getDictionary('en');
    expect(dict.library.searchPlaceholder).toBe('Search by title or author...');
    expect(dict.library.sortLabel).toBe('Sort by');
    expect(dict.bookDetail.statusLabel).toBe('Reading Status');
    expect(dict.addBook.title).toBe('Add a Book');
    expect(dict.status.read).toBe('Read');
    expect(dict.sort.recentlyAdded).toBe('Recently Added');
    expect(dict.footer.attribution).toBe('NU Digital Library · by Nazov Ventures');
  });

  it('contains all required library, bookDetail, and addBook keys in Turkish', () => {
    const dict = getDictionary('tr');
    expect(dict.library.searchPlaceholder).toBe('Başlık veya yazara göre ara...');
    expect(dict.library.sortLabel).toBe('Sıralama');
    expect(dict.bookDetail.statusLabel).toBe('Okuma Durumu');
    expect(dict.addBook.title).toBe('Kitap Ekle');
    expect(dict.status.read).toBe('Okundu');
    expect(dict.sort.recentlyAdded).toBe('Son Eklenenler');
    expect(dict.footer.attribution).toBe('NU Digital Library · by Nazov Ventures');
  });

  it('has exact Add Book button label without duplicated plus sign in English', () => {
    const dict = getDictionary('en');
    expect(dict.library.addBookButton).toBe('Add Book');
    expect(dict.library.addBookButton).not.toContain('+');
  });

  it('has exact Add Book button label without duplicated plus sign in Turkish', () => {
    const dict = getDictionary('tr');
    expect(dict.library.addBookButton).toBe('Kitap Ekle');
    expect(dict.library.addBookButton).not.toContain('+');
  });
});
