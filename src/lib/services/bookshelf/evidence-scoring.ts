/**
 * Evidence-Based Candidate Scoring & Corroboration Engine — NU Digital Library
 * Replaces direct Gemini confidence inheritance with multi-component evidence scoring and hard caps.
 */

import { normalizeTurkishText, isSearchableBookText } from '../books/normalization';
import type { BookCandidate } from '../books/types';
import type { SpineReviewStatus } from './types';

const COMMON_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'to', 'for', 'with', 'by',
  'bir', 've', 'ile', 'de', 'da', 'bu', 'su', 'her', 'i', 'ii', 'iii', 'iv', 'v'
]);

export interface ComponentEvidenceScores {
  visionTextScore: number;
  titleAgreementScore: number;
  authorAgreementScore: number;
  providerMatchScore: number;
  coverConsistencyScore: number;
  boundingBoxQualityScore: number;
  finalConfidence: number;
  corroborationCategory: 'confident' | 'possible' | 'needs_review';
  reviewStatus: SpineReviewStatus;
  classificationOutcome: 'new_work' | 'already_in_library' | 'new_edition' | 'needs_decision' | 'unresolved';
}

export function computeEvidenceScore(
  detectedTitle: string,
  detectedAuthor: string,
  candidate: BookCandidate | null,
  geminiRawConfidence: number = 80,
  isAlreadyInLibrary: boolean = false,
  isAmbiguousDuplicate: boolean = false
): ComponentEvidenceScores {
  const normTitle = normalizeTurkishText(detectedTitle || '');
  const normAuthor = normalizeTurkishText(detectedAuthor || '');

  // 1. Vision Text Quality Score
  let visionTextScore = Math.min(100, Math.max(0, geminiRawConfidence));
  if (!isSearchableBookText(detectedTitle)) {
    visionTextScore = Math.min(visionTextScore, 30);
  }

  // 2. Title & Author Agreement Scores
  let titleAgreementScore = 0;
  let authorAgreementScore = 0;
  let providerMatchScore = 0;
  const coverConsistencyScore = candidate?.coverUrl ? 85 : 40;
  const boundingBoxQualityScore = 90;

  if (candidate) {
    const candTitle = normalizeTurkishText(candidate.title || '');
    const candAuthors = candidate.authors.map(normalizeTurkishText).join(' ');

    const detWords = normTitle.replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '').split(/\s+/).filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
    const candWords = candTitle.replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '').split(/\s+/).filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
    const titleMatches = detWords.filter((w) => candWords.includes(w));

    if (candTitle === normTitle) {
      titleAgreementScore = 100;
    } else if (candTitle.includes(normTitle) || normTitle.includes(candTitle)) {
      titleAgreementScore = 80;
    } else if (detWords.length > 0) {
      titleAgreementScore = Math.round((titleMatches.length / detWords.length) * 75);
    }

    if (normAuthor && normAuthor.length >= 3) {
      const detAuthWords = normAuthor.replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '').split(/\s+/).filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
      const candAuthWords = candAuthors.replace(/[^\w\sçğıöşüÇĞİÖŞÜ]/g, '').split(/\s+/).filter((w) => w.length >= 3 && !COMMON_STOPWORDS.has(w));
      const authMatches = detAuthWords.filter((w) => candAuthWords.includes(w));

      if (candAuthors.includes(normAuthor) || normAuthor.includes(candAuthors)) {
        authorAgreementScore = 100;
      } else if (authMatches.length > 0) {
        authorAgreementScore = 75;
      } else {
        authorAgreementScore = 10; // Author conflict!
      }
    } else {
      authorAgreementScore = 50; // Missing author on detection
    }

    if (candidate.matchType === 'exact_isbn') {
      providerMatchScore = 100;
    } else if (candidate.provider === 'internal_catalog') {
      providerMatchScore = 90;
    } else {
      providerMatchScore = 70;
    }
  }

  // 3. Compute Weighted Initial Confidence
  let rawConfidence = 0;
  if (!candidate) {
    rawConfidence = Math.round(visionTextScore * 0.5);
  } else {
    rawConfidence = Math.round(
      titleAgreementScore * 0.45 +
      authorAgreementScore * 0.30 +
      providerMatchScore * 0.15 +
      coverConsistencyScore * 0.10
    );
  }

  // 4. Apply Hard Caps
  let cap = 100;

  // Cap 1: Author Conflict (detected author vs candidate author mismatch)
  if (candidate && normAuthor.length >= 3 && authorAgreementScore <= 15) {
    cap = Math.min(cap, 35);
  }

  // Cap 2: Missing author and no ISBN / Work ID
  if (!candidate?.isbn13 && (!normAuthor || normAuthor.length < 3)) {
    cap = Math.min(cap, 60);
  }

  // Cap 3: Title-only fuzzy match
  if (candidate && titleAgreementScore < 85 && authorAgreementScore < 70 && candidate.matchType !== 'exact_isbn') {
    cap = Math.min(cap, 55);
  }

  // Cap 4: Provider result selected only by title substring
  if (candidate && titleAgreementScore <= 70 && authorAgreementScore <= 50) {
    cap = Math.min(cap, 40);
  }

  // Cap 5: No Metadata Corroboration
  if (!candidate) {
    cap = Math.min(cap, 50);
  }

  const finalConfidence = Math.min(rawConfidence, cap);

  // 5. Determine Corroboration Category & Review Status
  let corroborationCategory: 'confident' | 'possible' | 'needs_review' = 'needs_review';
  let reviewStatus: SpineReviewStatus = 'needs_review';

  if (isAlreadyInLibrary) {
    reviewStatus = 'already_in_library';
    corroborationCategory = 'confident';
  } else if (
    finalConfidence >= 75 &&
    candidate &&
    (candidate.matchType === 'exact_isbn' ||
      (titleAgreementScore >= 80 && authorAgreementScore >= 70))
  ) {
    corroborationCategory = 'confident';
    reviewStatus = 'ready_to_add';
  } else if (finalConfidence >= 40 && candidate) {
    corroborationCategory = 'possible';
    reviewStatus = 'needs_review';
  } else {
    corroborationCategory = 'needs_review';
    reviewStatus = 'needs_review';
  }

  let classificationOutcome: ComponentEvidenceScores['classificationOutcome'] = 'new_work';
  if (isAlreadyInLibrary) {
    classificationOutcome = 'already_in_library';
  } else if (isAmbiguousDuplicate) {
    classificationOutcome = 'needs_decision';
  } else if (candidate?.provider === 'internal_catalog') {
    classificationOutcome = 'new_edition';
  } else {
    classificationOutcome = 'new_work';
  }

  return {
    visionTextScore,
    titleAgreementScore,
    authorAgreementScore,
    providerMatchScore,
    coverConsistencyScore,
    boundingBoxQualityScore,
    finalConfidence,
    corroborationCategory,
    reviewStatus,
    classificationOutcome,
  };
}
