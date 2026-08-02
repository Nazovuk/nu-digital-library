/**
 * Bookshelf Scan Data Models & Types — NU Digital Library
 * Models: BookshelfScanSession, DetectedSpine, SpineTextBlock, BookshelfCandidate, ConfirmedBookshelfBook
 */

import type { BookCandidate, BookProviderType, MatchType } from '../books/types';
import type { Database } from '@/types/database';

export type BookStatus = Database['public']['Enums']['book_status'];

export interface SpineBoundingBox {
  x: number; // Percentage 0–100 relative to original image width
  y: number; // Percentage 0–100 relative to original image height
  width: number; // Percentage 0–100 relative to original image width
  height: number; // Percentage 0–100 relative to original image height
  isFallback?: boolean;
}

export interface SpineTextBlock {
  text: string;
  confidence: number;
  rotation: 0 | 90 | 270 | 180;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

export interface BookshelfCandidate extends BookCandidate {
  score: number; // 0–100 ranking score
}

export type SpineReviewStatus =
  | 'ready_to_add'
  | 'needs_review'
  | 'already_in_library'
  | 'multiple_matches'
  | 'unresolved';

export interface SpineUserCorrections {
  title?: string;
  author?: string;
  isbn?: string;
  publisher?: string;
  language?: string;
  status?: BookStatus;
  userCoverPath?: string | null;
  forceNoCover?: boolean;
}

export type LibraryClassification =
  | 'new_work'
  | 'already_in_library'
  | 'new_edition'
  | 'needs_same_work_decision';

export interface MatchingEvidence {
  visionTextScore: number;
  titleAgreementScore: number;
  authorAgreementScore: number;
  providerMatchScore: number;
  coverConsistencyScore: number;
  boundingBoxQualityScore: number;
  finalConfidence: number;
  corroborationCategory: 'confident' | 'possible' | 'needs_review';
  reviewStatus: SpineReviewStatus;
}

export interface ReviewCandidate {
  matchingEvidence: MatchingEvidence;
  libraryClassification: LibraryClassification;
  pendingReadingStatus: BookStatus;
  isSelected: boolean;
}

export interface DetectedSpine {
  id: string; // Stable local spine ID, e.g. "spine-1"
  boundingBox: SpineBoundingBox;
  croppedSpineDataUrl: string; // Cropped image for visual identification on review screen
  ocrRawText: string;
  ocrCleanText: string;
  detectedTitle: string;
  detectedAuthor: string;
  detectedPublisher: string;
  detectedIsbn: string | null;
  ocrConfidence: number;
  candidates: BookshelfCandidate[];
  selectedCandidate: BookshelfCandidate | null;
  userCorrections: SpineUserCorrections;
  isSelectedForBatch: boolean;
  reviewStatus: SpineReviewStatus;
  duplicateWarning?: string | null;
  alreadyInLibraryEntryId?: string | null;
  provenance: string; // Explanation of match source & confidence inputs
}

export type ScanProcessingStage =
  | 'capturing'
  | 'preparing_image'
  | 'cropping_shelf'
  | 'detecting_spines'
  | 'adjusting_spines'
  | 'reading_spines'
  | 'finding_matches'
  | 'ready_for_review'
  | 'completed';

export interface BookshelfScanSession {
  id: string;
  createdAt: number;
  updatedAt: number;
  originalImagePreviewUrl: string | null;
  shelfRowCrop?: SpineBoundingBox | null;
  stage: ScanProcessingStage;
  spines: DetectedSpine[];
  defaultStatus: BookStatus;
  totalSpinesDetected: number;
  unresolvedCount: number;
}

export interface ConfirmedBookshelfBook {
  spineId: string;
  title: string;
  authorName: string;
  isbn?: string | null;
  publisher?: string | null;
  publicationYear?: number | null;
  language?: string | null;
  status: BookStatus;
  provider: BookProviderType;
  providerId?: string;
  matchType: MatchType;
  candidateCoverUrl?: string | null;
  userCapturedCoverPath?: string | null;
  forceNoCover?: boolean;
}

export interface BatchAddBookshelfResult {
  success: boolean;
  totalAdded: number;
  totalDuplicatesSkipped: number;
  addedEntryIds: string[];
  failedSpineIds: string[];
  errors: string[];
}
