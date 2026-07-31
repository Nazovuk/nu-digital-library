import { describe, it, expect } from 'vitest';
import { evaluateTextQualityScore } from '@/lib/services/bookshelf/spine-ocr';

describe('Spine OCR Confidence Semantics & Text Quality Evaluation', () => {
  it('assigns 0 quality score to empty or whitespace text', () => {
    expect(evaluateTextQualityScore('')).toBe(0);
    expect(evaluateTextQualityScore('   ')).toBe(0);
  });

  it('severely penalizes symbol-heavy garbage noise (e.g. TT Kat ps... / Awl ~ b: v=...)', () => {
    const garbage1 = 'TT Kat ps ~ | @ _ = \\ ; : < >';
    const garbage2 = 'Awl ~ b: v= 123 | |';
    const garbage3 = 'SV Safi Ww... ### %%%';

    expect(evaluateTextQualityScore(garbage1)).toBeLessThanOrEqual(20);
    expect(evaluateTextQualityScore(garbage2)).toBeLessThanOrEqual(20);
    expect(evaluateTextQualityScore(garbage3)).toBeLessThanOrEqual(20);
  });

  it('assigns low quality score to un-searchable single character or random symbol text', () => {
    const unsearchable = 'IŞ eN NV EE DD';
    expect(evaluateTextQualityScore(unsearchable)).toBeLessThanOrEqual(25);
  });

  it('assigns high text quality score to clean book title and author text', () => {
    const validBook1 = 'Thinking, Fast and Slow Daniel Kahneman';
    const validBook2 = 'Bunu Herkes Bilir İlber Ortaylı';
    const validBook3 = 'The Personal MBA Josh Kaufman';

    expect(evaluateTextQualityScore(validBook1)).toBeGreaterThanOrEqual(75);
    expect(evaluateTextQualityScore(validBook2)).toBeGreaterThanOrEqual(75);
    expect(evaluateTextQualityScore(validBook3)).toBeGreaterThanOrEqual(75);
  });
});
