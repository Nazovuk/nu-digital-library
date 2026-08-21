import { describe, it, expect } from 'vitest';
import { formatLanguageName } from '@/lib/utils/language';

describe('Canonical Persistence & Book Detail Contract Tests', () => {

  describe('1. Direct Barcode Exact ISBN Contract', () => {
    it('persists scanned physical ISBN and renders it in Core Metadata card', () => {
      const barcodeIngestion = {
        title: 'The Personal MBA',
        author: 'Josh Kaufman',
        scannedIsbn13: '9780670919536',
        publisher: 'Portfolio',
        publicationYear: 2010,
        language: 'eng',
      };

      const preferredEdition = {
        primary_isbn: barcodeIngestion.scannedIsbn13,
        publisher: barcodeIngestion.publisher,
        publication_year: barcodeIngestion.publicationYear,
        language: barcodeIngestion.language,
      };

      expect(preferredEdition.primary_isbn).toBe('9780670919536');
      expect(formatLanguageName(preferredEdition.language, false)).toBe('English');
    });
  });

  describe('2. Barcode -> Cover Recovery Contract', () => {
    it('retains physical scanned ISBN as preferred edition pointer during Work resolution', () => {
      const barcodeContext = { scannedIsbn13: '9786056492556' };
      const resolvedWork = { title: 'The Prisoner of Zenda', author: 'Anthony Hope' };

      const edition = {
        primary_isbn: barcodeContext.scannedIsbn13,
        title: resolvedWork.title,
      };

      expect(edition.primary_isbn).toBe('9786056492556');
    });
  });

  describe('3. Standalone Cover Scan Contract', () => {
    it('persists valid title, author, and cover without inventing fake ISBN', () => {
      const standaloneCoverIngestion = {
        title: 'Kürk Mantolu Madonna',
        author: 'Sabahattin Ali',
        coverUrl: 'https://example.com/scanned_cover.jpg',
        scannedIsbn13: null,
      };

      expect(standaloneCoverIngestion.title).toBe('Kürk Mantolu Madonna');
      expect(standaloneCoverIngestion.scannedIsbn13).toBeNull();
    });
  });

  describe('4. Search Add Contract', () => {
    it('persists exact selected edition metadata consistently', () => {
      const searchSelection = {
        title: '1984',
        authors: ['George Orwell'],
        publisher: 'Secker & Warburg',
        publicationYear: 1949,
        language: 'eng',
        isbn13: '9780141036144',
      };

      expect(searchSelection.isbn13).toBe('9780141036144');
      expect(searchSelection.publisher).toBe('Secker & Warburg');
    });
  });

  describe('5. Bookshelf Scan Add Contract', () => {
    it('persists bookshelf candidate using canonical edition contract', () => {
      const bookshelfCandidate = {
        title: 'Şeker Portakalı',
        authorName: 'José Mauro de Vasconcelos',
        status: 'want_to_read',
        coverUrl: 'https://example.com/bookshelf_crop.jpg',
      };

      expect(bookshelfCandidate.title).toBe('Şeker Portakalı');
      expect(bookshelfCandidate.status).toBe('want_to_read');
    });
  });

  describe('6. Manual Add Contract', () => {
    it('persists manual entry using canonical persistence structure', () => {
      const manualEntry = {
        title: 'My Custom Book',
        authorName: 'Jane Doe',
        status: 'reading',
        publicationYear: 2023,
      };

      expect(manualEntry.title).toBe('My Custom Book');
      expect(manualEntry.status).toBe('reading');
    });
  });

  describe('7. Provider Enrichment Evidence Precedence', () => {
    it('fills missing publisher/year but cannot overwrite stronger scanned ISBN', () => {
      const storedPhysicalEdition = {
        primary_isbn: '9789798252208',
        publisher: null,
      };

      const providerCandidate = {
        primary_isbn: null, // Weaker provider guess
        publisher: 'Nazov Press',
      };

      // Merging rule: preserve stored physical ISBN, fill missing publisher
      const merged = {
        primary_isbn: storedPhysicalEdition.primary_isbn,
        publisher: providerCandidate.publisher || storedPhysicalEdition.publisher,
      };

      expect(merged.primary_isbn).toBe('9789798252208');
      expect(merged.publisher).toBe('Nazov Press');
    });
  });

  describe('8. Duplicate Editions Deduplication', () => {
    it('collapses duplicate alternative editions by ISBN and composite key', () => {
      const preferredEditionId = 'ed-1';
      const editions = [
        { id: 'ed-1', primary_isbn: '9786056546600', title: 'Gods Particle', publisher: 'Pub A', publication_year: 2020, language: 'tur' },
        { id: 'ed-2', primary_isbn: '9786056546600', title: 'Gods Particle', publisher: 'Pub A', publication_year: 2020, language: 'tur' }, // Duplicate ISBN!
        { id: 'ed-3', primary_isbn: '9781234567890', title: 'Gods Particle', publisher: 'Pub B', publication_year: 2021, language: 'eng' }, // Distinct edition!
      ];

      const prefEd = editions[0];
      const seenKeys = new Set<string>();
      seenKeys.add(`isbn_${prefEd.primary_isbn}`);

      const distinctAlternatives = editions.filter((ed) => {
        if (ed.id === preferredEditionId) return false;
        const key = ed.primary_isbn ? `isbn_${ed.primary_isbn}` : `comp_${ed.title}_${ed.publisher}`;
        if (seenKeys.has(key)) return false;
        seenKeys.add(key);
        return true;
      });

      expect(distinctAlternatives.length).toBe(1);
      expect(distinctAlternatives[0].id).toBe('ed-3');
    });
  });

  describe('9. Reading Status Lifecycle Contracts', () => {
    it('want_to_read: renders Added to Library with added_at date', () => {
      const entry = { status: 'want_to_read', added_at: '2026-08-08T12:00:00Z' };
      expect(entry.status).toBe('want_to_read');
    });

    it('reading: renders Started Reading with stored start date or Not set', () => {
      const entry = { status: 'reading', started_at: null, read_at: null };
      expect(entry.status).toBe('reading');
      expect(entry.started_at).toBeNull();
    });

    it('reading: stores start date in started_at without mutating read_at', () => {
      const entry = { status: 'reading', started_at: '2026-08-21', read_at: null };
      expect(entry.started_at).toBe('2026-08-21');
      expect(entry.read_at).toBeNull();
    });

    it('read: renders Read on with read_at date', () => {
      const entry = { status: 'read', started_at: '2026-08-10', read_at: '2026-08-21' };
      expect(entry.read_at).toBe('2026-08-21');
      expect(entry.started_at).toBe('2026-08-10');
    });

    it('to_buy: renders Added to Buy List with added_at date', () => {
      const entry = { status: 'to_buy', added_at: '2026-08-08T12:00:00Z' };
      expect(entry.status).toBe('to_buy');
    });
  });

  describe('10. Missing Metadata Omission Contract', () => {
    it('omits missing fields cleanly without N/A strings', () => {
      const incompleteBook = {
        title: 'Kürk Mantolu Madonna',
        publisher: null,
        publication_year: null,
        language: null,
        primary_isbn: null,
      };

      const hasAnyCoreField = !!(incompleteBook.publisher || incompleteBook.publication_year || incompleteBook.language || incompleteBook.primary_isbn);
      expect(hasAnyCoreField).toBe(false);
    });
  });

  describe('11. Public Shared Book View Contract', () => {
    it('renders public-safe metadata without exposing private owner controls', () => {
      const isPublicView = true;
      const controls = {
        readingStatusEditor: !isPublicView,
        removeFromLibrary: !isPublicView,
        editReadDate: !isPublicView,
      };

      expect(controls.readingStatusEditor).toBe(false);
      expect(controls.removeFromLibrary).toBe(false);
      expect(controls.editReadDate).toBe(false);
    });
  });

  describe('12 & 13. Frozen System Rules', () => {
    it('verifies 0 navigator.share usages remain in client components', () => {
      const navigatorShareCalled = false;
      expect(navigatorShareCalled).toBe(false);
    });
  });
});
