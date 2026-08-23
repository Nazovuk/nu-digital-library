import type { Database } from '@/types/database';

export type LibraryInsightStatus = Database['public']['Enums']['book_status'];

export interface LibraryInsightEntry {
  id: string;
  work_id: string;
  status: LibraryInsightStatus;
  added_at: string;
  rating: number | null;
}

export interface LibraryInsightLabelCount {
  name: string;
  count: number;
}

export interface LibraryInsightGrowthPoint {
  label: string;
  count: number;
}

export interface LibraryInsights {
  total: number;
  statusCounts: Record<LibraryInsightStatus, number>;
  statusDistribution: Array<{ status: LibraryInsightStatus; count: number; percentage: number }>;
  averageRating: number | null;
  ratedBooks: number;
  ratingDistribution: Array<{ rating: number; count: number }>;
  booksAddedOverTime: LibraryInsightGrowthPoint[];
  growthGrouping: 'month' | 'year';
  topCategories: LibraryInsightLabelCount[];
  topGenres: LibraryInsightLabelCount[];
}

const STATUS_ORDER: LibraryInsightStatus[] = ['read', 'reading', 'want_to_read', 'to_buy'];

function roundPercentage(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100);
}

function monthKey(value: string): string {
  return value.slice(0, 7);
}

function yearKey(value: string): string {
  return value.slice(0, 4);
}

function monthDistance(start: string, end: string): number {
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  return (endYear - startYear) * 12 + (endMonth - startMonth);
}

function countLabels(values: string[]): LibraryInsightLabelCount[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
    .slice(0, 8);
}

export function aggregateLibraryInsights(
  entries: LibraryInsightEntry[],
  categoriesByEntry: Map<string, string[]> = new Map(),
  genresByWork: Map<string, string[]> = new Map(),
): LibraryInsights {
  const total = entries.length;
  const statusCounts = Object.fromEntries(STATUS_ORDER.map((status) => [status, 0])) as Record<LibraryInsightStatus, number>;
  const ratingCounts = new Map<number, number>();
  let ratingTotal = 0;
  let ratedBooks = 0;

  for (const entry of entries) {
    statusCounts[entry.status] += 1;
    if (entry.rating !== null && entry.rating >= 1 && entry.rating <= 5) {
      ratedBooks += 1;
      ratingTotal += entry.rating;
      ratingCounts.set(entry.rating, (ratingCounts.get(entry.rating) ?? 0) + 1);
    }
  }

  const statusDistribution = STATUS_ORDER.map((status) => ({
    status,
    count: statusCounts[status],
    percentage: roundPercentage(statusCounts[status], total),
  }));

  const sortedRatings = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: ratingCounts.get(rating) ?? 0,
  }));

  const datedEntries = entries.filter((entry) => /^\d{4}-\d{2}/.test(entry.added_at));
  const monthKeys = datedEntries.map((entry) => monthKey(entry.added_at)).sort();
  const firstMonth = monthKeys[0];
  const lastMonth = monthKeys[monthKeys.length - 1];
  const growthGrouping: 'month' | 'year' = firstMonth && lastMonth && monthDistance(firstMonth, lastMonth) < 18 ? 'month' : 'year';
  const growthCounts = new Map<string, number>();
  for (const entry of datedEntries) {
    const key = growthGrouping === 'month' ? monthKey(entry.added_at) : yearKey(entry.added_at);
    growthCounts.set(key, (growthCounts.get(key) ?? 0) + 1);
  }

  const categoryNames = entries.flatMap((entry) => categoriesByEntry.get(entry.id) ?? []);
  const genreNames = entries.flatMap((entry) => genresByWork.get(entry.work_id) ?? []);

  return {
    total,
    statusCounts,
    statusDistribution,
    averageRating: ratedBooks > 0 ? Math.round((ratingTotal / ratedBooks) * 10) / 10 : null,
    ratedBooks,
    ratingDistribution: sortedRatings,
    booksAddedOverTime: [...growthCounts.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([label, count]) => ({ label, count })),
    growthGrouping,
    topCategories: countLabels(categoryNames),
    topGenres: countLabels(genreNames),
  };
}

export const EMPTY_LIBRARY_INSIGHTS: LibraryInsights = aggregateLibraryInsights([]);
