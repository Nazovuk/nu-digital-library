import { normalizeForSearch } from './title-normalization';

/**
 * Computes Damerau-Levenshtein distance between two normalized strings.
 * Includes transpositions (adjacent character swaps), insertions, deletions, substitutions.
 */
export function damerauLevenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;

  const lenA = a.length;
  const lenB = b.length;
  const matrix: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array(lenB + 1).fill(0)
  );

  for (let i = 0; i <= lenA; i++) matrix[i][0] = i;
  for (let j = 0; j <= lenB; j++) matrix[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1, // deletion
        matrix[i][j - 1] + 1, // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );

      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + cost); // transposition
      }
    }
  }

  return matrix[lenA][lenB];
}

export type SearchableEntry = {
  title: string;
  subtitle?: string | null;
  authors: string[];
  publisher?: string | null;
  isbn?: string | null;
  categories?: string[];
  genres?: string[];
};

export type SearchResult<T> = {
  matches: T[];
  suggestion: string | null;
};

function normalizedIsbn(value: string | null | undefined): string {
  return (value || '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

/**
 * Unified library search algorithm with token-order independence and fuzzy "Did you mean?" suggestions.
 */
export function filterAndRankLibraryEntries<T>(
  entries: T[],
  query: string,
  getFields: (entry: T) => SearchableEntry
): SearchResult<T> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { matches: entries, suggestion: null };
  }

  const qNorm = normalizeForSearch(trimmed);
  const qTokens = qNorm.split(/\s+/).filter(Boolean);

  if (qTokens.length === 0) {
    return { matches: entries, suggestion: null };
  }

  const rankedMatches: Array<{ entry: T; score: number; index: number }> = [];

  entries.forEach((entry, index) => {
    const fields = getFields(entry);
    const titleNorm = normalizeForSearch(fields.title);
    const subtitleNorm = fields.subtitle ? normalizeForSearch(fields.subtitle) : '';
    const publisherNorm = fields.publisher ? normalizeForSearch(fields.publisher) : '';
    const authorNorms = fields.authors.map((a) => normalizeForSearch(a));
    const categoryNorms = (fields.categories || []).map((category) => normalizeForSearch(category));
    const genreNorms = (fields.genres || []).map((genre) => normalizeForSearch(genre));
    const combinedAuthorsNorm = authorNorms.join(' ');
    const combinedOrganizationNorm = [...categoryNorms, ...genreNorms].join(' ');
    const queryIsbn = normalizedIsbn(trimmed);
    const entryIsbn = normalizedIsbn(fields.isbn);

    let score = 0;

    if (queryIsbn.length >= 10 && entryIsbn === queryIsbn) score = 1000;
    else if (titleNorm === qNorm) score = 900;
    else if (titleNorm.startsWith(qNorm)) score = 825;
    else if (titleNorm.includes(qNorm)) score = 775;
    else if (authorNorms.some((author) => author === qNorm)) score = 725;
    else if (combinedAuthorsNorm.includes(qNorm)) score = 675;
    else if (subtitleNorm.includes(qNorm)) score = 575;
    else if (publisherNorm.includes(qNorm)) score = 525;
    else if (categoryNorms.some((category) => category === qNorm)) score = 425;
    else if (categoryNorms.some((category) => category.includes(qNorm))) score = 400;
    else if (genreNorms.some((genre) => genre === qNorm)) score = 375;
    else if (genreNorms.some((genre) => genre.includes(qNorm))) score = 350;
    else if (entryIsbn.includes(queryIsbn) && queryIsbn.length >= 4) score = 325;

    // Token-order-insensitive fallback. Every query token must be present.
    const allTokensMatch = score === 0 && qTokens.every((token) => {
      const isbnToken = normalizedIsbn(token);
      return (
        titleNorm.includes(token) ||
        subtitleNorm.includes(token) ||
        publisherNorm.includes(token) ||
        (isbnToken.length >= 4 && entryIsbn.includes(isbnToken)) ||
        combinedAuthorsNorm.includes(token) ||
        combinedOrganizationNorm.includes(token)
      );
    });

    if (allTokensMatch) score = 250;
    if (score > 0) rankedMatches.push({ entry, score, index });
  });

  if (rankedMatches.length > 0) {
    rankedMatches.sort((a, b) => b.score - a.score || a.index - b.index);
    return { matches: rankedMatches.map(({ entry }) => entry), suggestion: null };
  }

  // 3. Fuzzy matching for "Did you mean?" suggestion
  // Only evaluate candidates if query is at least 3 characters
  if (qNorm.length < 3) {
    return { matches: [], suggestion: null };
  }

  // Collect candidate strings (original display casing)
  const candidateMap = new Map<string, string>(); // norm -> display

  for (const entry of entries) {
    const fields = getFields(entry);
    if (fields.title) {
      const norm = normalizeForSearch(fields.title);
      if (norm) candidateMap.set(norm, fields.title);
    }
    for (const author of fields.authors) {
      if (author) {
        const norm = normalizeForSearch(author);
        if (norm) candidateMap.set(norm, author);
      }
    }
    for (const value of [...(fields.categories || []), ...(fields.genres || [])]) {
      if (value) {
        const norm = normalizeForSearch(value);
        if (norm) candidateMap.set(norm, value);
      }
    }
  }

  let bestSuggestion: string | null = null;
  let minDistance = Infinity;

  for (const [candNorm, candDisplay] of candidateMap.entries()) {
    // Skip candidate if length difference is too large (> 3)
    if (Math.abs(candNorm.length - qNorm.length) > 3) continue;

    const distance = damerauLevenshteinDistance(qNorm, candNorm);
    const maxAllowedDist = qNorm.length <= 4 ? 1 : 2;

    if (distance <= maxAllowedDist && distance < minDistance) {
      minDistance = distance;
      bestSuggestion = candDisplay;
    }
  }

  return {
    matches: [],
    suggestion: bestSuggestion,
  };
}
