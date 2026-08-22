import type { Database } from '@/types/database';
import { isPrivateOrReservedHost } from '@/lib/services/books/ssrf-guard';

type BookStatus = Database['public']['Enums']['book_status'];

export const LIBRARY_EXPORT_MARKER = 'nu-digital-library-export' as const;
export const LIBRARY_EXPORT_VERSION = 1 as const;

export type PortableLibraryNote = {
  body: string;
  createdAt: string;
  updatedAt: string;
};

export type PortableLibraryQuote = {
  text: string;
  location: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PortableLibraryBook = {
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
  status: BookStatus;
  addedAt: string;
  startedAt: string | null;
  readAt: string | null;
  rating: number | null;
  categories: string[];
  genres: string[];
  isShared: boolean;
  notes: PortableLibraryNote[];
  quotes: PortableLibraryQuote[];
};

export type LibraryExportDocument = {
  format: typeof LIBRARY_EXPORT_MARKER;
  version: typeof LIBRARY_EXPORT_VERSION;
  exportedAt: string;
  library: {
    bookCount: number;
    books: PortableLibraryBook[];
  };
};

export type LibraryExportSourceBook = Omit<PortableLibraryBook, 'edition' | 'categories' | 'genres' | 'notes' | 'quotes'> & {
  edition: Omit<PortableLibraryBook['edition'], 'coverUrl'> & { coverUrl: string | null };
  categories: string[];
  genres: string[];
  notes: PortableLibraryNote[];
  quotes: PortableLibraryQuote[];
};

const FORBIDDEN_URL_SECRET = /(?:token|signature|credential|secret|password|session|jwt|api[_-]?key|access[_-]?key|expires|x-amz-|x-goog-)/i;

export function safePortableCoverUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || isPrivateOrReservedHost(url.hostname)) return null;
    if (/\/storage\/v1\/object\/sign\//i.test(url.pathname)) return null;
    if ([...url.searchParams.keys()].some((key) => FORBIDDEN_URL_SECRET.test(key))) return null;
    if (FORBIDDEN_URL_SECRET.test(url.hash)) return null;
    if (/placeholder|no[_-]?cover/i.test(url.href)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function sortText(values: string[]): string[] {
  return [...values].sort((a, b) => a.localeCompare(b, 'und', { sensitivity: 'variant', numeric: true }));
}

function portableBookKey(book: PortableLibraryBook): string {
  return [book.title, book.subtitle || '', book.authors.join('\u0001'), book.edition.isbn13 || '', book.edition.isbn10 || ''].join('\u0002');
}

export function createLibraryExportDocument(
  sourceBooks: LibraryExportSourceBook[],
  exportedAt: string
): LibraryExportDocument {
  const books: PortableLibraryBook[] = sourceBooks.map((book) => ({
    title: book.title,
    subtitle: book.subtitle,
    authors: [...book.authors],
    edition: {
      isbn13: book.edition.isbn13,
      isbn10: book.edition.isbn10,
      publisher: book.edition.publisher,
      publicationYear: book.edition.publicationYear,
      language: book.edition.language,
      description: book.edition.description,
      coverUrl: safePortableCoverUrl(book.edition.coverUrl),
    },
    status: book.status,
    addedAt: book.addedAt,
    startedAt: book.startedAt,
    readAt: book.readAt,
    rating: book.rating,
    categories: sortText(book.categories),
    genres: sortText(book.genres),
    isShared: book.isShared,
    notes: book.notes
      .map((note) => ({ body: note.body, createdAt: note.createdAt, updatedAt: note.updatedAt }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.body.localeCompare(b.body, 'und')),
    quotes: book.quotes
      .map((quote) => ({ text: quote.text, location: quote.location, createdAt: quote.createdAt, updatedAt: quote.updatedAt }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.text.localeCompare(b.text, 'und')),
  }));

  books.sort((a, b) => b.addedAt.localeCompare(a.addedAt) || portableBookKey(a).localeCompare(portableBookKey(b), 'und'));

  return {
    format: LIBRARY_EXPORT_MARKER,
    version: LIBRARY_EXPORT_VERSION,
    exportedAt,
    library: { bookCount: books.length, books },
  };
}

export const LIBRARY_EXPORT_CSV_HEADERS = [
  'Title',
  'Subtitle',
  'Authors',
  'ISBN-13',
  'ISBN-10',
  'Publisher',
  'Publication Year',
  'Language',
  'Cover URL',
  'Status',
  'Added Date',
  'Started Date',
  'Read Date',
  'Rating',
  'Categories',
  'Genres',
  'Notes Count',
  'Quotes Count',
  'Shared',
] as const;

function csvCell(value: string | number | boolean | null): string {
  const text = value === null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function serializeLibraryExportCsv(document: LibraryExportDocument): string {
  const rows = document.library.books.map((book) => [
    book.title,
    book.subtitle,
    book.authors.join('; '),
    book.edition.isbn13,
    book.edition.isbn10,
    book.edition.publisher,
    book.edition.publicationYear,
    book.edition.language,
    book.edition.coverUrl,
    book.status,
    book.addedAt,
    book.startedAt,
    book.readAt,
    book.rating,
    book.categories.join('; '),
    book.genres.join('; '),
    book.notes.length,
    book.quotes.length,
    book.isShared,
  ]);

  return `\uFEFF${[
    LIBRARY_EXPORT_CSV_HEADERS.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n')}\r\n`;
}

export function libraryExportFilename(format: 'json' | 'csv', exportedAt: string): string {
  const date = /^\d{4}-\d{2}-\d{2}/.exec(exportedAt)?.[0] || 'export';
  return `nu-digital-library-${date}.${format}`;
}
