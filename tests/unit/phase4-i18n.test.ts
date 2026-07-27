import { describe, it, expect } from 'vitest';
import { dictionaries } from '@/lib/utils/i18n';

type DictSectionMap = Record<string, Record<string, string>>;

describe('Phase 4 i18n Dictionary Completeness', () => {
  it('contains all required Phase 4 translation sections in English and Turkish', () => {
    const en = dictionaries.en as unknown as DictSectionMap;
    const tr = dictionaries.tr as unknown as DictSectionMap;

    const sections = ['addHub', 'barcodeScan', 'coverScan', 'search', 'duplicateModal', 'candidate'] as const;

    for (const sec of sections) {
      expect(en[sec]).toBeDefined();
      expect(tr[sec]).toBeDefined();

      const enKeys = Object.keys(en[sec]);
      const trKeys = Object.keys(tr[sec]);

      expect(trKeys).toEqual(enKeys);

      for (const key of enKeys) {
        expect(en[sec][key]).toBeTruthy();
        expect(tr[sec][key]).toBeTruthy();
      }
    }
  });

  it('verifies exact UI English and Turkish labels', () => {
    expect(dictionaries.en.library.addBookButton).toBe('Add Book');
    expect(dictionaries.tr.library.addBookButton).toBe('Kitap Ekle');
    expect(dictionaries.en.addHub.title).toBe('Add a Book');
    expect(dictionaries.tr.addHub.title).toBe('Kitap Ekle');
  });
});
