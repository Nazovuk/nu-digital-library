// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { aggregateLibraryInsights } from '@/lib/utils/library-insights';

function entry(id: string, status: 'read' | 'reading' | 'want_to_read' | 'to_buy', added_at: string, rating: number | null = null) {
  return { id, work_id: `work-${id}`, status, added_at, rating };
}

describe('V1.3A library insights aggregation', () => {
  it('returns one intentional empty data shape', () => {
    const result = aggregateLibraryInsights([]);
    expect(result.total).toBe(0);
    expect(result.averageRating).toBeNull();
    expect(result.ratedBooks).toBe(0);
    expect(result.booksAddedOverTime).toEqual([]);
    expect(result.topCategories).toEqual([]);
    expect(result.topGenres).toEqual([]);
  });

  it('counts all four statuses without dropping zero-status groups', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z'),
      entry('2', 'reading', '2026-01-02T00:00:00Z'),
      entry('3', 'want_to_read', '2026-01-03T00:00:00Z'),
    ]);
    expect(result.statusCounts).toEqual({ read: 1, reading: 1, want_to_read: 1, to_buy: 0 });
    expect(result.statusDistribution.map((item) => item.status)).toEqual(['read', 'reading', 'want_to_read', 'to_buy']);
    expect(result.statusDistribution.at(-1)?.percentage).toBe(0);
  });

  it('rounds status percentages to readable whole numbers', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z'),
      entry('2', 'read', '2026-01-02T00:00:00Z'),
      entry('3', 'reading', '2026-01-03T00:00:00Z'),
    ]);
    expect(result.statusDistribution[0].percentage).toBe(67);
    expect(result.statusDistribution[1].percentage).toBe(33);
  });

  it('averages rated books only and excludes unrated entries', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z', 5),
      entry('2', 'read', '2026-01-02T00:00:00Z', 3),
      entry('3', 'reading', '2026-01-03T00:00:00Z'),
    ]);
    expect(result.averageRating).toBe(4);
    expect(result.ratedBooks).toBe(2);
  });

  it('does not treat invalid rating values as rated books', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z', 0),
      entry('2', 'read', '2026-01-02T00:00:00Z', 6),
    ]);
    expect(result.averageRating).toBeNull();
    expect(result.ratedBooks).toBe(0);
  });

  it('builds a complete five-to-one rating distribution', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z', 5),
      entry('2', 'read', '2026-01-02T00:00:00Z', 5),
      entry('3', 'read', '2026-01-03T00:00:00Z', 2),
    ]);
    expect(result.ratingDistribution).toEqual([
      { rating: 5, count: 2 },
      { rating: 4, count: 0 },
      { rating: 3, count: 0 },
      { rating: 2, count: 1 },
      { rating: 1, count: 0 },
    ]);
  });

  it('groups recent additions by month', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-10T00:00:00Z'),
      entry('2', 'read', '2026-01-01T00:00:00Z'),
      entry('3', 'reading', '2026-03-01T00:00:00Z'),
    ]);
    expect(result.growthGrouping).toBe('month');
    expect(result.booksAddedOverTime).toEqual([
      { label: '2026-01', count: 2 },
      { label: '2026-03', count: 1 },
    ]);
  });

  it('groups long-running libraries by year', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2023-01-10T00:00:00Z'),
      entry('2', 'read', '2025-06-01T00:00:00Z'),
    ]);
    expect(result.growthGrouping).toBe('year');
    expect(result.booksAddedOverTime).toEqual([{ label: '2023', count: 1 }, { label: '2025', count: 1 }]);
  });

  it('sorts growth points chronologically', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-03-10T00:00:00Z'),
      entry('2', 'read', '2026-01-10T00:00:00Z'),
    ]);
    expect(result.booksAddedOverTime.map((item) => item.label)).toEqual(['2026-01', '2026-03']);
  });

  it('counts owner categories by entry assignment', () => {
    const result = aggregateLibraryInsights([
      entry('1', 'read', '2026-01-01T00:00:00Z'),
      entry('2', 'read', '2026-01-02T00:00:00Z'),
    ], new Map([['1', ['Work']], ['2', ['Work', 'Personal']]]));
    expect(result.topCategories).toEqual([{ name: 'Work', count: 2 }, { name: 'Personal', count: 1 }]);
  });

  it('counts canonical genres by work assignment', () => {
    const first = entry('1', 'read', '2026-01-01T00:00:00Z');
    const second = entry('2', 'read', '2026-01-02T00:00:00Z');
    second.work_id = first.work_id;
    const result = aggregateLibraryInsights([first, second], new Map(), new Map([[first.work_id, ['Fiction', 'Classics']]]));
    expect(result.topGenres).toEqual([{ name: 'Classics', count: 2 }, { name: 'Fiction', count: 2 }]);
  });

  it('limits category and genre rankings to eight labels', () => {
    const categories = Array.from({ length: 10 }, (_, index) => [`${index}`, [`Category ${index}`]] as [string, string[]]);
    const result = aggregateLibraryInsights(categories.map(([id]) => entry(id, 'read', `2026-${String(indexToMonth(Number(id))).padStart(2, '0')}-01T00:00:00Z`)), new Map<string, string[]>(categories));
    expect(result.topCategories).toHaveLength(8);
  });

  it('uses alphabetical order to break ranking ties', () => {
    const categories = new Map<string, string[]>([['1', ['Zeta', 'Alpha']]]);
    const result = aggregateLibraryInsights([entry('1', 'read', '2026-01-01T00:00:00Z')], categories);
    expect(result.topCategories.map((item) => item.name)).toEqual(['Alpha', 'Zeta']);
  });

  it('keeps labels with the same name aggregated', () => {
    const categories = new Map<string, string[]>([['1', ['Work', 'Work']]]);
    const result = aggregateLibraryInsights([entry('1', 'read', '2026-01-01T00:00:00Z')], categories);
    expect(result.topCategories).toEqual([{ name: 'Work', count: 2 }]);
  });
});

function indexToMonth(index: number): number {
  return (index % 12) + 1;
}
