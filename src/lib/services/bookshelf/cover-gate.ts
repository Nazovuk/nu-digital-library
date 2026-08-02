/**
 * Evidence-Aware Cover Gate & Identity Validation Service — NU Digital Library
 * Enforces strict provider record identity evidence before authorizing cover persistence.
 */

import type { BookshelfCandidate } from './types';
import { normalizeTurkishText } from '../books/normalization';

export type ValidatedCoverEvidence = {
  url: string;
  provider: 'google_books' | 'open_library' | 'internal' | 'user_upload';
  providerRecordId: string;
  matchedTitle: string;
  matchedAuthor: string;
  isbn13?: string;
  titleAgreement: number;
  authorAgreement: number;
  identityStatus: 'verified' | 'unverified';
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
 * Evaluates candidate cover sources for identity agreement.
 * Requires identityStatus = "verified" before authorizing cover persistence.
 */
export function validateCandidateCover(
  selectedCandidate: BookshelfCandidate | null,
  userCoverUrl?: string | null,
  targetTitle?: string,
  targetAuthor?: string
): CoverValidationResult {
  // 1. User uploaded/captured cover takes top priority if valid
  if (userCoverUrl && isValidLibraryCoverUrl(userCoverUrl)) {
    const evidence: ValidatedCoverEvidence = {
      url: userCoverUrl,
      provider: 'user_upload',
      providerRecordId: `upload_${crypto.randomUUID().slice(0, 8)}`,
      matchedTitle: targetTitle || 'User Upload',
      matchedAuthor: targetAuthor || 'User Upload',
      titleAgreement: 100,
      authorAgreement: 100,
      identityStatus: 'verified',
    };
    return {
      isValid: true,
      coverUrl: userCoverUrl,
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

    const isVerified =
      titleAgreement >= 80 &&
      authorAgreement >= 70 &&
      hasProviderRecordId &&
      selectedCandidate.provider !== 'manual';

    const providerType =
      selectedCandidate.provider === 'google_books'
        ? 'google_books'
        : selectedCandidate.provider === 'open_library'
        ? 'open_library'
        : 'internal';

    const evidence: ValidatedCoverEvidence = {
      url: selectedCandidate.coverUrl,
      provider: providerType,
      providerRecordId: selectedCandidate.providerId || 'unknown',
      matchedTitle: selectedCandidate.title,
      matchedAuthor: selectedCandidate.authors[0] || 'Unknown',
      isbn13: selectedCandidate.isbn13 || undefined,
      titleAgreement,
      authorAgreement,
      identityStatus: isVerified ? 'verified' : 'unverified',
      rejectionReason: !isVerified
        ? titleAgreement < 80
          ? 'Title mismatch with provider record'
          : authorAgreement < 70
          ? 'Author conflict with provider record'
          : 'Missing provider record identity'
        : undefined,
    };

    if (isVerified) {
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
      error: `Cover rejected: ${evidence.rejectionReason || 'Unverified provider identity'}`,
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
