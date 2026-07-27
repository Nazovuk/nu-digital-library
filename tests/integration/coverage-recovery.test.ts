import { describe, it, expect } from 'vitest';
import { normalizeIsbn } from '@/lib/services/books/isbn';
import { parseDecodedBarcode } from '@/lib/services/books/barcode-parser';
import { normalizeTurkishText, rankAndDeduplicateCandidates } from '@/lib/services/books/normalization';
import type { BookCandidate } from '@/lib/services/books/types';

describe('Phase 4 Metadata Coverage & Recovery Fixtures', () => {
  it('validates ISBN-13 checksum for Neksus 9786256896246 and Digital Collar 9798257358173', () => {
    const neksus = normalizeIsbn('9786256896246');
    expect(neksus.isValid).toBe(true);
    expect(neksus.canonicalIsbn13).toBe('9786256896246');

    const digitalCollar = normalizeIsbn('9798257358173');
    expect(digitalCollar.isValid).toBe(true);
    expect(digitalCollar.canonicalIsbn13).toBe('9798257358173');
  });

  it('classifies both ISBNs as valid book ISBNs in barcode parser engine', () => {
    const neksusParsed = parseDecodedBarcode('9786256896246', 'EAN_13');
    expect(neksusParsed.kind).toBe('isbn');
    if (neksusParsed.kind === 'isbn') {
      expect(neksusParsed.isbn13).toBe('9786256896246');
    }

    const digitalCollarParsed = parseDecodedBarcode('9798257358173', 'EAN_13');
    expect(digitalCollarParsed.kind).toBe('isbn');
    if (digitalCollarParsed.kind === 'isbn') {
      expect(digitalCollarParsed.isbn13).toBe('9798257358173');
    }
  });

  it('normalizes Turkish diacritics for Neksus search matching', () => {
    const original = 'Neksus: Taş Devri’nden Yapay Zekâya Bilgi Ağlarının Kısa Tarihi';
    const normalized = normalizeTurkishText(original);
    expect(normalized).toBe("neksus: tas devri’nden yapay zekaya bilgi aglarinin kisa tarihi");
  });

  it('prioritizes exact_isbn match over work_level match in candidate ranking', () => {
    const exactIsbnCandidate: BookCandidate = {
      provider: 'internal',
      providerId: 'book-1',
      title: 'Neksus',
      subtitle: 'Taş Devri’nden Yapay Zekâya Bilgi Ağlarının Kısa Tarihi',
      authors: ['Yuval Noah Harari'],
      publisher: 'Kolektif Kitap',
      publicationYear: 2024,
      publishedDate: '2024',
      language: 'tr',
      isbn10: null,
      isbn13: '9786256896246',
      description: null,
      coverUrl: null,
      editionKey: null,
      sourceUrl: null,
      confidence: 'high',
      matchType: 'exact_isbn',
      matchReasons: ['Exact ISBN match'],
    };

    const workLevelCandidate: BookCandidate = {
      provider: 'open_library',
      providerId: 'work-1',
      title: 'Nexus',
      subtitle: 'A Brief History of Information Networks',
      authors: ['Yuval Noah Harari'],
      publisher: 'Random House',
      publicationYear: 2024,
      publishedDate: '2024',
      language: 'en',
      isbn10: null,
      isbn13: '9781804993545',
      description: null,
      coverUrl: 'https://covers.openlibrary.org/b/id/123-L.jpg',
      editionKey: null,
      sourceUrl: null,
      confidence: 'medium',
      matchType: 'work_level',
      matchReasons: ['Work-level title match'],
    };

    const ranked = rankAndDeduplicateCandidates([workLevelCandidate, exactIsbnCandidate]);
    expect(ranked[0].matchType).toBe('exact_isbn');
    expect(ranked[0].isbn13).toBe('9786256896246');
  });
});
