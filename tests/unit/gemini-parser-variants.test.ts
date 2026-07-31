import { describe, it, expect } from 'vitest';
import {
  extractJsonFromText,
  findBookArrayInObject,
  normalizeAndValidateItem,
  parseProseTextFallback,
} from '@/lib/providers/adapters/gemini';

describe('Gemini Response Parser & Fallback Variants', () => {
  it('extracts JSON from markdown code blocks with surrounding text', () => {
    const rawText = `I have analyzed the shelf photo and found the following books:
\`\`\`json
{
  "bookshelf": {
    "books": [
      { "bookTitle": "Bazen Olmaz", "writer": "Bülent Eczacıbaşı" },
      { "name": "Bunu Herkes Bilir", "authors": ["İlber Ortaylı"] }
    ]
  }
}
\`\`\`
Hope this helps!`;

    const json = extractJsonFromText(rawText);
    expect(json).not.toBeNull();

    const found = findBookArrayInObject(json);
    expect(found).not.toBeNull();
    expect(found?.path).toBe('bookshelf.books');
    expect(found?.array).toHaveLength(2);
  });

  it('handles top-level array directly', () => {
    const rawText = `[
      { "detectedTitle": "Outliers", "detectedAuthor": "Malcolm Gladwell" },
      { "title": "The Personal MBA", "author": "Josh Kaufman" }
    ]`;

    const json = extractJsonFromText(rawText);
    const found = findBookArrayInObject(json);
    expect(found).not.toBeNull();
    expect(found?.array).toHaveLength(2);
  });

  it('normalizes items with missing author or missing bounding box without rejecting', () => {
    const rawItem = {
      spineTitle: 'Thinking, Fast and Slow',
      score: 95,
    };

    const res = normalizeAndValidateItem(rawItem, 0);
    expect(res.item).not.toBeNull();
    expect(res.item?.proposedTitle).toBe('Thinking, Fast and Slow');
    expect(res.item?.proposedAuthor).toBe('Unknown Author');
    expect(res.item?.overallConfidence).toBe(95);
    expect(res.rejectionReason).toBeNull();
  });

  it('rejects items that have neither title nor author nor visible text', () => {
    const rawItem = {
      color: 'blue',
      height: 120,
    };

    const res = normalizeAndValidateItem(rawItem, 0);
    expect(res.item).toBeNull();
    expect(res.rejectionReason).toContain('Missing non-empty title or visible text');
  });

  it('falls back to prose line-by-line parsing when structured JSON fails', () => {
    const proseText = `Based on the shelf image, here are the detected titles:
1. Bazen Olmaz — Bülent Eczacıbaşı
2. Outliers by Malcolm Gladwell
3. The Personal MBA (Josh Kaufman)`;

    const fallbackBooks = parseProseTextFallback(proseText);
    expect(fallbackBooks).toHaveLength(3);
    expect(fallbackBooks[0].proposedTitle).toBe('Bazen Olmaz');
    expect(fallbackBooks[0].proposedAuthor).toBe('Bülent Eczacıbaşı');
    expect(fallbackBooks[1].proposedTitle).toBe('Outliers');
    expect(fallbackBooks[1].proposedAuthor).toBe('Malcolm Gladwell');
    expect(fallbackBooks[2].proposedTitle).toBe('The Personal MBA');
    expect(fallbackBooks[2].proposedAuthor).toBe('Josh Kaufman');
  });
});
