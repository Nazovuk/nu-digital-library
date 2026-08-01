// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';
import type { BookCandidate } from '@/lib/services/books/types';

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
    const candidate: any = {
      title: "The God Particle",
      authors: ["Leon Lederman"],
      provider: 'google_books',
      matchType: 'fuzzy_title',
      coverUrl: 'http://example.com/god-particle.jpg',
    };

    const evidence = computeEvidenceScore("GOD'S PARTICLE", "Özer UÇURAN ÇİLLER", candidate as BookCandidate, 94);

    expect(evidence.authorAgreementScore).toBeLessThanOrEqual(15);
    expect(evidence.finalConfidence).toBeLessThanOrEqual(35);
    expect(evidence.corroborationCategory).toBe('needs_review');
    expect(evidence.reviewStatus).toBe('needs_review');
  });

  it('4. enforces hard cap of max 50% on candidate with no metadata corroboration', () => {
    const evidence = computeEvidenceScore("Gölgede Kalan İzler ve Gölgeleşen Bizler", "Kemal Yamak", null, 95);

    expect(evidence.finalConfidence).toBeLessThanOrEqual(50);
    expect(evidence.corroborationCategory).toBe('needs_review');
    expect(evidence.reviewStatus).toBe('needs_review');
  });

  it('5. enforces hard cap of max 60% on missing author without ISBN', () => {
    const candidate: any = {
      title: "Bulanık Kısım 123",
      authors: [],
      provider: 'open_library',
      matchType: 'fuzzy_title',
    };

    const evidence = computeEvidenceScore("Bulanık Kısım 123", "", candidate as BookCandidate, 85);

    expect(evidence.finalConfidence).toBeLessThanOrEqual(60);
    expect(evidence.corroborationCategory).not.toBe('confident');
  });

  it('6. calculates confident match (>75%) for exact title and author match', () => {
    const candidate: any = {
      title: "The Personal MBA",
      authors: ["Josh Kaufman"],
      provider: 'internal_catalog',
      matchType: 'exact_isbn',
      isbn13: '9780141971094',
    };

    const evidence = computeEvidenceScore("The Personal MBA", "Josh Kaufman", candidate as BookCandidate, 96);

    expect(evidence.finalConfidence).toBeGreaterThanOrEqual(75);
    expect(evidence.corroborationCategory).toBe('confident');
    expect(evidence.reviewStatus).toBe('ready_to_add');
  });

  it('7. handles title exact match with author surname abbreviation (THE PRISONER OF ZENDA - HOPE)', () => {
    const candidate: any = {
      title: "The Prisoner of Zenda",
      authors: ["Anthony Hope"],
      provider: 'google_books',
      matchType: 'fuzzy_title',
    };

    const evidence = computeEvidenceScore("THE PRISONER OF ZENDA", "HOPE", candidate as BookCandidate, 92);

    expect(evidence.authorAgreementScore).toBeGreaterThanOrEqual(50);
    expect(evidence.finalConfidence).toBeGreaterThanOrEqual(65);
    expect(evidence.finalConfidence).toBeLessThan(95);
  });
});
