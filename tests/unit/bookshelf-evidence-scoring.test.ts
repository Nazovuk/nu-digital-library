// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';
import type { BookshelfCandidate } from '@/lib/services/bookshelf/types';

describe('Bookshelf Evidence-Based Scoring & Physical Fixtures Test Suite', () => {
  const side1Path = path.resolve(process.cwd(), 'tests/fixtures/bookshelf-shelf-side-1.json');
  const side2Path = path.resolve(process.cwd(), 'tests/fixtures/bookshelf-shelf-side-2.json');

  it('1. verifies Physical Shelf Side 1 fixture (8 books)', () => {
    expect(fs.existsSync(side1Path)).toBe(true);
    const side1Data = JSON.parse(fs.readFileSync(side1Path, 'utf8'));
    expect(side1Data.totalSpines).toBe(8);
    expect(side1Data.books.length).toBe(8);

    for (const book of side1Data.books) {
      expect(book.detectedTitle).toBeTruthy();
      expect(book.detectedAuthor).toBeTruthy();
      expect(book.boundingBox.width).toBeGreaterThan(0);
      expect(book.boundingBox.height).toBeGreaterThan(0);
    }
  });

  it('2. verifies Physical Shelf Side 2 fixture (6 books)', () => {
    expect(fs.existsSync(side2Path)).toBe(true);
    const side2Data = JSON.parse(fs.readFileSync(side2Path, 'utf8'));
    expect(side2Data.totalSpines).toBe(6);
    expect(side2Data.books.length).toBe(6);

    for (const book of side2Data.books) {
      expect(book.detectedTitle).toBeTruthy();
      expect(book.boundingBox.width).toBeGreaterThan(0);
    }
  });

  it('3. enforces hard cap of max 35% on author conflict (e.g. GODS PARTICLE - Lederman vs Özer Uçuran Çiller)', () => {
    const candidate = {
      title: "The God Particle",
      authors: ["Leon Lederman"],
      provider: 'google_books',
      providerId: 'gb-1',
      matchType: 'probable_edition',
      coverUrl: 'http://example.com/god-particle.jpg',
      score: 94,
      sourceUrl: null,
      confidence: 'medium',
      matchReasons: [],
    } as unknown as BookshelfCandidate;

    const { matchingEvidence } = computeEvidenceScore("GOD'S PARTICLE", "Özer UÇURAN ÇİLLER", candidate, 94);

    expect(matchingEvidence.authorAgreementScore).toBeLessThanOrEqual(15);
    expect(matchingEvidence.finalConfidence).toBeLessThanOrEqual(35);
    expect(matchingEvidence.corroborationCategory).toBe('needs_review');
    expect(matchingEvidence.reviewStatus).toBe('needs_review');
  });

  it('4. enforces hard cap of max 50% on candidate with no metadata corroboration', () => {
    const { matchingEvidence } = computeEvidenceScore("Gölgede Kalan İzler ve Gölgeleşen Bizler", "Kemal Yamak", null, 95);

    expect(matchingEvidence.finalConfidence).toBeLessThanOrEqual(50);
    expect(matchingEvidence.corroborationCategory).toBe('needs_review');
    expect(matchingEvidence.reviewStatus).toBe('needs_review');
  });

  it('5. enforces hard cap of max 60% on missing author without ISBN', () => {
    const candidate = {
      title: "Bulanık Kısım 123",
      authors: [],
      provider: 'open_library',
      providerId: 'ol-1',
      matchType: 'probable_edition',
      coverUrl: null,
      score: 85,
      sourceUrl: null,
      confidence: 'medium',
      matchReasons: [],
    } as unknown as BookshelfCandidate;

    const { matchingEvidence } = computeEvidenceScore("Bulanık Kısım 123", "", candidate, 85);

    expect(matchingEvidence.finalConfidence).toBeLessThanOrEqual(60);
    expect(matchingEvidence.corroborationCategory).not.toBe('confident');
  });

  it('6. calculates confident match (>75%) for exact title and author match', () => {
    const candidate: BookshelfCandidate = {
      title: "The Personal MBA",
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: '9780141971094',
      editionKey: null,
      publisher: 'Penguin',
      publicationYear: 2010,
      language: 'en',
      authors: ["Josh Kaufman"],
      provider: 'internal_catalog',
      providerId: 'ic-1',
      matchType: 'exact_isbn',
      coverUrl: 'https://covers.openlibrary.org/b/id/9267242-L.jpg',
      score: 100,
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    const { matchingEvidence } = computeEvidenceScore("The Personal MBA", "Josh Kaufman", candidate, 96);

    expect(matchingEvidence.finalConfidence).toBeGreaterThanOrEqual(75);
    expect(matchingEvidence.corroborationCategory).toBe('confident');
    expect(matchingEvidence.reviewStatus).toBe('ready_to_add');
  });

  it('7. handles title exact match with author surname abbreviation (THE PRISONER OF ZENDA - HOPE)', () => {
    const candidate: BookshelfCandidate = {
      title: "The Prisoner of Zenda",
      subtitle: null,
      description: null,
      publishedDate: null,
      isbn10: null,
      isbn13: null,
      editionKey: null,
      publisher: 'Publisher',
      publicationYear: 1894,
      language: 'en',
      authors: ["Anthony Hope"],
      provider: 'open_library',
      providerId: 'ol-zenda',
      matchType: 'probable_edition',
      coverUrl: null,
      score: 85,
      sourceUrl: null,
      confidence: 'medium',
      matchReasons: [],
    };

    const { matchingEvidence } = computeEvidenceScore("THE PRISONER OF ZENDA", "HOPE", candidate, 90);

    expect(matchingEvidence.authorAgreementScore).toBeGreaterThanOrEqual(50);
    expect(matchingEvidence.finalConfidence).toBeGreaterThanOrEqual(65);
    expect(matchingEvidence.finalConfidence).toBeLessThan(95);
  });
});
