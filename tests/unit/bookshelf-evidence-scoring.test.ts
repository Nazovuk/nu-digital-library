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
    const candidate = {
      id: 'cand-1',
      title: "The God Particle",
      authors: ["Leon Lederman"],
      provider: 'google_books' as const,
      matchType: 'fuzzy_title' as const,
      coverUrl: 'http://example.com/god-particle.jpg',
    } as unknown as BookCandidate;

    const evidence = computeEvidenceScore("GOD'S PARTICLE", "Özer UÇURAN ÇİLLER", candidate, 94);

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
    const candidate = {
      id: 'cand-2',
      title: "Bulanık Kısım 123",
      authors: [],
      provider: 'open_library' as const,
      matchType: 'fuzzy_title' as const,
    } as unknown as BookCandidate;

    const evidence = computeEvidenceScore("Bulanık Kısım 123", "", candidate, 85);

    expect(evidence.finalConfidence).toBeLessThanOrEqual(60);
    expect(evidence.corroborationCategory).not.toBe('confident');
  });

  it('6. calculates confident match (>75%) for exact title and author match', () => {
    const candidate = {
      id: 'cand-3',
      title: "The Personal MBA",
      authors: ["Josh Kaufman"],
      provider: 'internal_catalog' as const,
      matchType: 'exact_isbn' as const,
      isbn13: '9780141971094',
    } as unknown as BookCandidate;

    const evidence = computeEvidenceScore("The Personal MBA", "Josh Kaufman", candidate, 96);

    expect(evidence.finalConfidence).toBeGreaterThanOrEqual(75);
    expect(evidence.corroborationCategory).toBe('confident');
    expect(evidence.reviewStatus).toBe('ready_to_add');
  });

  it('7. handles title exact match with author surname abbreviation (THE PRISONER OF ZENDA - HOPE)', () => {
    const candidate = {
      id: 'cand-4',
      title: "The Prisoner of Zenda",
      authors: ["Anthony Hope"],
      provider: 'google_books' as const,
      matchType: 'fuzzy_title' as const,
    } as unknown as BookCandidate;

    const evidence = computeEvidenceScore("THE PRISONER OF ZENDA", "HOPE", candidate, 92);

    expect(evidence.authorAgreementScore).toBeGreaterThanOrEqual(50);
    expect(evidence.finalConfidence).toBeGreaterThanOrEqual(65);
    expect(evidence.finalConfidence).toBeLessThan(95);
  });
});
