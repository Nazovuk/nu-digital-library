/**
 * Bookshelf Evidence-Based Scoring & 3-Stage Resolution Engine — NU Digital Library
 * Stage 1: Vision Detection (Physical OCR)
 * Stage 2: Catalogue Resolution (Metadata Corroboration & Visual Cover Gate)
 * Stage 3: Library Preflight (8-Step Existing Work/Edition Classification)
 */

import { normalizeTurkishText } from '../books/normalization';
import { validateCandidateCover } from './cover-gate';
import { isSearchableBookText } from '../books/normalization';
import type {
  BookshelfCandidate,
  VisionDetection,
  CatalogueResolution,
  LibraryPreflight,
  MatchingEvidence,
  CompositeConfidenceLabel,
  SpineReviewStatus,
  BookStatus,
} from './types';

export interface ComponentEvidenceScores {
  visionDetection: VisionDetection;
  catalogueResolution: CatalogueResolution;
  libraryPreflight: LibraryPreflight;
  matchingEvidence: MatchingEvidence;
}

export function computeEvidenceScore(
  detectedTitle: string,
  detectedAuthor: string,
  candidate: BookshelfCandidate | null,
  ocrConfidence: number = 80,
  isAlreadyInLibrary: boolean = false,
  isAmbiguousDuplicate: boolean = false,
  detectionId: string = 'spine-1',
  existingWorkId?: string | null,
  existingEntryId?: string | null,
  existingStatus?: BookStatus | null,
  userCoverPath?: string | null
): ComponentEvidenceScores {
  const normTitle = normalizeTurkishText(detectedTitle || '');
  const normAuthor = normalizeTurkishText(detectedAuthor || '');

  let titleAgreementScore = 0;
  let authorAgreementScore = 0;
  let providerMatchScore = 0;

  if (candidate) {
    const candTitle = normalizeTurkishText(candidate.title || '');
    const candAuthors = candidate.authors.map(normalizeTurkishText).join(' ');

    if (candTitle === normTitle) {
      titleAgreementScore = 100;
    } else if (candTitle.includes(normTitle) || normTitle.includes(candTitle)) {
      titleAgreementScore = 80;
    } else {
      titleAgreementScore = 40;
    }

    if (normAuthor && normAuthor.length >= 3) {
      if (candAuthors.includes(normAuthor) || normAuthor.includes(candAuthors)) {
        authorAgreementScore = 100;
      } else {
        authorAgreementScore = 10;
      }
    } else {
      authorAgreementScore = 50;
    }

    if (candidate.matchType === 'exact_isbn') {
      providerMatchScore = 100;
    } else if (candidate.provider === 'internal_catalog') {
      providerMatchScore = 90;
    } else {
      providerMatchScore = 70;
    }
  }

  // 1. Stage 1: Physical Vision Detection
  const visionDetection: VisionDetection = {
    detectionId,
    spineIndex: 0,
    rawTitle: detectedTitle || null,
    rawAuthor: detectedAuthor || null,
    visibleText: `${detectedTitle} ${detectedAuthor}`.trim(),
    boundingBox: { x: 0, y: 0, width: 10, height: 100 },
    spineCropDataUrl: '',
    visionConfidence: ocrConfidence,
  };

  const coverEval = validateCandidateCover(candidate, userCoverPath, detectedTitle, detectedAuthor);

  let rawConfidence = 0;
  if (!candidate) {
    rawConfidence = Math.round(visionDetection.visionConfidence * 0.5);
  } else {
    rawConfidence = Math.round(
      titleAgreementScore * 0.45 +
      authorAgreementScore * 0.30 +
      providerMatchScore * 0.15 +
      (coverEval.isValid ? 90 : 40) * 0.10
    );
  }

  // Apply Hard Caps
  let cap = 100;
  if (candidate && normAuthor.length >= 3 && authorAgreementScore <= 15) cap = Math.min(cap, 35);
  if (!candidate?.isbn13 && (!normAuthor || normAuthor.length < 3)) cap = Math.min(cap, 60);
  if (candidate && titleAgreementScore < 85 && authorAgreementScore < 70 && candidate.matchType !== 'exact_isbn') cap = Math.min(cap, 55);
  if (!candidate) cap = Math.min(cap, 50);

  const finalConfidence = Math.min(rawConfidence, cap);

  let resolutionStatus: CatalogueResolution['resolutionStatus'] = 'unresolved';
  if (candidate && (candidate.matchType === 'exact_isbn' || (titleAgreementScore >= 80 && authorAgreementScore >= 70))) {
    resolutionStatus = 'verified';
  } else if (candidate || isSearchableBookText(detectedTitle)) {
    resolutionStatus = 'possible';
  }

  // 2. Stage 2: Catalogue Resolution Layer
  const catalogueResolution: CatalogueResolution = {
    detectionId,
    resolvedTitle: candidate?.title || (detectedTitle.trim() || null),
    resolvedAuthor: candidate?.authors[0] || (detectedAuthor.trim() || null),
    provider: candidate?.provider || null,
    providerRecordId: candidate?.providerId || null,
    isbn10: candidate?.isbn10 || null,
    isbn13: candidate?.isbn13 || null,
    coverEvidence: coverEval.evidence,
    metadataConfidence: finalConfidence,
    resolutionStatus,
  };

  // 3. Stage 3: Library Preflight Layer
  let preflightClassification: LibraryPreflight['classification'] = 'new_work';
  let reason = 'New work to be added';

  if (isAlreadyInLibrary || existingEntryId) {
    preflightClassification = 'already_in_library';
    reason = 'Work is already present in your personal library';
  } else if (existingWorkId) {
    preflightClassification = 'existing_work_new_edition';
    reason = 'Existing work found in your library; new edition will be linked';
  } else if (isAmbiguousDuplicate) {
    preflightClassification = 'needs_same_work_decision';
    reason = 'Possible duplicate work requires user confirmation';
  } else if (!isSearchableBookText(detectedTitle) && !candidate) {
    preflightClassification = 'invalid';
    reason = 'Unsearchable title and no candidate metadata found';
  }

  const libraryPreflight: LibraryPreflight = {
    detectionId,
    workId: existingWorkId || null,
    editionId: null,
    userLibraryEntryId: existingEntryId || null,
    classification: preflightClassification,
    existingStatus: existingStatus || null,
    reason,
  };

  // 4. Composite Confidence Label
  let compositeLabel: CompositeConfidenceLabel = 'Needs review';
  if (resolutionStatus === 'verified' || candidate?.matchType === 'exact_isbn') {
    compositeLabel = 'Verified match';
  } else if (resolutionStatus === 'possible' && finalConfidence >= 60) {
    compositeLabel = 'Likely match';
  } else if (!isSearchableBookText(detectedTitle) && !candidate) {
    compositeLabel = 'Unresolved';
  }

  let reviewStatus: SpineReviewStatus = 'needs_review';
  if (preflightClassification === 'already_in_library') {
    reviewStatus = 'already_in_library';
  } else if (compositeLabel === 'Verified match' && coverEval.isValid) {
    reviewStatus = 'ready_to_add';
  } else {
    reviewStatus = 'needs_review';
  }

  const matchingEvidence: MatchingEvidence = {
    visionTextScore: visionDetection.visionConfidence,
    titleAgreementScore,
    authorAgreementScore,
    providerMatchScore,
    coverConsistencyScore: coverEval.isValid ? 90 : 40,
    boundingBoxQualityScore: 90,
    finalConfidence,
    corroborationCategory: compositeLabel === 'Verified match' ? 'confident' : compositeLabel === 'Likely match' ? 'possible' : 'needs_review',
    compositeLabel,
    reviewStatus,
  };

  return {
    visionDetection,
    catalogueResolution,
    libraryPreflight,
    matchingEvidence,
  };
}
