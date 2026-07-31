import { describe, it, expect } from 'vitest';
import { extractJsonFromText, normalizeAndValidateItem } from '@/lib/providers/adapters/gemini';

describe('GeminiAdapter Multi-Format Response Parsing', () => {
  it('extracts JSON from markdown code blocks (```json ... ```)', () => {
    const raw = `Here is your analysis:
\`\`\`json
{
  "books": [
    { "title": "Bazen Olmaz", "author": "Bülent Eczacıbaşı" }
  ]
}
\`\`\``;
    const extracted = extractJsonFromText(raw) as { books: Array<{ title: string; author: string }> };
    expect(extracted).toBeDefined();
    expect(extracted.books).toHaveLength(1);
    expect(extracted.books[0].title).toBe('Bazen Olmaz');
  });

  it('extracts top-level JSON array without wrapper object', () => {
    const raw = `[
  { "bookTitle": "Outliers", "author": "Malcolm Gladwell", "score": 95 },
  { "name": "The Personal MBA", "writer": "Josh Kaufman", "prob": 0.98 }
]`;
    const extracted = extractJsonFromText(raw) as Array<Record<string, unknown>>;
    expect(Array.isArray(extracted)).toBe(true);
    expect(extracted).toHaveLength(2);
  });

  it('normalizes alternative keys (bookTitle, writer, bbox, score)', () => {
    const res1 = normalizeAndValidateItem(
      {
        bookTitle: 'Thinking, Fast and Slow',
        writer: 'Daniel Kahneman',
        bbox: { x: 0.1, y: 0.2, w: 0.3, h: 0.8 },
        score: 99,
      },
      0
    );
    expect(res1.item).not.toBeNull();
    expect(res1.item?.proposedTitle).toBe('Thinking, Fast and Slow');
    expect(res1.item?.proposedAuthor).toBe('Daniel Kahneman');
    expect(res1.item?.overallConfidence).toBe(99);
    expect(res1.item?.boundingBox).toEqual({ x: 0.1, y: 0.2, width: 0.3, height: 0.8 });

    const res2 = normalizeAndValidateItem(
      {
        name: 'CEO Sırları',
        author_name: ['Ram Charan'],
        location: { left: 0.5, top: 0.1, width: 0.2, height: 0.7 },
        certainty: 0.95,
      },
      1
    );
    expect(res2.item).not.toBeNull();
    expect(res2.item?.proposedTitle).toBe('CEO Sırları');
    expect(res2.item?.proposedAuthor).toBe('Ram Charan');
    expect(res2.item?.overallConfidence).toBe(95);
  });

  it('falls back to visible text if title or author is omitted', () => {
    const res = normalizeAndValidateItem(
      {
        visibleText: ['Yaşar Ne Yaşar Ne Yaşamaz', 'Aziz Nesin'],
        confidence: 90,
      },
      2
    );
    expect(res.item).not.toBeNull();
    expect(res.item?.proposedTitle).toBe('Yaşar Ne Yaşar Ne Yaşamaz');
    expect(res.item?.proposedAuthor).toBe('Aziz Nesin');
  });
});
