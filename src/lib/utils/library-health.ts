import { normalizeIsbn } from '@/lib/services/books/isbn';
import { normalizeAuthorName, normalizeTitleText } from '@/lib/services/catalog/normalization';
import { isValidLibraryCoverUrl } from '@/lib/services/bookshelf/cover-gate';
import { isWeakMetadataDescription } from '@/lib/services/books/metadata-quality';

export type LibraryHealthKind = 'exact_duplicate' | 'possible_duplicate' | 'multiple_editions' | 'metadata';
export type LibraryHealthSeverity = 'review' | 'info';
export type HealthMetadataIssue = 'cover' | 'subtitle' | 'description' | 'publisher' | 'year' | 'language' | 'isbn' | 'genre' | 'author';

export type HealthEdition = {
  id: string;
  title: string;
  subtitle: string | null;
  description?: string | null;
  cover_url: string | null;
  publication_year: number | null;
  language: string | null;
  publisher: string | null;
  primary_isbn: string | null;
};

export type HealthEntry = {
  entryId: string;
  workId: string;
  title: string;
  authors: string[];
  preferredEditionId: string | null;
  preferredEdition: HealthEdition | null;
  editions: HealthEdition[];
  hasGenre?: boolean;
};

export type LibraryHealthFinding = {
  id: string;
  kind: LibraryHealthKind;
  severity: LibraryHealthSeverity;
  entryIds: string[];
  title: string;
  description: string;
  action: 'review' | 'view_editions';
  entryTitles?: string[];
  metadataIssues?: HealthMetadataIssue[];
  metadataEnrichableIssues?: Exclude<HealthMetadataIssue, 'isbn' | 'author'>[];
};

function canonicalIsbn(value: string | null | undefined): string | null {
  return value ? normalizeIsbn(value).canonicalIsbn13 : null;
}

function uniqueEditions(editions: HealthEdition[]): HealthEdition[] {
  const seen = new Set<string>();
  return editions.filter((edition) => {
    const key = canonicalIsbn(edition.primary_isbn)
      ? `isbn:${canonicalIsbn(edition.primary_isbn)}`
      : `id:${edition.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function metadataIssues(entry: HealthEntry): HealthMetadataIssue[] {
  const edition = entry.preferredEdition;
  const issues: HealthMetadataIssue[] = [];
  if (!edition || !edition.cover_url || !isValidLibraryCoverUrl(edition.cover_url)) issues.push('cover');
  if (edition && !edition.subtitle?.trim()) issues.push('subtitle');
  if (edition && edition.description !== undefined && isWeakMetadataDescription(edition.description)) issues.push('description');
  if (!edition?.publisher) issues.push('publisher');
  if (!edition?.publication_year) issues.push('year');
  if (edition && !edition.language?.trim()) issues.push('language');
  if (!edition || !canonicalIsbn(edition.primary_isbn)) issues.push('isbn');
  if (entry.hasGenre === false) issues.push('genre');
  if (entry.authors.length === 0) issues.push('author');
  return issues;
}

export function analyzeLibraryHealth(entries: HealthEntry[]): LibraryHealthFinding[] {
  const findings: LibraryHealthFinding[] = [];
  const isbnGroups = new Map<string, HealthEntry[]>();
  const workGroups = new Map<string, HealthEntry[]>();

  for (const entry of entries) {
    const isbn = canonicalIsbn(entry.preferredEdition?.primary_isbn);
    if (isbn) isbnGroups.set(isbn, [...(isbnGroups.get(isbn) || []), entry]);
    workGroups.set(entry.workId, [...(workGroups.get(entry.workId) || []), entry]);
  }

  for (const [isbn, group] of isbnGroups) {
    if (group.length < 2) continue;
    findings.push({
      id: `exact-isbn-${isbn}`,
      kind: 'exact_duplicate',
      severity: 'review',
      entryIds: group.map((entry) => entry.entryId),
      title: 'Exact duplicate edition',
      description: `The same validated ISBN appears in ${group.length} library records.`,
      action: 'review',
      entryTitles: group.map((entry) => entry.title),
    });
  }

  for (const group of workGroups.values()) {
    if (group.length < 2) continue;
    findings.push({
      id: `exact-work-${group[0].workId}`,
      kind: 'exact_duplicate',
      severity: 'review',
      entryIds: group.map((entry) => entry.entryId),
      title: 'Exact duplicate work',
      description: 'More than one personal record points to the same canonical Work.',
      action: 'review',
      entryTitles: group.map((entry) => entry.title),
    });
  }

  for (let leftIndex = 0; leftIndex < entries.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < entries.length; rightIndex += 1) {
      const left = entries[leftIndex];
      const right = entries[rightIndex];
      if (left.workId === right.workId) continue;
      const sameTitle = normalizeTitleText(left.title) === normalizeTitleText(right.title) && normalizeTitleText(left.title) !== '';
      const leftAuthor = normalizeAuthorName(left.authors[0]);
      const rightAuthor = normalizeAuthorName(right.authors[0]);
      if (!sameTitle || !leftAuthor || leftAuthor !== rightAuthor) continue;
      findings.push({
        id: `possible-work-${left.entryId}-${right.entryId}`,
        kind: 'possible_duplicate',
        severity: 'review',
        entryIds: [left.entryId, right.entryId],
        title: 'Possible duplicate work',
        description: 'The title and primary author match, but the canonical Works are different. Review before taking action.',
        action: 'review',
        entryTitles: [left.title, right.title],
      });
    }
  }

  for (const entry of entries) {
    const editions = uniqueEditions([
      ...(entry.preferredEdition ? [entry.preferredEdition] : []),
      ...entry.editions,
    ]);
    if (editions.length > 1) {
      findings.push({
        id: `editions-${entry.entryId}`,
        kind: 'multiple_editions',
        severity: 'info',
        entryIds: [entry.entryId],
        title: 'Multiple editions available',
        description: 'This Work has more than one known edition. Different editions are not duplicate errors.',
        action: 'view_editions',
        entryTitles: [entry.title],
      });
    }

    const issues = metadataIssues(entry);
    if (issues.length > 0) {
      const metadataEnrichableIssues = issues.filter((issue): issue is Exclude<HealthMetadataIssue, 'isbn' | 'author'> => issue !== 'isbn' && issue !== 'author');
      findings.push({
        id: `metadata-${entry.entryId}`,
        kind: 'metadata',
        severity: 'review',
        entryIds: [entry.entryId],
        title: 'Metadata needs review',
        description: 'A small set of important edition details is missing or invalid. Review the book and use Improve Metadata if appropriate.',
        action: 'review',
        entryTitles: [entry.title],
        metadataIssues: issues,
        metadataEnrichableIssues,
      });
    }
  }

  return findings;
}
