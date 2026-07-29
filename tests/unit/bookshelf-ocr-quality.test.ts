import { describe, it, expect } from 'vitest';
import { isSearchableBookText } from '@/lib/services/books/normalization';
import { scoreCandidate } from '@/lib/services/bookshelf/candidate-matching';
import type { BookCandidate } from '@/lib/services/books/types';

describe('Bookshelf Scan OCR Quality Gate & Candidate Matching', () => {
  describe('isSearchableBookText query-quality gate', () => {
    it('rejects invalid, short, or noisy OCR fragments observed in physical test failures', () => {
      const invalidFragments = [
        '[<3',
        'oo',
        'Cd',
        'II',
        '|:',
        '—{',
        '<3',
        '..',
        '++',
        '==',
        '--',
        '[<3 EN z]',
        'a b c',
        'x y z',
        '123',
        '!',
        '   ',
        '',
      ];

      for (const frag of invalidFragments) {
        expect(isSearchableBookText(frag)).toBe(false);
      }
    });

    it('approves legitimate book titles extracted from physical test bookshelf', () => {
      const validTitles = [
        'Bazen Olmaz',
        'Bunu Herkes Bilir',
        'Outliers',
        'The Personal MBA',
        'Yaşar Ne Yaşar Ne Yaşamaz',
        'The Snowball',
        'Thinking, Fast and Slow',
        'CEO Sırları',
        'Malcolm Gladwell',
        'Josh Kaufman',
        'Warren Buffett',
        'Daniel Kahneman',
        'Ram Charan',
      ];

      for (const title of validTitles) {
        expect(isSearchableBookText(title)).toBe(true);
      }
    });
  });

  describe('scoreCandidate strict matching thresholds', () => {
    const sampleCandidate: BookCandidate = {
      providerId: 'cand-1',
      title: 'Comprehensive Dictionary of Computer Science',
      subtitle: null,
      description: null,
      publishedDate: null,
      language: 'en',
      isbn10: null,
      editionKey: null,
      authors: ['John Smith'],
      publisher: 'Tech Books',
      publicationYear: 2020,
      isbn13: '9781234567890',
      coverUrl: null,
      provider: 'open_library',
      matchType: 'work_level',
      sourceUrl: null,
      confidence: 'high',
      matchReasons: [],
    };

    it('returns score 0 when detected title is unsearchable noise like "Cd" or "oo"', () => {
      expect(scoreCandidate('Cd', '', sampleCandidate)).toBe(0);
      expect(scoreCandidate('oo', '', sampleCandidate)).toBe(0);
      expect(scoreCandidate('[<3', '', sampleCandidate)).toBe(0);
      expect(scoreCandidate('II', '', sampleCandidate)).toBe(0);
    });

    it('returns score 0 when title words do not match candidate title at all', () => {
      const unrelatedCandidate: BookCandidate = {
        providerId: 'cand-2',
        title: 'Random Cooking Recipes',
        subtitle: null,
        description: null,
        publishedDate: null,
        language: 'en',
        isbn10: null,
        editionKey: null,
        authors: ['Chef Alice'],
        publisher: 'Food Pub',
        publicationYear: 2021,
        isbn13: null,
        coverUrl: null,
        provider: 'google_books',
        matchType: 'work_level',
        sourceUrl: null,
        confidence: 'high',
        matchReasons: [],
      };

      expect(scoreCandidate('Outliers', 'Malcolm Gladwell', unrelatedCandidate)).toBe(0);
    });

    it('scores high confidence when title and author match strongly', () => {
      const outliersCandidate: BookCandidate = {
        providerId: 'cand-3',
        title: 'Outliers: The Story of Success',
        subtitle: null,
        description: null,
        publishedDate: null,
        language: 'en',
        isbn10: null,
        editionKey: null,
        authors: ['Malcolm Gladwell'],
        publisher: 'Little Brown',
        publicationYear: 2008,
        isbn13: '9780316017930',
        coverUrl: null,
        provider: 'open_library',
        matchType: 'work_level',
        sourceUrl: null,
        confidence: 'high',
        matchReasons: [],
      };

      const score = scoreCandidate('Outliers', 'Malcolm Gladwell', outliersCandidate);
      expect(score).toBeGreaterThanOrEqual(70);
    });
  });
});
