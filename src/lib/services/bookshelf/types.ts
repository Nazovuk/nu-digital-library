/**
 * Bookshelf Scan Data Models & 3-Stage Architecture Types — NU Digital Library
 * Stages: VisionDetection -> CatalogueResolution -> LibraryPreflight
 */

import type { BookCandidate, BookProviderType, MatchType } from '../books/types';
import type { Database } from '@/types/database';
import type { ValidatedCoverEvidence } from './cover-gate';

export type BookStatus = Database['public']['Enums']['book_status'];

export interface NormalizedBox {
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

// Stage 1: Vision Detection (Physical OCR Layer)
export type VisionDetection = {
  detectionId: string;
  spineIndex: number;
  rawTitle: string | null;
  rawAuthor: string | null;
  visibleText: string;
  boundingBox: NormalizedBox;
  spineCropDataUrl: string;
  visionConfidence: number;
};

// Stage 2: Catalogue Resolution (Metadata Layer)
export type ResolutionStatus = 'verified' | 'possible' | 'unresolved';

export type CatalogueResolution = {
  detectionId: string;
  resolvedTitle: string | null;
  resolvedAuthor: string | null;
  provider: BookProviderType | null;
  providerRecordId: string | null;
  isbn10: string | null;
  isbn13: string | null;
  coverEvidence: ValidatedCoverEvidence | null;
  metadataConfidence: number;
  resolutionStatus: ResolutionStatus;
  recoveryNote?: string;
};

// Stage 3: Library Preflight (Library Classification Layer)
export type LibraryPreflightClassification =
  | 'new_work'
  | 'already_in_library'
  | 'existing_work_new_edition'
  | 'already_owned_edition'
  | 'needs_same_work_decision'
  | 'invalid';

export type LibraryPreflight = {
  detectionId: string;
  workId: string | null;
  editionId: string | null;
  userLibraryEntryId: string | null;
  classification: LibraryPreflightClassification;
  existingStatus: BookStatus | null;
  reason: string;
};

export type CompositeConfidenceLabel =
  | 'Verified match'
  | 'Likely match'
  | 'Needs review'
  | 'Unresolved';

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

export interface MatchingEvidence {
  visionTextScore: number;
  titleAgreementScore: number;
  authorAgreementScore: number;
  providerMatchScore: number;
  coverConsistencyScore: number;
  boundingBoxQualityScore: number;
  finalConfidence: number;
  corroborationCategory: 'confident' | 'possible' | 'needs_review';
  compositeLabel: CompositeConfidenceLabel;
  reviewStatus: SpineReviewStatus;
}

export type SpineBoundingBox = NormalizedBox;

export interface DetectedSpine {
  id: string; // Stable local spine ID, e.g. "spine-1"
  visionDetection?: VisionDetection;
  catalogueResolution?: CatalogueResolution;
  libraryPreflight?: LibraryPreflight;
  boundingBox: NormalizedBox;
  croppedSpineDataUrl: string;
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
  provenance: string;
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
  shelfRowCrop?: NormalizedBox | null;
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
