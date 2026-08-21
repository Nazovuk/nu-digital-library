import { describe, it, expect } from 'vitest';
import { formatLanguageName } from '@/lib/utils/language';

describe('Book Detail Canonical Contract & Policy Audit', () => {
  describe('1. Language Name Converter', () => {
    it('resolves raw language codes to human-readable names in English and Turkish', () => {
      expect(formatLanguageName('eng', false)).toBe('English');
      expect(formatLanguageName('eng', true)).toBe('İngilizce');
      expect(formatLanguageName('tur', false)).toBe('Turkish');
      expect(formatLanguageName('tur', true)).toBe('Türkçe');
      expect(formatLanguageName('spa', true)).toBe('İspanyolca');
      expect(formatLanguageName('por', false)).toBe('Portuguese');
    });

    it('handles missing or empty language codes gracefully without rendering N/A', () => {
      expect(formatLanguageName(null, false)).toBeNull();
      expect(formatLanguageName(undefined, true)).toBeNull();
      expect(formatLanguageName('', false)).toBeNull();
    });

    it('falls back to capitalized string for unknown codes', () => {
      expect(formatLanguageName('xyz', false)).toBe('XYZ');
    });
  });

  describe('2. Native Share Error Handling & Control Flow', () => {
    it('identifies AbortError and NotAllowedError as user cancellations (no fallback modal)', () => {
      const isCancellation = (err: unknown) =>
        err && typeof err === 'object' && 'name' in err && (err.name === 'AbortError' || err.name === 'NotAllowedError');

      expect(isCancellation({ name: 'AbortError' })).toBe(true);
      expect(isCancellation({ name: 'NotAllowedError' })).toBe(true);
      expect(isCancellation({ name: 'TypeError' })).toBe(false);
      expect(isCancellation(new Error('Unknown'))).toBe(false);
    });
  });

  describe('3. Deterministic Title Sorting (Turkish Collation)', () => {
    it('sorts Turkish titles deterministically with localeCompare tr-TR', () => {
      const titles = ['Çalıkuşu', 'Amok', 'Şeker Portakalı', 'Araba Sevdası', 'İntibah'];

      const sorted = [...titles].sort((a, b) =>
        a.localeCompare(b, 'tr-TR', { sensitivity: 'base', numeric: true })
      );

      expect(sorted).toEqual(['Amok', 'Araba Sevdası', 'Çalıkuşu', 'İntibah', 'Şeker Portakalı']);
    });
  });

  describe('4. Recently Added Sorting Contract', () => {
    it('sorts user library entries by added_at DESC', () => {
      const entries = [
        { title: 'Book A', added_at: '2026-07-27T10:00:00Z' },
        { title: 'Book B', added_at: '2026-08-01T15:30:00Z' },
        { title: 'Book C', added_at: '2026-07-29T12:00:00Z' },
      ];

      const sorted = [...entries].sort(
        (a, b) => new Date(b.added_at).getTime() - new Date(a.added_at).getTime()
      );

      expect(sorted.map((e) => e.title)).toEqual(['Book B', 'Book C', 'Book A']);
    });
  });

  describe('5. Metadata Completeness & Button State Logic', () => {
    it('determines metadata button label based on completeness', () => {
      const computeButtonLabel = (
        hasCover: boolean,
        hasPublisher: boolean,
        hasYear: boolean,
        hasLang: boolean,
        hasIsbn: boolean,
        isTr: boolean
      ) => {
        const hasCoreMetadata = hasPublisher && hasYear && hasLang && hasIsbn;
        if (!hasCover) {
          return isTr ? 'Kapak ve Bilgileri Bul' : 'Find Cover & Metadata';
        }
        if (!hasCoreMetadata) {
          return isTr ? 'Eksik Bilgileri Tamamla' : 'Find Missing Metadata';
        }
        return isTr ? 'Bilgileri İyileştir' : 'Improve Metadata';
      };

      // Missing cover
      expect(computeButtonLabel(false, false, false, false, false, false)).toBe('Find Cover & Metadata');
      // Cover present, core metadata incomplete
      expect(computeButtonLabel(true, false, true, false, false, true)).toBe('Eksik Bilgileri Tamamla');
      // Cover + core metadata complete
      expect(computeButtonLabel(true, true, true, true, true, false)).toBe('Improve Metadata');
    });
  });

  describe('6. Linked Edition Deduplication Logic', () => {
    it('filters out current preferred edition and collapses duplicates', () => {
      const prefEd = {
        id: 'pref-1',
        primary_isbn: '9789750802942',
        title: 'Kürk Mantolu Madonna',
        publisher: 'Yapı Kredi Yayınları',
        publication_year: 2015,
        language: 'tur',
      };

      const rawLinked = [
        {
          id: 'pref-1',
          primary_isbn: '9789750802942',
          title: 'Kürk Mantolu Madonna',
          publisher: 'Yapı Kredi Yayınları',
          publication_year: 2015,
          language: 'tur',
        },
        {
          id: 'dup-1',
          primary_isbn: '9789750802942',
          title: 'Kürk Mantolu Madonna',
          publisher: 'Yapı Kredi Yayınları',
          publication_year: 2015,
          language: 'tur',
        },
        {
          id: 'distinct-1',
          primary_isbn: '9780141183176',
          title: 'Madonna in a Fur Coat',
          publisher: 'Penguin Classics',
          publication_year: 2016,
          language: 'eng',
        },
      ];

      const distinctEditions: typeof rawLinked = [];
      const seenKeys = new Set<string>();

      const prefKey = prefEd.primary_isbn
        ? `isbn_${prefEd.primary_isbn}`
        : `comp_${(prefEd.title || '').trim().toLowerCase()}_${(prefEd.publisher || '').trim().toLowerCase()}_${prefEd.publication_year || ''}_${(prefEd.language || '').trim().toLowerCase()}`;

      seenKeys.add(prefEd.id);
      seenKeys.add(prefKey);

      for (const ed of rawLinked) {
        if (ed.id === prefEd.id) continue;

        const edKey = ed.primary_isbn
          ? `isbn_${ed.primary_isbn}`
          : `comp_${(ed.title || '').trim().toLowerCase()}_${(ed.publisher || '').trim().toLowerCase()}_${ed.publication_year || ''}_${(ed.language || '').trim().toLowerCase()}`;

        if (!seenKeys.has(edKey)) {
          seenKeys.add(edKey);
          distinctEditions.push(ed);
        }
      }

      expect(distinctEditions.length).toBe(1);
      expect(distinctEditions[0].id).toBe('distinct-1');
      expect(distinctEditions[0].publisher).toBe('Penguin Classics');
    });
  });

  describe('7. Status Lifecycle Rules', () => {
    it('validates lifecycle dates for want_to_read, reading, read, and to_buy', () => {
      const getLifecycleInfo = (status: string, addedAt: string, startedAt: string | null, readAt: string | null) => {
        switch (status) {
          case 'want_to_read':
            return { label: 'Added to Library', date: addedAt, allowEdit: false };
          case 'reading':
            return { label: 'Started Reading', date: startedAt, allowEdit: true };
          case 'read':
            return { label: 'Date Read', date: readAt, allowEdit: true };
          case 'to_buy':
            return { label: 'Added to Buy List', date: addedAt, allowEdit: false };
          default:
            return null;
        }
      };

      expect(getLifecycleInfo('want_to_read', '2026-08-01', null, null)).toEqual({
        label: 'Added to Library',
        date: '2026-08-01',
        allowEdit: false,
      });

      expect(getLifecycleInfo('read', '2026-08-01', null, '2026-08-05')).toEqual({
        label: 'Date Read',
        date: '2026-08-05',
        allowEdit: true,
      });

      expect(getLifecycleInfo('to_buy', '2026-07-27', null, null)).toEqual({
        label: 'Added to Buy List',
        date: '2026-07-27',
        allowEdit: false,
      });

      expect(getLifecycleInfo('reading', '2026-07-27', null, null)).toEqual({
        label: 'Started Reading',
        date: null,
        allowEdit: true,
      });

      expect(getLifecycleInfo('reading', '2026-07-27', '2026-08-21', null)).toEqual({
        label: 'Started Reading',
        date: '2026-08-21',
        allowEdit: true,
      });
    });
  });
});
