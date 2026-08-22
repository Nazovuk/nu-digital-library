import { z } from 'zod';
import { LIBRARY_EXPORT_MARKER, LIBRARY_EXPORT_VERSION, safePortableCoverUrl } from '@/lib/export/library-export-portability';
import { normalizeIsbn } from '@/lib/services/books/isbn';

export const LIBRARY_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const LIBRARY_IMPORT_MAX_BOOKS = 1_000;
export const LIBRARY_IMPORT_MAX_NOTES_PER_BOOK = 100;
export const LIBRARY_IMPORT_MAX_QUOTES_PER_BOOK = 100;

export type LibraryImportErrorCode =
  | 'unsupported_file'
  | 'file_too_large'
  | 'invalid_json'
  | 'invalid_structure'
  | 'unsupported_version';

export type LibraryImportItemStatus =
  | 'new'
  | 'already_present'
  | 'merge'
  | 'review_required'
  | 'invalid'
  | 'imported'
  | 'merged'
  | 'failed';

export type NormalizedImportNote = { body: string; createdAt: string; updatedAt: string };
export type NormalizedImportQuote = { text: string; location: string | null; createdAt: string; updatedAt: string };

export type NormalizedImportBook = {
  sourceIndex: number;
  title: string;
  subtitle: string | null;
  authors: string[];
  edition: {
    isbn13: string | null;
    isbn10: string | null;
    publisher: string | null;
    publicationYear: number | null;
    language: string | null;
    description: string | null;
    coverUrl: string | null;
  };
  status: 'read' | 'reading' | 'want_to_read' | 'to_buy';
  addedAt: string;
  startedAt: string | null;
  readAt: string | null;
  rating: number | null;
  categories: string[];
  genres: string[];
  importedSharedState: boolean;
  notes: NormalizedImportNote[];
  quotes: NormalizedImportQuote[];
};

export type InvalidImportItem = {
  sourceIndex: number;
  title: string;
  author: string | null;
  isbn13: string | null;
  reason: 'malformed_book';
};

export type ParsedLibraryImport = {
  exportedAt: string;
  totalBooks: number;
  books: NormalizedImportBook[];
  invalidItems: InvalidImportItem[];
};

export type LibraryImportParseResult =
  | { success: true; value: ParsedLibraryImport }
  | { success: false; error: LibraryImportErrorCode };

const timestamp = z.string().datetime({ offset: true });
const lifecycleDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nullableTrimmed = (max: number) => z.string().trim().min(1).max(max).nullable();

const noteSchema = z.object({
  body: z.string().trim().min(1).max(10_000),
  createdAt: timestamp,
  updatedAt: timestamp,
}).strict().refine((value) => Date.parse(value.updatedAt) >= Date.parse(value.createdAt), { path: ['updatedAt'] });

const quoteSchema = z.object({
  text: z.string().trim().min(1).max(5_000),
  location: nullableTrimmed(200),
  createdAt: timestamp,
  updatedAt: timestamp,
}).strict().refine((value) => Date.parse(value.updatedAt) >= Date.parse(value.createdAt), { path: ['updatedAt'] });

const bookSchema = z.object({
  title: z.string().trim().min(1).max(1_000),
  subtitle: nullableTrimmed(1_000),
  authors: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  edition: z.object({
    isbn13: z.string().trim().max(32).nullable(),
    isbn10: z.string().trim().max(32).nullable(),
    publisher: nullableTrimmed(500),
    publicationYear: z.number().int().min(1_000).max(2_100).nullable(),
    language: nullableTrimmed(10),
    description: nullableTrimmed(50_000),
    coverUrl: z.string().trim().max(2_048).nullable(),
  }).strict(),
  status: z.enum(['read', 'reading', 'want_to_read', 'to_buy']),
  addedAt: timestamp,
  startedAt: lifecycleDate.nullable(),
  readAt: lifecycleDate.nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  categories: z.array(z.string().trim().min(1).max(60)).max(100),
  genres: z.array(z.string().trim().min(1).max(80)).max(100),
  isShared: z.boolean(),
  notes: z.array(noteSchema).max(LIBRARY_IMPORT_MAX_NOTES_PER_BOOK),
  quotes: z.array(quoteSchema).max(LIBRARY_IMPORT_MAX_QUOTES_PER_BOOK),
}).strict().refine((value) => value.status !== 'read' || value.readAt !== null, { path: ['readAt'] });

const envelopeSchema = z.object({
  format: z.literal(LIBRARY_EXPORT_MARKER),
  version: z.literal(LIBRARY_EXPORT_VERSION),
  exportedAt: timestamp,
  library: z.object({
    bookCount: z.number().int().min(0).max(LIBRARY_IMPORT_MAX_BOOKS),
    books: z.array(z.unknown()).max(LIBRARY_IMPORT_MAX_BOOKS),
  }).strict(),
}).strict();

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function hasDangerousObjectKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(hasDangerousObjectKey);
  return Object.entries(value).some(([key, nested]) => DANGEROUS_KEYS.has(key) || hasDangerousObjectKey(nested));
}

function collapseWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function uniqueNames(values: string[], max: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = collapseWhitespace(value).slice(0, max);
    const key = normalized.toLocaleLowerCase('und');
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

function normalizePortableIsbn(isbn13: string | null, isbn10: string | null) {
  const from13 = isbn13 ? normalizeIsbn(isbn13) : null;
  const from10 = isbn10 ? normalizeIsbn(isbn10) : null;
  if (from13 && !from13.isValid) return null;
  if (from10 && !from10.isValid) return null;
  const canonical13 = from13?.canonicalIsbn13 || from10?.canonicalIsbn13 || null;
  if (from13?.canonicalIsbn13 && from10?.canonicalIsbn13 && from13.canonicalIsbn13 !== from10.canonicalIsbn13) return null;
  return { isbn13: canonical13, isbn10: from10?.isbn10 || from13?.isbn10 || null };
}

function noteIdentity(note: NormalizedImportNote): string {
  return `${collapseWhitespace(note.body).toLocaleLowerCase('und')}\u0000${note.createdAt}`;
}

function quoteIdentity(quote: NormalizedImportQuote): string {
  return `${collapseWhitespace(quote.text).toLocaleLowerCase('und')}\u0000${collapseWhitespace(quote.location || '').toLocaleLowerCase('und')}\u0000${quote.createdAt}`;
}

function dedupeBy<T>(values: T[], identity: (value: T) => string): T[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = identity(value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function invalidItem(sourceIndex: number, value: unknown): InvalidImportItem {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const edition = record.edition && typeof record.edition === 'object' && !Array.isArray(record.edition)
    ? record.edition as Record<string, unknown>
    : {};
  return {
    sourceIndex,
    title: typeof record.title === 'string' && record.title.trim() ? record.title.trim().slice(0, 1_000) : `Book ${sourceIndex + 1}`,
    author: Array.isArray(record.authors) && typeof record.authors[0] === 'string' ? record.authors[0].trim().slice(0, 500) : null,
    isbn13: typeof edition.isbn13 === 'string' ? edition.isbn13.trim().slice(0, 32) : null,
    reason: 'malformed_book',
  };
}

export function parseLibraryImport(raw: string): LibraryImportParseResult {
  if (new TextEncoder().encode(raw).byteLength > LIBRARY_IMPORT_MAX_BYTES) {
    return { success: false, error: 'file_too_large' };
  }
  if (raw.includes('\uFFFD')) return { success: false, error: 'invalid_structure' };

  let unknownDocument: unknown;
  try {
    unknownDocument = JSON.parse(raw);
  } catch {
    return { success: false, error: 'invalid_json' };
  }

  if (hasDangerousObjectKey(unknownDocument)) return { success: false, error: 'invalid_structure' };
  if (!unknownDocument || typeof unknownDocument !== 'object' || Array.isArray(unknownDocument)) {
    return { success: false, error: 'invalid_structure' };
  }

  const marker = (unknownDocument as Record<string, unknown>).format;
  const version = (unknownDocument as Record<string, unknown>).version;
  if (marker !== LIBRARY_EXPORT_MARKER) return { success: false, error: 'unsupported_file' };
  if (version !== LIBRARY_EXPORT_VERSION) return { success: false, error: 'unsupported_version' };

  const envelope = envelopeSchema.safeParse(unknownDocument);
  if (!envelope.success || envelope.data.library.bookCount !== envelope.data.library.books.length) {
    return { success: false, error: 'invalid_structure' };
  }

  const books: NormalizedImportBook[] = [];
  const invalidItems: InvalidImportItem[] = [];

  envelope.data.library.books.forEach((candidate, sourceIndex) => {
    const parsed = bookSchema.safeParse(candidate);
    if (!parsed.success) {
      invalidItems.push(invalidItem(sourceIndex, candidate));
      return;
    }
    const isbn = normalizePortableIsbn(parsed.data.edition.isbn13, parsed.data.edition.isbn10);
    if (!isbn) {
      invalidItems.push(invalidItem(sourceIndex, candidate));
      return;
    }

    const notes = dedupeBy(parsed.data.notes.map((note) => ({ ...note, body: note.body.trim() })), noteIdentity);
    const quotes = dedupeBy(parsed.data.quotes.map((quote) => ({ ...quote, text: quote.text.trim(), location: quote.location?.trim() || null })), quoteIdentity);

    books.push({
      sourceIndex,
      title: collapseWhitespace(parsed.data.title),
      subtitle: parsed.data.subtitle ? collapseWhitespace(parsed.data.subtitle) : null,
      authors: uniqueNames(parsed.data.authors, 500),
      edition: {
        ...isbn,
        publisher: parsed.data.edition.publisher ? collapseWhitespace(parsed.data.edition.publisher) : null,
        publicationYear: parsed.data.edition.publicationYear,
        language: parsed.data.edition.language ? collapseWhitespace(parsed.data.edition.language).toLocaleLowerCase('und') : null,
        description: parsed.data.edition.description?.trim() || null,
        coverUrl: safePortableCoverUrl(parsed.data.edition.coverUrl),
      },
      status: parsed.data.status,
      addedAt: parsed.data.addedAt,
      startedAt: parsed.data.startedAt,
      readAt: parsed.data.readAt,
      rating: parsed.data.rating,
      categories: uniqueNames(parsed.data.categories, 60),
      genres: uniqueNames(parsed.data.genres, 80),
      importedSharedState: parsed.data.isShared,
      notes,
      quotes,
    });
  });

  return {
    success: true,
    value: {
      exportedAt: envelope.data.exportedAt,
      totalBooks: envelope.data.library.bookCount,
      books,
      invalidItems,
    },
  };
}

export function libraryImportRpcBooks(books: NormalizedImportBook[]) {
  return books.map(({ sourceIndex, ...book }) => ({ sourceIndex, ...book }));
}
