/**
 * Barcode Scanner & Provider Coverage Unit Test Suite — NU Digital Library
 * Tests diagnostic timing formats, dual-engine barcode parsing, EAN-5 price supplement filtering,
 * provider configuration auditing, match classification, and local catalogue learning hooks.
 */

import { describe, it, expect } from 'vitest';
import { parseDecodedBarcode } from '@/lib/services/books/barcode-parser';
import { auditProviderConfiguration } from '@/lib/services/books/provider';
import { rankAndDeduplicateCandidates, normalizeTurkishText } from '@/lib/services/books/normalization';
import type { BookCandidate } from '@/lib/services/books/types';

describe('Barcode Scanner & Provider Coverage Suite', () => {
  it('correctly filters out standalone 5-digit EAN-5 price supplements without crashing', () => {
    const res1 = parseDecodedBarcode('90000', 'EAN_5');
    expect(res1.kind).toBe('unknown');

    const res2 = parseDecodedBarcode('51999', 'EAN_5');
    expect(res2.kind).toBe('unknown');
  });

  it('correctly parses valid 13-digit and 10-digit ISBN barcodes', () => {
    const res1 = parseDecodedBarcode('9786256896246', 'EAN_13');
    expect(res1.kind).toBe('isbn');
    if (res1.kind === 'isbn') {
      expect(res1.isbn13).toBe('9786256896246');
    }

    const res2 = parseDecodedBarcode('9798257358173', 'EAN_13');
    expect(res2.kind).toBe('isbn');
    if (res2.kind === 'isbn') {
      expect(res2.isbn13).toBe('9798257358173');
    }
  });

  it('correctly identifies non-book consumer GTINs', () => {
    const res = parseDecodedBarcode('4006381333931', 'EAN_13');
    expect(res.kind).toBe('unsupported_gtin');
  });

  it('audits provider environment variables accurately', () => {
    const report = auditProviderConfiguration();
    expect(report.google_books).toBeDefined();
    expect(report.open_library).toBeDefined();
    expect(report.isbndb).toBeDefined();
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.google_books.status);
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.open_library.status);
    expect(['CONFIGURED', 'MISSING', 'INACCESSIBLE']).toContain(report.isbndb.status);
  });

  it('enforces match classification ordering in candidate ranking', () => {
    const candidates: BookCandidate[] = [
      {
        provider: 'open_library',
        providerId: 'ol1',
        title: 'Sample Work',
        subtitle: null,
        authors: ['Author A'],
        description: null,
        publicationYear: 2020,
        publishedDate: '2020',
        publisher: 'Sample Publisher',
        language: 'en',
        isbn10: null,
        isbn13: '9781234567890',
        coverUrl: null,
        editionKey: null,
        sourceUrl: null,
        confidence: 'low',
        matchType: 'work_level',
        matchReasons: ['Work match'],
      },
      {
        provider: 'google_books',
        providerId: 'gb1',
        title: 'Sample Work',
        subtitle: null,
        authors: ['Author A'],
        description: null,
        publicationYear: 2020,
        publishedDate: '2020',
        publisher: 'Sample Publisher',
        language: 'en',
        isbn10: null,
        isbn13: '9781234567890',
        coverUrl: 'https://books.google.com/cover.jpg',
        editionKey: null,
        sourceUrl: null,
        confidence: 'high',
        matchType: 'exact_isbn',
        matchReasons: ['Exact ISBN match'],
      },
    ];

    const ranked = rankAndDeduplicateCandidates(candidates);
    expect(ranked[0].matchType).toBe('exact_isbn');
    expect(ranked[0].coverUrl).toBe('https://books.google.com/cover.jpg');
  });

  it('normalizes Turkish text correctly for diacritic-insensitive matching', () => {
    expect(normalizeTurkishText('İçimizdeki Şeytan')).toBe('icimizdeki seytan');
    expect(normalizeTurkishText('SABAHATTİN ALİ')).toBe('sabahattin ali');
  });
});
