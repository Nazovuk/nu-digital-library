/**
 * Strict Cover Gate & Validation Service — NU Digital Library
 * Enforces strict cover validation rules before creating or modifying library entries.
 */

import type { BookshelfCandidate } from './types';

/**
 * Validates whether a cover URL is a valid, persistent HTTPS external or storage cover URL.
 * Rejects base64 data URLs (spine/shelf crops), http URLs, empty strings, and broken links.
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
  source: 'google_books' | 'open_library' | 'internal_catalog' | 'user_upload' | 'none';
  error?: string;
}

/**
 * Evaluates candidate cover sources for a candidate book.
 */
export function validateCandidateCover(
  selectedCandidate: BookshelfCandidate | null,
  userCoverUrl?: string | null
): CoverValidationResult {
  // 1. User uploaded/captured cover takes top priority if valid
  if (userCoverUrl && isValidLibraryCoverUrl(userCoverUrl)) {
    return {
      isValid: true,
      coverUrl: userCoverUrl,
      source: 'user_upload',
    };
  }

  // 2. Corroborated candidate cover
  if (selectedCandidate && selectedCandidate.coverUrl && isValidLibraryCoverUrl(selectedCandidate.coverUrl)) {
    const src =
      selectedCandidate.provider === 'google_books'
        ? 'google_books'
        : selectedCandidate.provider === 'open_library'
        ? 'open_library'
        : selectedCandidate.provider === 'internal_catalog'
        ? 'internal_catalog'
        : 'none';

    return {
      isValid: true,
      coverUrl: selectedCandidate.coverUrl,
      source: src,
    };
  }

  return {
    isValid: false,
    coverUrl: null,
    source: 'none',
    error: 'A validated persistent cover is required before adding a new work.',
  };
}
