import { describe, expect, it } from 'vitest';
import {
  areAllMetadataProvidersUnavailable,
  buildMetadataEnrichmentPlan,
  mapProviderSubjectsToGenres,
  type EnrichmentProviderAttempt,
  type MetadataEnrichmentContext,
} from '@/lib/services/books/metadata-enrichment';
import type { BookCandidate } from '@/lib/services/books/types';

const context = (overrides: Partial<MetadataEnrichmentContext> = {}): MetadataEnrichmentContext => ({
  entryId: '40000000-0000-4000-8000-000000000001',
  userId: '10000000-0000-4000-8000-000000000001',
  workId: '20000000-0000-4000-8000-000000000001',
  bookId: '30000000-0000-4000-8000-000000000001',
  title: 'İnsan Sonrası',
  authors: ['Rosi Braidotti'],
  subtitle: null,
  description: null,
  publisher: null,
  publicationYear: null,
  language: null,
  primaryIsbn: '9786055029272',
  coverUrl: null,
  coverSource: null,
  coverStoragePath: null,
  ...overrides,
});

const candidate = (overrides: Partial<BookCandidate> = {}): BookCandidate => ({
  title: 'İnsan Sonrası',
  subtitle: 'İnsanlık Sonrasına Giriş',
  authors: ['Rosi Braidotti'],
  description: 'İnsan sonrası düşüncenin sınırlarını inceleyen gerçek bir açıklama metnidir.',
  publicationYear: 2014,
  publishedDate: '2014',
  publisher: 'Kolektif Kitap',
  language: 'tr',
  isbn10: null,
  isbn13: '9786055029272',
  coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
  provider: 'google_books',
  providerId: 'google-insan-sonrasi',
  editionKey: null,
  sourceUrl: 'https://books.google.test/insan-sonrasi',
  confidence: 'high',
  matchType: 'exact_isbn',
  matchReasons: ['Exact ISBN match'],
  subjects: [],
  ...overrides,
});

const attempts = (...candidates: BookCandidate[]): EnrichmentProviderAttempt[] => [
  { provider: 'google_books', status: 'available', candidates },
  { provider: 'open_library', status: 'available', candidates: [] },
  { provider: 'isbndb', status: 'skipped', candidates: [] },
];

describe('V1.2D canonical metadata enrichment planning', () => {
  it('is a no-op when no reliable missing metadata exists', () => {
    const current = context({
      subtitle: 'Existing subtitle',
      description: 'An existing genuine description with enough detail.',
      publisher: 'Existing Publisher',
      publicationYear: 2014,
      language: 'tr',
      coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
    });
    const plan = buildMetadataEnrichmentPlan(current, attempts(candidate({ subjects: [] })));
    expect(plan.fields).toEqual({});
    expect(plan.genres).toEqual([]);
  });

  it('fills a missing subtitle from matching Work evidence', () => {
    expect(buildMetadataEnrichmentPlan(context(), attempts(candidate())).fields.subtitle)
      .toBe('İnsanlık Sonrasına Giriş');
  });

  it('replaces a synthetic description with genuine provider text', () => {
    const plan = buildMetadataEnrichmentPlan(
      context({ description: 'İnsan Sonrası - Rosi Braidotti (Kolektif Kitap, 2014)' }),
      attempts(candidate())
    );
    expect(plan.fields.description).toContain('gerçek bir açıklama');
  });

  it('fills missing edition metadata only for the exact physical ISBN', () => {
    const plan = buildMetadataEnrichmentPlan(context(), attempts(candidate()));
    expect(plan.fields).toMatchObject({
      publisher: 'Kolektif Kitap',
      publication_year: 2014,
      language: 'tr',
    });
  });

  it('proposes a valid cover for a structurally invalid current cover', () => {
    const plan = buildMetadataEnrichmentPlan(
      context({ coverUrl: 'https://images.openlibrary.org/b/id/broken-L.jpg' }),
      attempts(candidate())
    );
    expect(plan.coverCandidate?.providerId).toBe('google-insan-sonrasi');
    expect(plan.fields.cover_url).toContain('covers.openlibrary.org');
  });

  it('preserves a valid existing cover', () => {
    const plan = buildMetadataEnrichmentPlan(
      context({ coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg' }),
      attempts(candidate())
    );
    expect(plan.fields.cover_url).toBeUndefined();
    expect(plan.coverCandidate).toBeNull();
  });

  it('preserves a user-uploaded cover even when its URL is unusual', () => {
    const plan = buildMetadataEnrichmentPlan(
      context({ coverUrl: 'https://storage.example.test/custom.jpg', coverSource: 'user_upload', coverStoragePath: 'owner/custom.jpg' }),
      attempts(candidate())
    );
    expect(plan.fields.cover_url).toBeUndefined();
  });

  it('never includes title, author, ISBN, Work or preferred-edition mutations', () => {
    const plan = buildMetadataEnrichmentPlan(context(), attempts(candidate()));
    expect(Object.keys(plan.fields)).not.toEqual(expect.arrayContaining([
      'title', 'authors', 'primary_isbn', 'work_id', 'preferred_edition_id',
    ]));
  });

  it('preserves all stronger non-empty canonical metadata', () => {
    const plan = buildMetadataEnrichmentPlan(
      context({
        subtitle: 'Confirmed Subtitle',
        description: 'A confirmed genuine description with sufficient detail.',
        publisher: 'Confirmed Publisher',
        publicationYear: 2013,
        language: 'tr',
      }),
      attempts(candidate({ publisher: 'Different Publisher', publicationYear: 2014 }))
    );
    expect(plan.fields.subtitle).toBeUndefined();
    expect(plan.fields.description).toBeUndefined();
    expect(plan.fields.publisher).toBeUndefined();
    expect(plan.fields.publication_year).toBeUndefined();
    expect(plan.fields.language).toBeUndefined();
  });

  it('rejects edition-specific fields from a different ISBN', () => {
    const plan = buildMetadataEnrichmentPlan(
      context(),
      attempts(candidate({ isbn13: '9780132350884', publisher: 'Wrong Edition Publisher' }))
    );
    expect(plan.fields.publisher).toBeUndefined();
    expect(plan.fields.publication_year).toBeUndefined();
    expect(plan.fields.language).toBeUndefined();
    expect(plan.fields.cover_url).toBeUndefined();
    expect(plan.rejectedReasons).toContain('different_edition_isbn');
  });

  it('rejects candidates whose canonical title/author identity disagrees', () => {
    const plan = buildMetadataEnrichmentPlan(
      context(),
      attempts(candidate({ title: 'Another Work', authors: ['Another Author'] }))
    );
    expect(plan.fields).toEqual({});
    expect(plan.rejectedReasons).toContain('canonical_identity_mismatch');
  });

  it('requires exact ISBN evidence when the canonical Work has no known author', () => {
    const withoutAuthor = context({ authors: [], primaryIsbn: null });
    const plan = buildMetadataEnrichmentPlan(
      withoutAuthor,
      attempts(candidate({ matchType: 'work_level', isbn13: null }))
    );
    expect(plan.fields).toEqual({});
    expect(plan.rejectedReasons).toContain('canonical_identity_mismatch');
  });

  it('resolves multiple-provider disagreement deterministically by provider priority', () => {
    const plan = buildMetadataEnrichmentPlan(context(), [
      { provider: 'open_library', status: 'available', candidates: [candidate({ provider: 'open_library', providerId: 'ol-1', publisher: 'Open Publisher' })] },
      { provider: 'google_books', status: 'available', candidates: [candidate({ publisher: 'Google Publisher' })] },
    ]);
    expect(plan.fields.publisher).toBe('Google Publisher');
    expect(plan.fieldEvidence.find((item) => item.fieldName === 'publisher')?.sourceProvider)
      .toBe('google_books');
  });

  it('allows safe partial success when one provider is unavailable', () => {
    const plan = buildMetadataEnrichmentPlan(context(), [
      { provider: 'google_books', status: 'unavailable', candidates: [] },
      { provider: 'open_library', status: 'available', candidates: [candidate({ provider: 'open_library', providerId: 'ol-1' })] },
    ]);
    expect(plan.fields.publisher).toBe('Kolektif Kitap');
  });

  it('distinguishes all-provider failure from a truthful no-result response', () => {
    expect(areAllMetadataProvidersUnavailable([
      { provider: 'google_books', status: 'unavailable', candidates: [] },
      { provider: 'open_library', status: 'unavailable', candidates: [] },
      { provider: 'isbndb', status: 'skipped', candidates: [] },
    ])).toBe(true);
    expect(areAllMetadataProvidersUnavailable([
      { provider: 'google_books', status: 'available', candidates: [] },
      { provider: 'open_library', status: 'unavailable', candidates: [] },
    ])).toBe(false);
  });
});

describe('V1.2D deterministic Genre intelligence', () => {
  it('maps controlled provider subjects and ignores noisy taxonomy', () => {
    const mapped = mapProviderSubjectsToGenres(candidate({
      subjects: ['Fiction / Science Fiction / General', 'English literature', 'General'],
    }));
    expect(mapped.map((genre) => genre.name)).toEqual(['Science Fiction']);
  });

  it('supports multiple useful Genres without duplicate rows', () => {
    const mapped = mapProviderSubjectsToGenres(candidate({
      subjects: ['Science Fiction', 'Science Fiction', 'Dystopian', 'Social Science / Philosophy'],
    }));
    expect(mapped.map((genre) => genre.name)).toEqual(['Science Fiction', 'Dystopian', 'Philosophy']);
  });

  it('retains provider subject, confidence and mapping strategy as provenance', () => {
    const [genre] = mapProviderSubjectsToGenres(candidate({ subjects: ['Dystopian'] }));
    expect(genre.evidence).toMatchObject({
      sourceProvider: 'google_books',
      sourceValue: 'Dystopian',
      confidence: 'high',
      mappingStrategy: 'controlled_exact_subject_v1',
    });
  });

  it('does not fabricate a Genre without deterministic evidence', () => {
    expect(mapProviderSubjectsToGenres(candidate({ subjects: ['General', 'Juvenile Fiction'] })))
      .toEqual([]);
  });
});
