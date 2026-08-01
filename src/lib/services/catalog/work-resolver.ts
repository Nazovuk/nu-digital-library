/**
 * Authoritative Work Resolver — NU Digital Library
 * Pure logic and evidence-based work identity determination.
 * Evaluates candidate identity against canonical works, editions, titles, and past user decisions.
 */

import {
  normalizeTitleText,
  normalizeAuthorName,
  getCanonicalIsbn13,
} from './normalization';

export type ResolutionOutcome =
  | 'new_work'
  | 'already_in_library'
  | 'existing_work_new_edition'
  | 'already_owned_edition'
  | 'ambiguous_same_work'
  | 'different_work'
  | 'invalid_candidate';

export type MatchEvidenceClass =
  | 'exact_edition_identifier'
  | 'exact_work_identifier'
  | 'verified_title_alias'
  | 'exact_title_author'
  | 'high_fuzzy_title_author'
  | 'cross_language_verified'
  | 'ambiguous_same_work'
  | 'different_work';

export interface WorkResolutionInput {
  title: string;
  authors: string[];
  primaryIsbn?: string | null;
  isbn10?: string | null;
  isbn13?: string | null;
  language?: string | null;
  publisher?: string | null;
  publicationYear?: number | null;
  editionIdentifiers?: { type: string; value: string }[];
  workIdentifiers?: { source: string; type: string; value: string }[];
  coverUrl?: string | null;
  metadataSource?: string | null;
  externalSourceId?: string | null;
  aiConfidence?: number;
  visibleTextEvidence?: string;
  status?: string;
}

export interface ExistingWorkRecord {
  workId: string;
  canonicalTitle: string;
  normalizedCanonicalTitle: string;
  authors: { id: string; name: string; normalizedName: string }[];
  titles: { title: string; normalizedTitle: string; language?: string | null; isVerified: boolean }[];
  workIdentifiers: { source: string; type: string; value: string }[];
  editions: {
    id: string;
    primaryIsbn?: string | null;
    canonicalIsbn13?: string | null;
    publisher?: string | null;
    publicationYear?: number | null;
    language?: string | null;
    editionIdentifiers: { type: string; value: string }[];
  }[];
}

export interface UserLibraryWorkState {
  workId: string;
  entryId: string;
  status: string;
  ownedEditionIds: string[];
  preferredEditionId?: string | null;
}

export interface UserMatchDecision {
  workId1: string;
  workId2: string;
  candidateNormalizedTitle: string;
  candidateNormalizedAuthor: string;
  decision: 'same_work' | 'different_work';
}

export interface WorkResolutionResult {
  outcome: ResolutionOutcome;
  workId?: string;
  editionId?: string;
  userLibraryEntryId?: string;
  confidence: number;
  matchedEvidence: MatchEvidenceClass;
  matchedTitle?: string;
  existingStatus?: string;
  warnings: string[];
  candidate: WorkResolutionInput;
}

/**
 * Calculates Levenshtein distance between two strings for 1-character typo evaluation.
 */
export function calculateLevenshteinDistance(a: string, b: string): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0]![j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i]![j] = matrix[i - 1]![j - 1]!;
      } else {
        matrix[i]![j] = Math.min(
          matrix[i - 1]![j - 1]! + 1, // substitution
          matrix[i]![j - 1]! + 1,     // insertion
          matrix[i - 1]![j]! + 1      // deletion
        );
      }
    }
  }
  return matrix[b.length]![a.length]!;
}

/**
 * Authoritatively resolves candidate identity against database works and user library entries.
 */
export function resolveWorkIdentity(
  candidate: WorkResolutionInput,
  existingWorks: ExistingWorkRecord[],
  userEntries: UserLibraryWorkState[],
  pastDecisions: UserMatchDecision[] = []
): WorkResolutionResult {
  const warnings: string[] = [];

  // Validation
  const trimmedTitle = candidate.title?.trim() || '';
  if (!trimmedTitle || trimmedTitle.length < 1) {
    return {
      outcome: 'invalid_candidate',
      confidence: 0,
      matchedEvidence: 'different_work',
      warnings: ['Book title is required and cannot be empty.'],
      candidate,
    };
  }

  const normalizedCandTitle = normalizeTitleText(trimmedTitle);
  const normalizedCandAuthors = (candidate.authors || [])
    .map((a) => normalizeAuthorName(a))
    .filter(Boolean);
  const primaryAuthor = normalizedCandAuthors[0] || '';

  const candidateIsbn13 = getCanonicalIsbn13(
    candidate.primaryIsbn || candidate.isbn13 || candidate.isbn10
  );

  // -------------------------------------------------------------------------
  // Tier 1: Exact trusted edition identifier / ISBN match
  // -------------------------------------------------------------------------
  if (candidateIsbn13) {
    for (const work of existingWorks) {
      for (const ed of work.editions) {
        const edIsbn13 = getCanonicalIsbn13(ed.primaryIsbn || ed.canonicalIsbn13);
        if (edIsbn13 && edIsbn13 === candidateIsbn13) {
          // ISBN match found!
          const userEntry = userEntries.find((e) => e.workId === work.workId);
          if (userEntry) {
            const ownsEdition = userEntry.ownedEditionIds.includes(ed.id);
            return {
              outcome: ownsEdition ? 'already_in_library' : 'existing_work_new_edition',
              workId: work.workId,
              editionId: ed.id,
              userLibraryEntryId: userEntry.entryId,
              existingStatus: userEntry.status,
              confidence: 1.0,
              matchedEvidence: 'exact_edition_identifier',
              matchedTitle: work.canonicalTitle,
              warnings,
              candidate,
            };
          } else {
            return {
              outcome: 'already_owned_edition',
              workId: work.workId,
              editionId: ed.id,
              confidence: 1.0,
              matchedEvidence: 'exact_edition_identifier',
              matchedTitle: work.canonicalTitle,
              warnings,
              candidate,
            };
          }
        }
      }
    }
  }

  // Check additional trusted edition identifiers (e.g. google_books_volume_id, open_library_edition_id)
  if (candidate.editionIdentifiers && candidate.editionIdentifiers.length > 0) {
    for (const candEdId of candidate.editionIdentifiers) {
      for (const work of existingWorks) {
        for (const ed of work.editions) {
          const match = ed.editionIdentifiers.some(
            (e) => e.type === candEdId.type && e.value === candEdId.value
          );
          if (match) {
            const userEntry = userEntries.find((e) => e.workId === work.workId);
            if (userEntry) {
              const ownsEdition = userEntry.ownedEditionIds.includes(ed.id);
              return {
                outcome: ownsEdition ? 'already_in_library' : 'existing_work_new_edition',
                workId: work.workId,
                editionId: ed.id,
                userLibraryEntryId: userEntry.entryId,
                existingStatus: userEntry.status,
                confidence: 1.0,
                matchedEvidence: 'exact_edition_identifier',
                matchedTitle: work.canonicalTitle,
                warnings,
                candidate,
              };
            } else {
              return {
                outcome: 'already_owned_edition',
                workId: work.workId,
                editionId: ed.id,
                confidence: 1.0,
                matchedEvidence: 'exact_edition_identifier',
                matchedTitle: work.canonicalTitle,
                warnings,
                candidate,
              };
            }
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 2: Exact trusted work identifier (e.g., Open Library Work ID)
  // Note: Google Books Volume ID is NOT a work ID.
  // -------------------------------------------------------------------------
  if (candidate.workIdentifiers && candidate.workIdentifiers.length > 0) {
    for (const candWorkId of candidate.workIdentifiers) {
      if (candWorkId.type === 'google_books_volume_id') continue; // Skip edition-level IDs

      for (const work of existingWorks) {
        const match = work.workIdentifiers.some(
          (w) => w.type === candWorkId.type && w.value === candWorkId.value
        );
        if (match) {
          const userEntry = userEntries.find((e) => e.workId === work.workId);
          return {
            outcome: userEntry ? 'already_in_library' : 'already_owned_edition',
            workId: work.workId,
            userLibraryEntryId: userEntry?.entryId,
            existingStatus: userEntry?.status,
            confidence: 1.0,
            matchedEvidence: 'exact_work_identifier',
            matchedTitle: work.canonicalTitle,
            warnings,
            candidate,
          };
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 3: Verified title / translation alias plus compatible author
  // -------------------------------------------------------------------------
  for (const work of existingWorks) {
    const authorMatches = work.authors.some((wa) =>
      normalizedCandAuthors.some(
        (ca) => ca === wa.normalizedName || ca.includes(wa.normalizedName) || wa.normalizedName.includes(ca)
      )
    );

    if (authorMatches) {
      const aliasMatch = work.titles.find(
        (t) => t.isVerified && t.normalizedTitle === normalizedCandTitle
      );
      if (aliasMatch) {
        const userEntry = userEntries.find((e) => e.workId === work.workId);
        const existingEd = candidateIsbn13
          ? work.editions.find((e) => getCanonicalIsbn13(e.primaryIsbn || e.canonicalIsbn13) === candidateIsbn13)
          : null;

        const hasMeaningfulEditionData = Boolean(
          candidateIsbn13 ||
            candidate.publisher ||
            (candidate.publicationYear && candidate.publicationYear > 1000) ||
            (candidate.editionIdentifiers && candidate.editionIdentifiers.length > 0)
        );

        let outcome: ResolutionOutcome;
        if (!userEntry) {
          outcome = 'already_owned_edition';
        } else if (existingEd && userEntry.ownedEditionIds.includes(existingEd.id)) {
          outcome = 'already_in_library';
        } else if (hasMeaningfulEditionData && (!existingEd || !userEntry.ownedEditionIds.includes(existingEd.id))) {
          outcome = 'existing_work_new_edition';
        } else {
          outcome = 'already_in_library';
        }

        return {
          outcome,
          workId: work.workId,
          editionId: existingEd?.id,
          userLibraryEntryId: userEntry?.entryId,
          existingStatus: userEntry?.status,
          confidence: 0.98,
          matchedEvidence: 'verified_title_alias',
          matchedTitle: work.canonicalTitle,
          warnings,
          candidate,
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 4: Exact normalized title plus compatible author
  // -------------------------------------------------------------------------
  for (const work of existingWorks) {
    const titleMatches =
      work.normalizedCanonicalTitle === normalizedCandTitle ||
      work.titles.some((t) => t.normalizedTitle === normalizedCandTitle);

    if (titleMatches) {
      const authorMatches =
        normalizedCandAuthors.length === 0 ||
        work.authors.length === 0 ||
        work.authors.some((wa) =>
          normalizedCandAuthors.some(
            (ca) => ca === wa.normalizedName || ca.includes(wa.normalizedName) || wa.normalizedName.includes(ca)
          )
        );

      if (authorMatches) {
        const userEntry = userEntries.find((e) => e.workId === work.workId);

        // Check if candidate matches an existing edition of this work
        const existingEd = candidateIsbn13
          ? work.editions.find((e) => getCanonicalIsbn13(e.primaryIsbn || e.canonicalIsbn13) === candidateIsbn13)
          : null;

        const hasMeaningfulEditionData = Boolean(
          candidateIsbn13 ||
            candidate.publisher ||
            (candidate.publicationYear && candidate.publicationYear > 1000) ||
            (candidate.editionIdentifiers && candidate.editionIdentifiers.length > 0)
        );

        let outcome: ResolutionOutcome;
        if (!userEntry) {
          outcome = 'already_owned_edition';
        } else if (existingEd && userEntry.ownedEditionIds.includes(existingEd.id)) {
          outcome = 'already_in_library';
        } else if (hasMeaningfulEditionData && (!existingEd || !userEntry.ownedEditionIds.includes(existingEd.id))) {
          outcome = 'existing_work_new_edition';
        } else {
          outcome = 'already_in_library';
        }

        return {
          outcome,
          workId: work.workId,
          editionId: existingEd?.id,
          userLibraryEntryId: userEntry?.entryId,
          existingStatus: userEntry?.status,
          confidence: 0.95,
          matchedEvidence: 'exact_title_author',
          matchedTitle: work.canonicalTitle,
          warnings,
          candidate,
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 5: Conservative typo-tolerant same-language match (1-char typo)
  // -------------------------------------------------------------------------
  for (const work of existingWorks) {
    const workTitle = work.normalizedCanonicalTitle;
    if (workTitle && normalizedCandTitle && workTitle.length >= 4 && normalizedCandTitle.length >= 4) {
      const dist = calculateLevenshteinDistance(normalizedCandTitle, workTitle);
      if (dist === 1) {
        // Author MUST match strongly for 1-char typo auto-resolution
        const authorMatches =
          normalizedCandAuthors.length > 0 &&
          work.authors.length > 0 &&
          work.authors.some((wa) =>
            normalizedCandAuthors.some((ca) => ca === wa.normalizedName)
          );

        if (authorMatches) {
          const userEntry = userEntries.find((e) => e.workId === work.workId);
          return {
            outcome: userEntry ? 'already_in_library' : 'already_owned_edition',
            workId: work.workId,
            userLibraryEntryId: userEntry?.entryId,
            existingStatus: userEntry?.status,
            confidence: 0.90,
            matchedEvidence: 'high_fuzzy_title_author',
            matchedTitle: work.canonicalTitle,
            warnings: [`Resolved 1-character title typo: "${trimmedTitle}" -> "${work.canonicalTitle}"`],
            candidate,
          };
        } else {
          // Author missing or non-exact -> flag as ambiguous!
          return {
            outcome: 'ambiguous_same_work',
            workId: work.workId,
            confidence: 0.70,
            matchedEvidence: 'ambiguous_same_work',
            matchedTitle: work.canonicalTitle,
            warnings: ['Possible title typo but author evidence requires user verification.'],
            candidate,
          };
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 6: Past User Match Decision check (Same Work / Different Work)
  // -------------------------------------------------------------------------
  for (const dec of pastDecisions) {
    if (
      dec.candidateNormalizedTitle === normalizedCandTitle &&
      (!dec.candidateNormalizedAuthor || dec.candidateNormalizedAuthor === primaryAuthor)
    ) {
      if (dec.decision === 'same_work') {
        const userEntry = userEntries.find((e) => e.workId === dec.workId1);
        return {
          outcome: userEntry ? 'already_in_library' : 'already_owned_edition',
          workId: dec.workId1,
          userLibraryEntryId: userEntry?.entryId,
          existingStatus: userEntry?.status,
          confidence: 0.99,
          matchedEvidence: 'cross_language_verified',
          warnings: ['Resolved via past user Same Work decision.'],
          candidate,
        };
      } else if (dec.decision === 'different_work') {
        // User previously declared this candidate is a DIFFERENT work! Don't match!
        continue;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Tier 7: Default New Work
  // -------------------------------------------------------------------------
  return {
    outcome: 'new_work',
    confidence: 1.0,
    matchedEvidence: 'different_work',
    warnings: [],
    candidate,
  };
}
