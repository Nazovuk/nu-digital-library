/**
 * Evidence-Aware Cover Gate & Visual Quality Validation Service — NU Digital Library
 * Enforces strict provider record identity evidence and visual cover quality checks.
 */

import type { BookshelfCandidate } from './types';
import { normalizeTurkishText } from '../books/normalization';

export type VisualQualityStatus =
  | 'front_cover'
  | 'likely_front_cover'
  | 'interior_page'
  | 'back_cover'
  | 'placeholder'
  | 'invalid';

export type ValidatedCoverEvidence = {
  url: string;
  provider: 'internal' | 'google_books' | 'open_library' | 'user_upload';
  providerRecordId: string;
  matchedTitle: string;
  matchedAuthor: string;
  isbn13?: string;
  titleAgreement: number;
  authorAgreement: number;
  identityStatus: 'verified' | 'user_confirmed' | 'unverified';
  visualQualityStatus: VisualQualityStatus;
  width: number;
  height: number;
  aspectRatio: number;
  rejectionReason?: string;
};

/**
 * Validates whether a cover URL is a valid, persistent HTTPS external or storage cover URL.
 * Rejects base64 data URLs (spine/shelf crops), HTTP URLs, empty strings, and broken links.
 */
export function isValidLibraryCoverUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();

  // Reject data URIs (temporary canvas/spine crops)
  if (trimmed.startsWith('data:')) return false;

  // Must be secure HTTPS
  if (!trimmed.startsWith('https://')) return false;

  // Basic sanity check length and placeholder rejection
  if (trimmed.length < 12) return false;
  if (trimmed.toLowerCase().includes('placeholder_') || trimmed.toLowerCase().includes('no-cover')) return false;

  // Reject bogus non-existent domains
  if (trimmed.toLowerCase().includes('images.openlibrary.org')) return false;

  return true;
}

export interface CoverValidationResult {
  isValid: boolean;
  coverUrl: string | null;
  source: 'google_books' | 'open_library' | 'internal' | 'user_upload' | 'none';
  evidence: ValidatedCoverEvidence | null;
  error?: string;
}

/**
 * Deterministically checks visual quality of cover images based on generic, evidence-based rules.
 * Evaluates aspect ratio, placeholder flags, interior page layout heuristics, and dimensions.
 */
export function evaluateVisualQuality(
  url: string,
  imageMeta?: { width?: number; height?: number; isMonochromePageScan?: boolean; blankSpaceRatio?: number }
): { visualQualityStatus: VisualQualityStatus; aspectRatio: number; width: number; height: number; rejectionReason?: string } {
  if (!url || !isValidLibraryCoverUrl(url)) {
    return {
      visualQualityStatus: 'invalid',
      aspectRatio: 0,
      width: 0,
      height: 0,
      rejectionReason: 'Invalid or non-HTTPS cover URL',
    };
  }

  const urlLower = url.toLowerCase();

  // 1. Generic Provider Placeholder Rejection
  if (
    urlLower.includes('placeholder') ||
    urlLower.includes('nophoto') ||
    urlLower.includes('no_cover') ||
    urlLower.includes('blank_cover')
  ) {
    return {
      visualQualityStatus: 'placeholder',
      aspectRatio: 0.7,
      width: 300,
      height: 428,
      rejectionReason: 'Generic provider placeholder image',
    };
  }

  // 2. Generic Interior Title-Page / Document Scan Heuristic
  const width = imageMeta?.width || 400;
  const height = imageMeta?.height || 588;
  const aspectRatio = Number((width / height).toFixed(2));

  if (
    imageMeta?.isMonochromePageScan ||
    (imageMeta?.blankSpaceRatio && imageMeta.blankSpaceRatio > 0.65) ||
    urlLower.includes('/page/') ||
    urlLower.includes('page=') ||
    urlLower.includes('page_') ||
    urlLower.includes('/interior/') ||
    urlLower.includes('title_page')
  ) {
    return {
      visualQualityStatus: 'interior_page',
      aspectRatio,
      width,
      height,
      rejectionReason: 'Interior page scan detected (high blank margin / monochrome page layout)',
    };
  }

  // 3. Aspect Ratio Bounds Validation (Standard front covers fall between 0.55 and 0.85)
  if (aspectRatio < 0.40 || aspectRatio > 1.20) {
    return {
      visualQualityStatus: 'invalid',
      aspectRatio,
      width,
      height,
      rejectionReason: `Unusual aspect ratio (${aspectRatio}) inconsistent with standard book front covers`,
    };
  }

  return {
    visualQualityStatus: 'front_cover',
    aspectRatio,
    width,
    height,
  };
}

/**
 * Evaluates candidate cover sources for identity agreement and visual cover quality.
 * Requires identityStatus in ["verified", "user_confirmed"] AND visualQualityStatus in ["front_cover", "likely_front_cover"].
 */
export function validateCandidateCover(
  selectedCandidate: BookshelfCandidate | null,
  userCoverUrl?: string | null | { url: string; imageMeta?: { width?: number; height?: number; isMonochromePageScan?: boolean; blankSpaceRatio?: number } },
  targetTitle?: string,
  targetAuthor?: string
): CoverValidationResult {
  // Extract user upload URL and optional metadata
  const userUrlStr = typeof userCoverUrl === 'object' && userCoverUrl !== null ? userCoverUrl.url : userCoverUrl;
  const userMeta = typeof userCoverUrl === 'object' && userCoverUrl !== null ? userCoverUrl.imageMeta : undefined;

  // 1. User uploaded/captured cover evaluation
  if (userUrlStr && isValidLibraryCoverUrl(userUrlStr)) {
    const visualEval = evaluateVisualQuality(userUrlStr, userMeta);
    const isVisualValid = visualEval.visualQualityStatus === 'front_cover' || visualEval.visualQualityStatus === 'likely_front_cover';

    const evidence: ValidatedCoverEvidence = {
      url: userUrlStr,
      provider: 'user_upload',
      providerRecordId: `upload_${crypto.randomUUID().slice(0, 8)}`,
      matchedTitle: targetTitle || 'User Upload',
      matchedAuthor: targetAuthor || 'User Upload',
      titleAgreement: 100,
      authorAgreement: 100,
      identityStatus: 'user_confirmed',
      visualQualityStatus: visualEval.visualQualityStatus,
      width: visualEval.width,
      height: visualEval.height,
      aspectRatio: visualEval.aspectRatio,
      rejectionReason: visualEval.rejectionReason,
    };

    if (!isVisualValid) {
      return {
        isValid: false,
        coverUrl: userUrlStr,
        source: 'user_upload',
        evidence,
        error: visualEval.rejectionReason || `User upload failed visual quality checks (${visualEval.visualQualityStatus})`,
      };
    }

    return {
      isValid: true,
      coverUrl: userUrlStr,
      source: 'user_upload',
      evidence,
    };
  }

  // 2. Provider candidate cover validation
  if (selectedCandidate && selectedCandidate.coverUrl && isValidLibraryCoverUrl(selectedCandidate.coverUrl)) {
    const tTitle = targetTitle || selectedCandidate.title;
    const tAuthor = targetAuthor || selectedCandidate.authors[0] || '';

    const normTargetTitle = normalizeTurkishText(tTitle);
    const normCandTitle = normalizeTurkishText(selectedCandidate.title);
    const normTargetAuthor = normalizeTurkishText(tAuthor);
    const normCandAuthor = normalizeTurkishText(selectedCandidate.authors[0] || '');

    const titleMatch = normTargetTitle === normCandTitle || normCandTitle.includes(normTargetTitle) || normTargetTitle.includes(normCandTitle);
    const authorMatch = normTargetAuthor === normCandAuthor || normCandAuthor.includes(normTargetAuthor) || normTargetAuthor.includes(normCandAuthor);

    const titleAgreement = titleMatch ? 100 : 50;
    const authorAgreement = authorMatch ? 100 : 30;

    const hasProviderRecordId = Boolean(selectedCandidate.providerId && selectedCandidate.providerId.trim() !== '');

    const isIdentityVerified =
      titleAgreement >= 80 &&
      authorAgreement >= 70 &&
      hasProviderRecordId &&
      selectedCandidate.provider !== 'manual';

    const visualEval = evaluateVisualQuality(selectedCandidate.coverUrl);

    const providerType =
      selectedCandidate.provider === 'google_books'
        ? 'google_books'
        : selectedCandidate.provider === 'open_library'
        ? 'open_library'
        : 'internal';

    const isVisualValid = visualEval.visualQualityStatus === 'front_cover' || visualEval.visualQualityStatus === 'likely_front_cover';

    const isFullyValid = isIdentityVerified && isVisualValid;

    let rejectionReason: string | undefined;
    if (!isIdentityVerified) {
      rejectionReason = titleAgreement < 80
        ? 'Title mismatch with provider record'
        : authorAgreement < 70
        ? 'Author conflict with provider record'
        : 'Missing provider record identity';
    } else if (!isVisualValid) {
      rejectionReason = visualEval.rejectionReason || `Unacceptable visual cover quality (${visualEval.visualQualityStatus})`;
    }

    const evidence: ValidatedCoverEvidence = {
      url: selectedCandidate.coverUrl,
      provider: providerType,
      providerRecordId: selectedCandidate.providerId || 'unknown',
      matchedTitle: selectedCandidate.title,
      matchedAuthor: selectedCandidate.authors[0] || 'Unknown',
      isbn13: selectedCandidate.isbn13 || undefined,
      titleAgreement,
      authorAgreement,
      identityStatus: isIdentityVerified ? 'verified' : 'unverified',
      visualQualityStatus: visualEval.visualQualityStatus,
      width: visualEval.width,
      height: visualEval.height,
      aspectRatio: visualEval.aspectRatio,
      rejectionReason,
    };

    if (isFullyValid) {
      return {
        isValid: true,
        coverUrl: selectedCandidate.coverUrl,
        source: providerType,
        evidence,
      };
    }

    return {
      isValid: false,
      coverUrl: null,
      source: 'none',
      evidence,
      error: `Cover rejected: ${rejectionReason || 'Unverified provider identity or visual quality failure'}`,
    };
  }

  return {
    isValid: false,
    coverUrl: null,
    source: 'none',
    evidence: null,
    error: 'A verified persistent cover is required before adding a new work.',
  };
}
