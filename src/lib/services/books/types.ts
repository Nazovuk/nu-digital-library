/**
 * Book Metadata Provider Types & Interfaces — NU Digital Library
 */

export type BookProviderType = 'internal' | 'internal_catalog' | 'google_books' | 'open_library' | 'isbndb' | 'manual';

export type BookCandidateConfidence = 'high' | 'medium' | 'low';

export type MatchType =
  | 'exact_isbn'
  | 'exact_provider_edition'
  | 'probable_edition'
  | 'work_level'
  | 'manual';

export type BookCandidate = {
  title: string;
  subtitle: string | null;
  authors: string[];
  description: string | null;
  publicationYear: number | null;
  publishedDate: string | null;
  publisher: string | null;
  language: string | null;
  isbn10: string | null;
  isbn13: string | null;
  coverUrl: string | null;
  provider: BookProviderType;
  providerId: string;
  editionKey: string | null;
  sourceUrl: string | null;
  confidence: BookCandidateConfidence;
  matchType: MatchType;
  matchReasons: string[];
  subjects?: string[];
  metadataConfirmedByUser?: boolean;
};

export interface BookMetadataProvider {
  id: BookProviderType;
  enabled: boolean;

  lookupByIsbn(isbn13: string): Promise<BookCandidate[]>;

  searchByTitleAuthor(input: {
    title: string;
    author?: string | null;
    language?: string | null;
  }): Promise<BookCandidate[]>;
}

export type IdentifiedBookSelection = {
  provider: BookProviderType;
  providerId?: string;
  selectedIsbn?: string | null;
  status: 'read' | 'reading' | 'want_to_read' | 'to_buy';
  readingStatus?: 'read' | 'reading' | 'want_to_read' | 'to_buy';
  readAt?: string | null;
  candidate?: BookCandidate;
  userCapturedCoverPath?: string | null;
  candidateCoverUrl?: string | null;
  overrideTitle?: string | null;
  overrideAuthor?: string | null;
  matchType?: MatchType;
};

export type AddIdentifiedBookResult = {
  success: boolean;
  entryId?: string;
  bookId?: string;
  created?: boolean;
  alreadyInLibrary?: boolean;
  coverImportFailed?: boolean;
  error?: string;
};

export type BarcodeResolutionContext = {
  scannedIsbn13: string;
  scannedIsbn10?: string | null;
  resolvedWorkId?: string | null;
  resolvedTitle?: string | null;
  resolvedAuthor?: string | null;
  source: 'barcode';
  identityLocked: true;
};

export type BarcodeWorkFallbackResult = {
  providerCandidate: BookCandidate;
  lockedScannedIsbn13: string;
  lockedScannedIsbn10?: string | null;
  matchLevel:
    | 'exact_edition'
    | 'equivalent_isbn'
    | 'exact_work_fallback'
    | 'fuzzy_work_fallback';
  requiresUserConfirmation: boolean;
};

export type SingleCoverVisualAnalysis = {
  title: string | null;
  author: string | null;
  translator: string | null;
  publisher: string | null;
  language?: string | null;
  isFrontCover?: boolean | null;
  visibleText: string[];
  confidence: number;
};

export type SingleCoverIdentityEvidence = {
  visual: SingleCoverVisualAnalysis | null;
  ocr: {
    rawText: string;
    lines: string[];
    confidence: number;
  };
  userCorrections: {
    title?: string;
    author?: string;
    translator?: string;
  };
  final: {
    title: string | null;
    author: string | null;
    translator: string | null;
    confidence: number;
  };
};
