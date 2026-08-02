/**
 * Batch Payload & Summary Builder — NU Digital Library
 * Pure helper function shared by the review UI confirmation modal and batch submission.
 * Guarantees modal summary and submitted payload read from the exact same state source.
 */

import type { ConfirmedBookshelfBook, DetectedSpine, BookStatus } from './types';
import { validateCandidateCover, isValidLibraryCoverUrl } from './cover-gate';

export type CandidateBatchOutcome =
  | 'added_new_work'
  | 'already_in_library'
  | 'linked_new_edition'
  | 'already_owned_edition'
  | 'needs_same_work_decision'
  | 'rejected_missing_cover'
  | 'rejected_invalid'
  | 'failed';

export interface BatchItemSummary {
  spineId: string;
  title: string;
  authorName: string;
  status: BookStatus;
  isAlreadyInLibrary: boolean;
  isNewWork: boolean;
  hasValidCover: boolean;
  coverUrl: string | null;
  proposedOutcome: CandidateBatchOutcome;
  confirmedBook: ConfirmedBookshelfBook;
}

export interface BatchPayloadSummary {
  totalSelected: number;
  newWorksCount: number;
  existingWorksCount: number;
  needsDecisionCount: number;
  rejectedMissingCoverCount: number;
  statusGroupedCounts: Record<BookStatus, number>;
  confirmedBooks: ConfirmedBookshelfBook[];
  items: BatchItemSummary[];
  isValidForSubmission: boolean;
  submissionError?: string;
}

export function buildBatchPayloadAndSummary(
  spines: DetectedSpine[],
  defaultStatus: BookStatus = 'want_to_read'
): BatchPayloadSummary {
  const selectedSpines = spines.filter((s) => s.isSelectedForBatch);

  const statusGroupedCounts: Record<BookStatus, number> = {
    read: 0,
    reading: 0,
    want_to_read: 0,
    to_buy: 0,
  };

  const confirmedBooks: ConfirmedBookshelfBook[] = [];
  const items: BatchItemSummary[] = [];

  let newWorksCount = 0;
  let existingWorksCount = 0;
  let needsDecisionCount = 0;
  let rejectedMissingCoverCount = 0;

  for (const spine of selectedSpines) {
    const cand = spine.selectedCandidate;
    const title = (spine.userCorrections.title || cand?.title || spine.detectedTitle || '').trim();
    const authorName = (spine.userCorrections.author || cand?.authors[0] || spine.detectedAuthor || 'Unknown Author').trim();
    const isbn = spine.userCorrections.isbn || cand?.isbn13 || spine.detectedIsbn || null;
    const publisher = spine.userCorrections.publisher || cand?.publisher || spine.detectedPublisher || null;
    const language = spine.userCorrections.language || cand?.language || null;

    // Explicit status materialization
    const status: BookStatus = spine.userCorrections.status || defaultStatus || 'want_to_read';

    // Validate Cover with full title and author evidence
    const coverValidation = validateCandidateCover(
      cand,
      spine.userCorrections.userCoverPath,
      title,
      authorName
    );
    const candidateCoverUrl = coverValidation.coverUrl;
    const hasValidCover = coverValidation.isValid;

    const isAlreadyInLibrary = spine.reviewStatus === 'already_in_library';
    const isAmbiguousCollision = Boolean(spine.duplicateWarning && !spine.alreadyInLibraryEntryId);
    const isNewEdition = cand?.provider === 'internal_catalog';
    const isNewWork = !isAlreadyInLibrary && !isAmbiguousCollision && !isNewEdition;

    let proposedOutcome: CandidateBatchOutcome = 'added_new_work';

    if (isAlreadyInLibrary) {
      proposedOutcome = 'already_in_library';
      existingWorksCount++;
    } else if (isAmbiguousCollision) {
      proposedOutcome = 'needs_same_work_decision';
      needsDecisionCount++;
    } else if (isNewEdition) {
      proposedOutcome = 'linked_new_edition';
    } else if (isNewWork) {
      if (!hasValidCover) {
        proposedOutcome = 'rejected_missing_cover';
        rejectedMissingCoverCount++;
      } else {
        proposedOutcome = 'added_new_work';
        newWorksCount++;
        statusGroupedCounts[status] = (statusGroupedCounts[status] || 0) + 1;
      }
    }

    const confirmedBook: ConfirmedBookshelfBook = {
      spineId: spine.id,
      title,
      authorName,
      isbn,
      publisher,
      publicationYear: cand?.publicationYear || null,
      language,
      status,
      provider: cand ? cand.provider : 'manual',
      providerId: cand?.providerId,
      matchType: cand ? cand.matchType : 'manual',
      candidateCoverUrl: isValidLibraryCoverUrl(candidateCoverUrl) ? candidateCoverUrl : null,
      userCapturedCoverPath: spine.userCorrections.userCoverPath || null,
      forceNoCover: spine.userCorrections.forceNoCover || false,
    };

    confirmedBooks.push(confirmedBook);

    items.push({
      spineId: spine.id,
      title,
      authorName,
      status,
      isAlreadyInLibrary,
      isNewWork,
      hasValidCover,
      coverUrl: candidateCoverUrl,
      proposedOutcome,
      confirmedBook,
    });
  }

  let isValidForSubmission = true;
  let submissionError: string | undefined;

  if (selectedSpines.length === 0) {
    isValidForSubmission = false;
    submissionError = 'No candidates selected for batch processing.';
  } else if (rejectedMissingCoverCount > 0) {
    isValidForSubmission = false;
    submissionError = `${rejectedMissingCoverCount} new ${
      rejectedMissingCoverCount === 1 ? 'work requires' : 'works require'
    } a validated cover before processing.`;
  }

  return {
    totalSelected: selectedSpines.length,
    newWorksCount,
    existingWorksCount,
    needsDecisionCount,
    rejectedMissingCoverCount,
    statusGroupedCounts,
    confirmedBooks,
    items,
    isValidForSubmission,
    submissionError,
  };
}
