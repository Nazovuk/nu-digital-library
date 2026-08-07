import { describe, it, expect } from 'vitest';
import { extractTitleAuthorHeuristics } from '@/lib/services/ocr/ocr-service';

describe('OCR Line Heuristics', () => {
  it('extracts title and author when explicit "by" prefix is present', () => {
    const lines = ['The Great Gatsby', 'By F. Scott Fitzgerald', 'Scribner Classic Edition'];
    const res = extractTitleAuthorHeuristics(lines);

    expect(res.suggestedTitle).toBe('The Great Gatsby');
    expect(res.suggestedAuthor).toBe('F. Scott Fitzgerald');
  });

  it('suggests first line as title and second line as author when no prefix exists', () => {
    const lines = ['1984', 'George Orwell'];
    const res = extractTitleAuthorHeuristics(lines);

    expect(res.suggestedTitle).toBe('1984');
    expect(res.suggestedAuthor).toBe('George Orwell');
  });

  it('handles single line title gracefully', () => {
    const lines = ['Dune'];
    const res = extractTitleAuthorHeuristics(lines);

    expect(res.suggestedTitle).toBe('Dune');
    expect(res.suggestedAuthor).toBe('Dune');
  });

  it('handles empty line array gracefully', () => {
    const res = extractTitleAuthorHeuristics([]);
    expect(res.suggestedTitle).toBeNull();
    expect(res.suggestedAuthor).toBeNull();
  });
});
