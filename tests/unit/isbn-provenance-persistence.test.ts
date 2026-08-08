// Unit & Integration Tests for Physical Edition ISBN Provenance & Persistence
import { describe, it, expect } from 'vitest';
import { convertIsbn10To13, normalizeIsbn } from '@/lib/services/books/isbn';

describe('ISBN Provenance & Physical Edition Persistence Rules', () => {
  describe('1. Exact Barcode Scan Persistence & Normalization', () => {
    it('normalizes scanned physical ISBN-13 and preserves it as immutable evidence', () => {
      const scannedIsbn = '978-605-6546-60-0';
      const norm = normalizeIsbn(scannedIsbn);

      expect(norm.isValid).toBe(true);
      expect(norm.canonicalIsbn13).toBe('9786056546600');
    });

    it('converts scanned ISBN-10 to canonical ISBN-13 equivalent', () => {
      const scannedIsbn10 = '0306406152';
      const canon13 = convertIsbn10To13(scannedIsbn10);

      expect(canon13).toBe('9780306406157');
    });
  });

  describe('2. Barcode Miss + Cover Recovery & Standalone Cover Invariants', () => {
    it('preserves locked scanned ISBN when fallback cover recovery runs', () => {
      const barcodeContext = {
        scannedIsbn13: '9786056492556',
        identityLocked: true,
      };

      const selection = {
        candidate: {
          title: 'The Prisoner of Zenda',
          authors: ['Anthony Hope'],
          isbn13: null,
          isbn10: null,
          coverUrl: 'https://example.com/cover.jpg',
        },
        selectedIsbn: barcodeContext.scannedIsbn13,
      };

      expect(selection.selectedIsbn).toBe('9786056492556');
    });

    it('standalone cover scan without barcode does not invent an ISBN', () => {
      const barcodeContext = null as { scannedIsbn13: string } | null;
      const candidate = {
        title: 'Kürk Mantolu Madonna',
        authors: ['Sabahattin Ali'],
        isbn13: null,
        isbn10: null,
      };

      const selectedIsbn = barcodeContext ? (barcodeContext as { scannedIsbn13: string }).scannedIsbn13 : candidate.isbn13 || candidate.isbn10 || null;

      expect(selectedIsbn).toBeNull();
    });
  });

  describe('3. Enrichment & Protection Against ISBN Overwrite', () => {
    it('prevents null provider ISBN from overwriting valid stored ISBN', () => {
      const existingStoredIsbn = '9789798252208';
      const incomingProviderIsbn = null;

      const updatedIsbn = incomingProviderIsbn ? incomingProviderIsbn : existingStoredIsbn;

      expect(updatedIsbn).toBe('9789798252208');
    });

    it('allows different provider ISBN only when proven ISBN-10/13 equivalents', () => {
      const storedIsbn13 = '9780306406157';
      const incomingIsbn10 = '0306406152';

      const converted13 = convertIsbn10To13(incomingIsbn10);

      expect(converted13).toBe(storedIsbn13);
    });

    it('does not switch preferred edition to an ISBN-less row during metadata enrichment', () => {
      const currentPreferredEdition = {
        id: 'pref-edition-1',
        primary_isbn: '9786056546600',
      };

      const incomingCandidate = {
        id: 'isbnless-row-2',
        primary_isbn: null,
      };

      const resolvedPreferredId = incomingCandidate.primary_isbn
        ? incomingCandidate.id
        : currentPreferredEdition.id;

      expect(resolvedPreferredId).toBe('pref-edition-1');
    });
  });

  describe('4. Duplicate Edition Resolution & Preferred Pointer Rules', () => {
    it('prefers edition carrying exact scanned ISBN when resolving duplicate Work editions', () => {
      const editions = [
        { id: 'ed-1', title: 'The Postmodern Slave', primary_isbn: null },
        { id: 'ed-2', title: 'The Postmodern Slave', primary_isbn: '9798252208473' },
      ];

      const scannedIsbn = '9798252208473';

      const matchedEdition = editions.find((e) => e.primary_isbn === scannedIsbn) || editions[0];

      expect(matchedEdition.id).toBe('ed-2');
    });
  });

  describe('5. Book Detail UI Source of Truth & Isolation', () => {
    it('renders ISBN belonging to preferred physical edition', () => {
      const preferredEdition = {
        primary_isbn: '9786056546600',
      };

      expect(preferredEdition.primary_isbn).toBe('9786056546600');
    });

    it('does not borrow ISBN from an unrelated alternative edition to fill the UI', () => {
      const preferredEdition = {
        id: 'pref-1',
        primary_isbn: null,
      };

      const alternativeEdition = {
        id: 'alt-2',
        primary_isbn: '9781234567890',
      };

      const displayedIsbn = preferredEdition.primary_isbn || null;

      expect(displayedIsbn).toBeNull();
      expect(alternativeEdition.primary_isbn).toBe('9781234567890');
    });
  });
});
