import { describe, it, expect, vi } from 'vitest';
import { addIdentifiedBookAction } from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';

vi.mock('next/cache', () => ({
  revalidatePath: () => {},
}));

// Mock Supabase server client for testing server actions in isolation
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: { id: 'test-user-uuid-1234' } },
        error: null,
      }),
    },
    rpc: async (funcName: string, params: Record<string, unknown>) => {
      void params;
      if (funcName === 'add_identified_book_to_library') {
        return { data: 'test-entry-uuid-5678', error: null };
      }
      return { data: null, error: new Error(`Unknown RPC: ${funcName}`) };
    },
  }),
}));

describe('P0 Ingest & Add Candidate Regression Test Suite', () => {
  describe('TEST A — Direct Barcode Exact ISBN Add', () => {
    it('successfully validates and persists a direct barcode candidate with exact ISBN', async () => {
      const selection = {
        provider: 'google_books' as const,
        selectedIsbn: '9780670919536',
        status: 'want_to_read' as const,
        overrideTitle: 'The Personal MBA',
        overrideAuthor: 'Josh Kaufman',
        candidate: {
          title: 'The Personal MBA',
          authors: ['Josh Kaufman'],
          publisher: 'Portfolio',
          publicationYear: 2010,
          language: 'eng',
          isbn13: '9780670919536',
          coverUrl: 'https://books.google.com/books/content?id=test&printsec=frontcover&img=1',
          provider: 'google_books',
        } as BookCandidate,
      };

      const result = await addIdentifiedBookAction(selection);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST B — Barcode -> Cover Recovery Add', () => {
    it('successfully validates and persists cover recovery candidate with original scanned ISBN', async () => {
      const selection = {
        provider: 'google_books' as const,
        selectedIsbn: '9786056492556',
        status: 'reading' as const,
        overrideTitle: 'The Prisoner of Zenda',
        overrideAuthor: 'Anthony Hope',
        candidate: {
          title: 'The Prisoner of Zenda',
          authors: ['Anthony Hope'],
          publicationYear: 1894,
          language: 'eng',
          coverUrl: 'https://openlibrary.org/b/id/12345-L.jpg',
          provider: 'open_library',
        } as BookCandidate,
      };

      const result = await addIdentifiedBookAction(selection);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST C — Standalone Cover Add (No ISBN)', () => {
    it('successfully validates cover candidate without inventing fake ISBN', async () => {
      const selection = {
        provider: 'google_books' as const,
        selectedIsbn: null,
        status: 'read' as const,
        candidateCoverUrl: 'https://openlibrary.org/b/id/99999-L.jpg',
        overrideTitle: 'Kürk Mantolu Madonna',
        overrideAuthor: 'Sabahattin Ali',
        candidate: {
          title: 'Kürk Mantolu Madonna',
          authors: ['Sabahattin Ali'],
          coverUrl: 'https://openlibrary.org/b/id/99999-L.jpg',
          provider: 'google_books',
        } as BookCandidate,
      };

      const result = await addIdentifiedBookAction(selection);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST D — Search Selected Result Add', () => {
    it('successfully validates user-selected search candidate from BookCandidateConfirmation payload', async () => {
      // EXACT PAYLOAD shape sent by BookCandidateConfirmation UI component
      const uiPayload = {
        provider: 'google_books' as const,
        providerId: 'google_123',
        selectedIsbn: '9780141036144',
        status: 'want_to_read' as const,
        userCapturedCoverPath: null,
        candidateCoverUrl: 'https://books.google.com/cover.jpg',
        overrideTitle: '1984',
        overrideAuthor: 'George Orwell',
        candidate: {
          title: '1984',
          authors: ['George Orwell'],
          publisher: 'Secker & Warburg',
          publicationYear: 1949,
          language: 'eng',
          isbn13: '9780141036144',
          coverUrl: 'https://books.google.com/cover.jpg',
          provider: 'google_books',
        } as BookCandidate,
      };

      const result = await addIdentifiedBookAction(uiPayload);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST G — İnsan Sonrası Physical Production Candidate Add Regression', () => {
    it('successfully validates and persists İnsan Sonrası candidate when Add is pressed', async () => {
      const insanSonrasiCandidate = {
        title: 'İnsan Sonrası',
        authors: ['Rosi Braidotti'],
        publisher: 'Kolektif Kitap',
        publicationYear: 2014,
        language: 'tur',
        isbn13: '9786055029272',
        coverUrl: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
        provider: 'google_books',
        confidence: 'high',
      } as unknown as BookCandidate;

      // Payload built by UI when user clicks "Add to My Library"
      const uiSelection = {
        candidate: insanSonrasiCandidate,
        provider: insanSonrasiCandidate.provider,
        providerId: insanSonrasiCandidate.providerId,
        selectedIsbn: insanSonrasiCandidate.isbn13,
        status: 'want_to_read' as const,
        userCapturedCoverPath: null,
        candidateCoverUrl: insanSonrasiCandidate.coverUrl,
        overrideTitle: insanSonrasiCandidate.title,
        overrideAuthor: insanSonrasiCandidate.authors[0],
      };

      const result = await addIdentifiedBookAction(uiSelection);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST H — War Horse Search Selection Add Regression', () => {
    it('successfully validates War Horse search candidate when selected by user', async () => {
      const warHorseCandidate = {
        title: 'War Horse',
        authors: ['Michael Morpurgo'],
        publisher: 'Scholastic',
        publicationYear: 1982,
        language: 'eng',
        isbn13: '9780439796644',
        coverUrl: 'https://books.google.com/war_horse_cover.jpg',
        provider: 'google_books',
      } as unknown as BookCandidate;

      const uiSelection = {
        candidate: warHorseCandidate,
        provider: warHorseCandidate.provider,
        selectedIsbn: warHorseCandidate.isbn13,
        status: 'want_to_read' as const,
        candidateCoverUrl: warHorseCandidate.coverUrl,
        overrideTitle: warHorseCandidate.title,
        overrideAuthor: warHorseCandidate.authors[0],
      };

      const result = await addIdentifiedBookAction(uiSelection);
      expect(result.success).toBe(true);
      expect(result.entryId).toBe('test-entry-uuid-5678');
    });
  });

  describe('TEST I — Malformed / Tampered Candidate Rejection', () => {
    it('strictly rejects empty or titleless candidate selection', async () => {
      const malformedPayload = {
        provider: 'google_books' as const,
        status: 'want_to_read' as const,
        overrideTitle: '',
        overrideAuthor: '',
      };

      const result = await addIdentifiedBookAction(malformedPayload);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Invalid candidate selection.');
    });
  });
});
