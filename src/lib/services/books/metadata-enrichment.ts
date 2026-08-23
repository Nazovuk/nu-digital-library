import { lookupByIsbnGoogleBooks, searchGoogleBooks } from './google-books';
import { IsbnDbProvider } from './isbndb-provider';
import { normalizeIsbn } from './isbn';
import { lookupByIsbnOpenLibrary, searchOpenLibrary } from './open-library';
import { normalizeTurkishText, sanitizeDescription } from './normalization';
import { normalizeCoverUrl } from './ssrf-guard';
import { isValidLibraryCoverUrl } from '../bookshelf/cover-gate';
import { isWeakMetadataDescription } from './metadata-quality';
import type {
  BookCandidate,
  BookCandidateConfidence,
  BookProviderType,
} from './types';

export type EnrichmentProviderAttempt = {
  provider: Exclude<BookProviderType, 'internal' | 'internal_catalog' | 'manual'>;
  status: 'available' | 'unavailable' | 'skipped';
  candidates: BookCandidate[];
};

export type MetadataEnrichmentContext = {
  entryId: string;
  userId: string;
  workId: string;
  bookId: string;
  title: string;
  authors: string[];
  subtitle: string | null;
  description: string | null;
  publisher: string | null;
  publicationYear: number | null;
  language: string | null;
  primaryIsbn: string | null;
  coverUrl: string | null;
  coverSource: string | null;
  coverStoragePath: string | null;
};

export type EnrichmentFieldName =
  | 'subtitle'
  | 'description'
  | 'publisher'
  | 'publication_year'
  | 'language'
  | 'cover_url';

export type EnrichmentEvidence = {
  fieldName: EnrichmentFieldName | 'genre';
  canonicalValue: string;
  sourceProvider: string;
  providerRecordId: string;
  sourceUrl: string | null;
  sourceValue: string | null;
  confidence: BookCandidateConfidence;
  mappingStrategy: string | null;
};

export type PlannedGenre = {
  name: string;
  normalizedName: string;
  evidence: EnrichmentEvidence;
};

export type MetadataEnrichmentPlan = {
  fields: Partial<Record<EnrichmentFieldName, string | number>>;
  fieldEvidence: EnrichmentEvidence[];
  genres: PlannedGenre[];
  coverCandidate: BookCandidate | null;
  rejectedReasons: string[];
};

const providerPriority: Record<string, number> = {
  google_books: 0,
  open_library: 1,
  isbndb: 2,
};

const confidencePriority: Record<BookCandidateConfidence, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const genreAliases: Array<{ name: string; aliases: string[] }> = [
  { name: 'Literary Fiction', aliases: ['literary fiction'] },
  { name: 'Science Fiction', aliases: ['science fiction', 'sci fi', 'sci-fi'] },
  { name: 'Historical Fiction', aliases: ['historical fiction'] },
  { name: 'Dystopian', aliases: ['dystopian', 'dystopias'] },
  { name: 'Fantasy', aliases: ['fantasy'] },
  { name: 'Mystery', aliases: ['mystery', 'detective fiction'] },
  { name: 'Thriller', aliases: ['thriller', 'suspense'] },
  { name: 'Horror', aliases: ['horror'] },
  { name: 'Romance', aliases: ['romance'] },
  { name: 'Adventure', aliases: ['adventure'] },
  { name: 'Memoir', aliases: ['memoir', 'memoirs'] },
  { name: 'Biography', aliases: ['biography', 'biographies'] },
  { name: 'Philosophy', aliases: ['philosophy'] },
  { name: 'Psychology', aliases: ['psychology'] },
  { name: 'History', aliases: ['history'] },
  { name: 'Science', aliases: ['science'] },
  { name: 'Technology', aliases: ['technology', 'computers'] },
  { name: 'Business', aliases: ['business', 'management'] },
  { name: 'Economics', aliases: ['economics'] },
  { name: 'Politics', aliases: ['politics', 'political science'] },
  { name: 'Sociology', aliases: ['sociology'] },
  { name: 'Self-Development', aliases: ['self-help', 'self help', 'personal development'] },
  { name: 'Fiction', aliases: ['fiction'] },
];

const noisySubjects = new Set([
  'general',
  'english literature',
  'literature',
  'accessible book',
  'protected daisy',
  'large type books',
]);

function normalized(value: string | null | undefined): string {
  return normalizeTurkishText(value || '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasKnownAuthor(authors: string[]): boolean {
  return authors.some((author) => normalized(author) && normalized(author) !== 'unknown author');
}

function authorsAgree(existing: string[], incoming: string[]): boolean {
  if (!hasKnownAuthor(existing)) return hasKnownAuthor(incoming);
  const incomingNames = incoming.map(normalized).filter((name) => name && name !== 'unknown author');
  return existing.some((existingAuthor) => {
    const existingName = normalized(existingAuthor);
    if (!existingName) return false;
    return incomingNames.some((incomingName) => {
      if (incomingName === existingName) return true;
      const existingTokens = existingName.split(' ').filter((token) => token.length >= 4);
      const incomingTokens = new Set(incomingName.split(' ').filter((token) => token.length >= 4));
      return existingTokens.some((token) => incomingTokens.has(token));
    });
  });
}

function exactIsbnMatches(existingIsbn: string, candidate: BookCandidate): boolean {
  if (candidate.matchType !== 'exact_isbn') return false;
  const existing = normalizeIsbn(existingIsbn);
  const candidateIsbn = normalizeIsbn(candidate.isbn13 || candidate.isbn10 || '');
  return Boolean(
    existing.isValid &&
      candidateIsbn.isValid &&
      existing.canonicalIsbn13 &&
      existing.canonicalIsbn13 === candidateIsbn.canonicalIsbn13
  );
}

function workIdentityMatches(context: MetadataEnrichmentContext, candidate: BookCandidate): boolean {
  const titleMatches = normalized(context.title) === normalized(candidate.title);
  if (!titleMatches) return false;
  if (hasKnownAuthor(context.authors)) return authorsAgree(context.authors, candidate.authors);
  return Boolean(context.primaryIsbn && exactIsbnMatches(context.primaryIsbn, candidate));
}

function evidenceFor(
  fieldName: EnrichmentFieldName | 'genre',
  canonicalValue: string,
  candidate: BookCandidate,
  sourceValue: string | null = null,
  mappingStrategy: string | null = null
): EnrichmentEvidence {
  return {
    fieldName,
    canonicalValue,
    sourceProvider: candidate.provider,
    providerRecordId: candidate.providerId,
    sourceUrl: candidate.sourceUrl,
    sourceValue,
    confidence: candidate.confidence,
    mappingStrategy,
  };
}

function sortCandidates(candidates: BookCandidate[]): BookCandidate[] {
  return [...candidates].sort((a, b) => {
    const matchPriority = (candidate: BookCandidate) =>
      candidate.matchType === 'exact_isbn' ? 0 : candidate.matchType === 'exact_provider_edition' ? 1 : 2;
    return (
      matchPriority(a) - matchPriority(b) ||
      confidencePriority[a.confidence] - confidencePriority[b.confidence] ||
      (providerPriority[a.provider] ?? 99) - (providerPriority[b.provider] ?? 99) ||
      a.providerId.localeCompare(b.providerId)
    );
  });
}

export function mapProviderSubjectsToGenres(candidate: BookCandidate): PlannedGenre[] {
  const mapped = new Map<string, PlannedGenre>();

  for (const rawSubject of candidate.subjects || []) {
    const whole = normalized(rawSubject);
    if (!whole || noisySubjects.has(whole) || /^(juvenile|young adult)\b/.test(whole)) continue;

    const segments = rawSubject
      .split(/[\/>;|:]+/)
      .map(normalized)
      .filter((segment) => segment && !noisySubjects.has(segment));
    const matches = genreAliases.filter(({ aliases }) =>
      aliases.some((alias) => segments.includes(alias) || whole === alias)
    );
    const specificMatches = matches.filter((match) => match.name !== 'Fiction');

    for (const match of specificMatches.length > 0 ? specificMatches : matches) {
      const normalizedName = normalized(match.name);
      if (!mapped.has(normalizedName)) {
        mapped.set(normalizedName, {
          name: match.name,
          normalizedName,
          evidence: evidenceFor(
            'genre',
            match.name,
            candidate,
            rawSubject,
            'controlled_exact_subject_v1'
          ),
        });
      }
    }
  }

  return [...mapped.values()];
}

export function buildMetadataEnrichmentPlan(
  context: MetadataEnrichmentContext,
  attempts: EnrichmentProviderAttempt[]
): MetadataEnrichmentPlan {
  const allCandidates = sortCandidates(attempts.flatMap((attempt) => attempt.candidates));
  const workCandidates = allCandidates.filter(
    (candidate) => candidate.confidence !== 'low' && workIdentityMatches(context, candidate)
  );
  const editionCandidates = context.primaryIsbn
    ? workCandidates.filter((candidate) => exactIsbnMatches(context.primaryIsbn!, candidate))
    : [];
  const fields: MetadataEnrichmentPlan['fields'] = {};
  const fieldEvidence: EnrichmentEvidence[] = [];
  const rejectedReasons: string[] = [];

  const acceptString = (
    fieldName: Exclude<EnrichmentFieldName, 'publication_year' | 'cover_url'>,
    existingValue: string | null,
    candidates: BookCandidate[],
    valueFor: (candidate: BookCandidate) => string | null
  ) => {
    if (existingValue?.trim()) return;
    const candidate = candidates.find((item) => Boolean(valueFor(item)?.trim()));
    const value = candidate ? valueFor(candidate)?.trim() : null;
    if (!candidate || !value) return;
    fields[fieldName] = value;
    fieldEvidence.push(evidenceFor(fieldName, value, candidate));
  };

  acceptString('subtitle', context.subtitle, workCandidates, (candidate) => candidate.subtitle);

  if (isWeakMetadataDescription(context.description)) {
    const candidate = workCandidates.find((item) => Boolean(sanitizeDescription(item.description)));
    const description = candidate ? sanitizeDescription(candidate.description) : null;
    if (candidate && description) {
      fields.description = description;
      fieldEvidence.push(evidenceFor('description', description, candidate));
    }
  }

  acceptString('publisher', context.publisher, editionCandidates, (candidate) => candidate.publisher);
  acceptString('language', context.language, editionCandidates, (candidate) => candidate.language);

  if (!context.publicationYear) {
    const candidate = editionCandidates.find((item) => Boolean(item.publicationYear));
    if (candidate?.publicationYear) {
      fields.publication_year = candidate.publicationYear;
      fieldEvidence.push(evidenceFor('publication_year', String(candidate.publicationYear), candidate));
    }
  }

  const hasProtectedCover = Boolean(
    context.coverStoragePath ||
      /user|upload/i.test(context.coverSource || '') ||
      isValidLibraryCoverUrl(context.coverUrl)
  );
  let coverCandidate: BookCandidate | null = null;
  if (!hasProtectedCover) {
    coverCandidate = editionCandidates.find((candidate) => {
      if (!candidate.coverUrl) return false;
      const normalizedUrl = normalizeCoverUrl(candidate.coverUrl);
      return Boolean(normalizedUrl && isValidLibraryCoverUrl(normalizedUrl));
    }) || null;
    if (coverCandidate?.coverUrl) {
      fields.cover_url = normalizeCoverUrl(coverCandidate.coverUrl) || coverCandidate.coverUrl;
      fieldEvidence.push(evidenceFor('cover_url', String(fields.cover_url), coverCandidate));
    }
  }

  const genres = new Map<string, PlannedGenre>();
  for (const candidate of workCandidates) {
    for (const genre of mapProviderSubjectsToGenres(candidate)) {
      if (!genres.has(genre.normalizedName)) genres.set(genre.normalizedName, genre);
    }
  }

  if (context.primaryIsbn && editionCandidates.length === 0 && allCandidates.length > 0) {
    rejectedReasons.push('different_edition_isbn');
  }
  if (allCandidates.length > 0 && workCandidates.length === 0) {
    rejectedReasons.push('canonical_identity_mismatch');
  }

  return {
    fields,
    fieldEvidence,
    genres: [...genres.values()],
    coverCandidate,
    rejectedReasons,
  };
}

export function areAllMetadataProvidersUnavailable(attempts: EnrichmentProviderAttempt[]): boolean {
  const attempted = attempts.filter((attempt) => attempt.status !== 'skipped');
  return attempted.length > 0 && attempted.every((attempt) => attempt.status === 'unavailable');
}

export async function collectMetadataEnrichmentEvidence(
  context: MetadataEnrichmentContext
): Promise<EnrichmentProviderAttempt[]> {
  const isbndb = new IsbnDbProvider();
  const query = `${context.title} ${context.authors[0] || ''}`.trim();
  const strict = { throwOnUnavailable: true } as const;
  const providers: Array<{
    provider: EnrichmentProviderAttempt['provider'];
    enabled: boolean;
    lookup: () => Promise<BookCandidate[]>;
  }> = [
    {
      provider: 'google_books',
      enabled: true,
      lookup: () => context.primaryIsbn
        ? lookupByIsbnGoogleBooks(context.primaryIsbn, strict)
        : searchGoogleBooks(query, strict),
    },
    {
      provider: 'open_library',
      enabled: true,
      lookup: () => context.primaryIsbn
        ? lookupByIsbnOpenLibrary(context.primaryIsbn, strict)
        : searchOpenLibrary(query, strict),
    },
    {
      provider: 'isbndb',
      enabled: isbndb.enabled,
      lookup: () => context.primaryIsbn
        ? isbndb.lookupByIsbn(context.primaryIsbn, strict)
        : isbndb.searchByTitleAuthor({ title: context.title, author: context.authors[0] }, strict),
    },
  ];

  return Promise.all(
    providers.map(async ({ provider, enabled, lookup }): Promise<EnrichmentProviderAttempt> => {
      if (!enabled) return { provider, status: 'skipped', candidates: [] };
      try {
        return { provider, status: 'available', candidates: await lookup() };
      } catch {
        return { provider, status: 'unavailable', candidates: [] };
      }
    })
  );
}
