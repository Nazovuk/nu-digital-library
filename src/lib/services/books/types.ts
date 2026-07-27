/**
 * Book Metadata Provider Types — NU Digital Library
 */

export type BookProviderType = 'google_books' | 'open_library' | 'manual';

export type BookCandidateConfidence = 'high' | 'medium' | 'low';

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
  provider: 'google_books' | 'open_library';
  providerId: string;
  editionKey: string | null;
  sourceUrl: string | null;
  confidence: BookCandidateConfidence;
  matchReasons: string[];
};

export type IdentifiedBookSelection = {
  provider: BookProviderType;
  providerId?: string;
  selectedIsbn?: string | null;
  status: 'read' | 'reading' | 'want_to_read';
  userCapturedCoverPath?: string | null;
  overrideTitle?: string | null;
  overrideAuthor?: string | null;
};

export type AddIdentifiedBookResult = {
  success: boolean;
  entryId?: string;
  bookId?: string;
  created?: boolean;
  alreadyInLibrary?: boolean;
  error?: string;
};
