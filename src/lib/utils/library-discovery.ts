export const RATING_FILTER_VALUES = ['5', '4plus', '3plus', '2plus', '1plus', 'unrated'] as const;

export type RatingFilter = (typeof RATING_FILTER_VALUES)[number];

export const LIBRARY_DISCOVERY_PARAM_KEYS = [
  'q',
  'status',
  'sort',
  'category',
  'genre',
  'rating',
  'has_notes',
  'has_quotes',
] as const;

export type LibraryStructuredFilters = {
  categoryId?: string | null;
  genreId?: string | null;
  rating?: RatingFilter | null;
  hasNotes?: boolean;
  hasQuotes?: boolean;
};

type DiscoverableEntry = {
  rating?: number | null;
  has_notes?: boolean;
  has_quotes?: boolean;
  categories?: Array<{ id: string }>;
  genres?: Array<{ id: string }>;
};

export function parseRatingFilter(value: string | undefined): RatingFilter | null {
  return RATING_FILTER_VALUES.includes(value as RatingFilter) ? (value as RatingFilter) : null;
}

export function parseExistenceFilter(value: string | undefined): boolean {
  return value === 'true';
}

export function ratingMatches(rating: number | null | undefined, filter: RatingFilter | null | undefined): boolean {
  if (!filter) return true;
  if (filter === 'unrated') return rating == null;
  if (filter === '5') return rating === 5;
  return (rating ?? 0) >= Number(filter[0]);
}

export function applyLibraryStructuredFilters<T extends DiscoverableEntry>(
  entries: T[],
  filters: LibraryStructuredFilters
): T[] {
  return entries.filter((entry) => {
    const categoryMatches = !filters.categoryId || entry.categories?.some(({ id }) => id === filters.categoryId);
    const genreMatches = !filters.genreId || entry.genres?.some(({ id }) => id === filters.genreId);
    const notesMatch = !filters.hasNotes || entry.has_notes === true;
    const quotesMatch = !filters.hasQuotes || entry.has_quotes === true;

    return Boolean(
      categoryMatches &&
      genreMatches &&
      ratingMatches(entry.rating, filters.rating) &&
      notesMatch &&
      quotesMatch
    );
  });
}

export function clearLibraryDiscoveryParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params.toString());
  for (const key of LIBRARY_DISCOVERY_PARAM_KEYS) next.delete(key);
  return next;
}
