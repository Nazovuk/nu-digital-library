import { describe, it, expect } from 'vitest';
import {
  resolveWorkIdentity,
  type ExistingWorkRecord,
  type UserLibraryWorkState,
  type UserMatchDecision,
} from '@/lib/services/catalog/work-resolver';

describe('Work Resolver Unit Tests', () => {
  const sampleWork: ExistingWorkRecord = {
    workId: 'work-111',
    canonicalTitle: 'Thinking, Fast and Slow',
    normalizedCanonicalTitle: 'thinking fast and slow',
    authors: [{ id: 'auth-1', name: 'Daniel Kahneman', normalizedName: 'daniel kahneman' }],
    titles: [
      { title: 'Thinking, Fast and Slow', normalizedTitle: 'thinking fast and slow', isVerified: true },
    ],
    workIdentifiers: [{ source: 'open_library', type: 'open_library_work_id', value: 'OL16053331W' }],
    editions: [
      {
        id: 'ed-111',
        primaryIsbn: '9780307476463',
        canonicalIsbn13: '9780307476463',
        publisher: 'Farrar, Straus and Giroux',
        publicationYear: 2011,
        language: 'en',
        editionIdentifiers: [{ type: 'isbn_13', value: '9780307476463' }],
      },
    ],
  };

  const userEntry: UserLibraryWorkState = {
    workId: 'work-111',
    entryId: 'entry-111',
    status: 'read',
    ownedEditionIds: ['ed-111'],
  };

  it('resolves exact ISBN-10 to existing ISBN-13 edition and work', () => {
    const res = resolveWorkIdentity(
      {
        title: 'Thinking Fast and Slow',
        authors: ['Daniel Kahneman'],
        isbn10: '0307476463',
      },
      [sampleWork],
      [userEntry]
    );

    expect(res.outcome).toBe('already_in_library');
    expect(res.workId).toBe('work-111');
    expect(res.editionId).toBe('ed-111');
    expect(res.matchedEvidence).toBe('exact_edition_identifier');
  });

  it('resolves exact title and author to existing work as new edition when ISBN differs', () => {
    const res = resolveWorkIdentity(
      {
        title: 'Thinking, Fast and Slow',
        authors: ['Daniel Kahneman'],
        isbn13: '9780141033570', // UK Paperback ISBN
        publisher: 'Penguin Books',
        publicationYear: 2012,
      },
      [sampleWork],
      [userEntry]
    );

    expect(res.outcome).toBe('existing_work_new_edition');
    expect(res.workId).toBe('work-111');
    expect(['verified_title_alias', 'exact_title_author']).toContain(res.matchedEvidence);
  });

  it('resolves 1-character typo e.g. Bazen Olmaz vs Bazan Olmaz when author matches strongly', () => {
    const typoWork: ExistingWorkRecord = {
      workId: 'work-typo',
      canonicalTitle: 'Bazen Olmaz',
      normalizedCanonicalTitle: 'bazen olmaz',
      authors: [{ id: 'auth-2', name: 'Nil Karaibrahimgil', normalizedName: 'nil karaibrahimgil' }],
      titles: [{ title: 'Bazen Olmaz', normalizedTitle: 'bazen olmaz', isVerified: true }],
      workIdentifiers: [],
      editions: [],
    };

    const res = resolveWorkIdentity(
      {
        title: 'Bazan Olmaz',
        authors: ['Nil Karaibrahimgil'],
      },
      [typoWork],
      []
    );

    expect(res.outcome).toBe('already_owned_edition');
    expect(res.workId).toBe('work-typo');
    expect(res.matchedEvidence).toBe('high_fuzzy_title_author');
  });

  it('flags 1-character typo as ambiguous if author evidence is missing or conflicting', () => {
    const typoWork: ExistingWorkRecord = {
      workId: 'work-typo',
      canonicalTitle: 'Bazen Olmaz',
      normalizedCanonicalTitle: 'bazen olmaz',
      authors: [{ id: 'auth-2', name: 'Nil Karaibrahimgil', normalizedName: 'nil karaibrahimgil' }],
      titles: [{ title: 'Bazen Olmaz', normalizedTitle: 'bazen olmaz', isVerified: true }],
      workIdentifiers: [],
      editions: [],
    };

    const res = resolveWorkIdentity(
      {
        title: 'Bazan Olmaz',
        authors: ['Another Unknown Author'],
      },
      [typoWork],
      []
    );

    expect(res.outcome).toBe('ambiguous_same_work');
    expect(res.matchedEvidence).toBe('ambiguous_same_work');
  });

  it('resolves unverified translation e.g. Hızlı ve Yavaş Düşünme via past user decision', () => {
    const decision: UserMatchDecision = {
      workId1: 'work-111',
      workId2: 'work-tr',
      candidateNormalizedTitle: 'hizli ve yavas dusunme',
      candidateNormalizedAuthor: 'daniel kahneman',
      decision: 'same_work',
    };

    const res = resolveWorkIdentity(
      {
        title: 'Hızlı ve Yavaş Düşünme',
        authors: ['Daniel Kahneman'],
      },
      [sampleWork],
      [userEntry],
      [decision]
    );

    expect(res.outcome).toBe('already_in_library');
    expect(res.workId).toBe('work-111');
  });
});
