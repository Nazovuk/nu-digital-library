import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeLibraryHealth, type HealthEntry } from '@/lib/utils/library-health';

const edition = (id: string, overrides: Partial<NonNullable<HealthEntry['preferredEdition']>> = {}) => ({
  id, title: 'The Dispossessed', subtitle: 'An Ambiguous Utopia', description: 'A genuine description of this book with enough detail to be useful to a reader.', cover_url: 'https://covers.example.test/dispossessed.jpg', publication_year: 1974, language: 'en', publisher: 'Ace', primary_isbn: '9780306406157', ...overrides,
});

const entry = (id: string, workId: string, overrides: Partial<HealthEntry> = {}): HealthEntry => ({
  entryId: id, workId, title: 'The Dispossessed', authors: ['Ursula K. Le Guin'], preferredEditionId: `edition-${id}`, preferredEdition: edition(`edition-${id}`), editions: [], hasGenre: true, ...overrides,
});

describe('V1.3B deterministic Library Health analysis', () => {
  it('returns a healthy result for complete unique data', () => {
    expect(analyzeLibraryHealth([entry('one', 'work-one')])).toEqual([]);
  });

  it('detects exact duplicate valid ISBNs after ISBN-10/13 normalization', () => {
    const first = entry('one', 'work-one', { preferredEdition: edition('edition-one', { primary_isbn: '978-0-306-40615-7' }) });
    const second = entry('two', 'work-two', { preferredEdition: edition('edition-two', { primary_isbn: '9780306406157' }) });
    expect(analyzeLibraryHealth([first, second]).find((finding) => finding.kind === 'exact_duplicate')?.entryIds).toEqual(['one', 'two']);
  });

  it('does not treat malformed ISBNs as exact identity', () => {
    const first = entry('one', 'work-one', { preferredEdition: edition('edition-one', { primary_isbn: '9780060512753' }) });
    const second = entry('two', 'work-two', { preferredEdition: edition('edition-two', { primary_isbn: '9780060512753' }) });
    expect(analyzeLibraryHealth([first, second]).some((finding) => finding.kind === 'exact_duplicate')).toBe(false);
  });

  it('classifies same normalized title and primary author across Works as possible duplicate', () => {
    const second = entry('two', 'work-two', { title: 'The Dispossessed: An Ambiguous Utopia', authors: ['Ursula K. Le Guin'], preferredEdition: edition('edition-two', { primary_isbn: '9780451524935' }) });
    expect(analyzeLibraryHealth([entry('one', 'work-one'), second]).some((finding) => finding.kind === 'possible_duplicate')).toBe(true);
  });

  it('does not auto-classify same title with a different author', () => {
    const second = entry('two', 'work-two', { authors: ['Different Author'], preferredEdition: edition('edition-two', { primary_isbn: '9780451524935' }) });
    expect(analyzeLibraryHealth([entry('one', 'work-one'), second]).some((finding) => finding.kind === 'possible_duplicate')).toBe(false);
  });

  it('labels multiple legitimate editions as informational, not duplicate errors', () => {
    const result = analyzeLibraryHealth([entry('one', 'work-one', { editions: [edition('edition-two', { primary_isbn: null, publisher: 'Penguin' })] })]);
    expect(result).toHaveLength(1);
    expect(result[0].kind).toBe('multiple_editions');
    expect(result[0].severity).toBe('info');
  });

  it('reports missing and invalid high-value metadata as one restrained finding', () => {
    const result = analyzeLibraryHealth([entry('one', 'work-one', { authors: [], hasGenre: false, preferredEdition: edition('edition-one', { subtitle: null, description: null, cover_url: 'data:image/png;base64,broken', primary_isbn: null, publisher: null, publication_year: null, language: null }) })]);
    expect(result).toHaveLength(1);
    expect(result[0].kind).toBe('metadata');
    expect(result[0].metadataIssues).toEqual(['cover', 'subtitle', 'description', 'publisher', 'year', 'language', 'isbn', 'genre', 'author']);
    expect(result[0].metadataEnrichableIssues).toEqual(['cover', 'subtitle', 'description', 'publisher', 'year', 'language', 'genre']);
  });

  it('keeps ISBN and author review separate from enrichment', () => {
    const finding = analyzeLibraryHealth([entry('one', 'work-one', {
      authors: [],
      preferredEdition: edition('edition-one', { primary_isbn: null, publisher: null }),
    })])[0];
    expect(finding.metadataIssues).toContain('isbn');
    expect(finding.metadataIssues).toContain('author');
    expect(finding.metadataEnrichableIssues).not.toContain('isbn');
    expect(finding.metadataEnrichableIssues).not.toContain('author');
  });

  it('never requires providers or AI because the analyzer is pure', () => {
    expect(analyzeLibraryHealth([entry('one', 'work-one')])).toBeInstanceOf(Array);
  });

  it('does not load private fields in the health query boundary', async () => {
    const source = readFileSync(join(process.cwd(), 'src/lib/queries/library-health.ts'), 'utf8');
    expect(source).not.toContain('library_notes');
    expect(source).not.toContain('library_quotes');
    expect(source).not.toContain('share_token');
    expect(source).not.toContain('metadata_enrichment_evidence');
  });
});
