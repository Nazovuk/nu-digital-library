// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookDetailClient } from '@/components/library/book-detail-client';
import { getDictionary } from '@/lib/utils/i18n';
import type { LibraryEntryWithBook } from '@/lib/queries/library';

const mocks = vi.hoisted(() => ({
  enrich: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/actions/library', () => ({
  enrichBookMetadataAction: mocks.enrich,
  removeLibraryEntry: vi.fn(),
  toggleBookShareAction: vi.fn(),
  updateEntryReadDate: vi.fn(),
  updateEntryStartDate: vi.fn(),
  updateEntryStatus: vi.fn(),
}));

const entry: LibraryEntryWithBook = {
  id: '11111111-1111-4111-8111-111111111111',
  work_id: '22222222-2222-4222-8222-222222222222',
  status: 'want_to_read',
  started_at: null,
  read_at: null,
  added_at: '2026-08-01T10:00:00Z',
  updated_at: '2026-08-01T10:00:00Z',
  share_token: '77777777-7777-4777-8777-777777777777',
  is_shared: false,
  book: {
    id: '33333333-3333-4333-8333-333333333333',
    title: 'İnsan Sonrası',
    subtitle: null,
    description: null,
    cover_url: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
    publication_year: 2014,
    language: 'tr',
    publisher: 'Kolektif Kitap',
    primary_isbn: '9786055029272',
  },
  authors: [{ id: '44444444-4444-4444-8444-444444444444', name: 'Rosi Braidotti' }],
  categories: [],
  genres: [],
  editions: [],
};

function renderControl(locale: 'en' | 'tr' = 'en', focusMetadata = false) {
  const dict = getDictionary(locale);
  render(<BookDetailClient entry={entry} dict={dict} focusMetadata={focusMetadata} />);
  if (!focusMetadata) fireEvent.click(screen.getByTestId('metadata-disclosure-trigger'));
  return { dict, button: screen.getByTestId('find-metadata-button') };
}

describe('V1.2D Book Detail metadata enrichment UX', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('keeps the explicit 44px enrichment action inside the metadata disclosure', () => {
    const { button, dict } = renderControl();
    expect(button.textContent).toContain(dict.bookDetail.improveMetadataButton);
    expect(button.className).toContain('h-11');
    expect(button.closest('[data-testid="metadata-disclosure-panel"]')).toBeTruthy();
    expect(document.documentElement.outerHTML).not.toContain('Select Matching Catalog Candidate');
  });

  it('exposes a programmatic loading state and prevents duplicate submission', async () => {
    let resolve!: (value: unknown) => void;
    mocks.enrich.mockReturnValue(new Promise((done) => { resolve = done; }));
    const { button, dict } = renderControl();
    fireEvent.click(button);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.textContent).toContain(dict.bookDetail.enrichChecking);
    fireEvent.click(button);
    expect(mocks.enrich).toHaveBeenCalledTimes(1);
    resolve({ success: false, status: 'no_improvements', changedFields: [], genresAdded: 0 });
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain(dict.bookDetail.enrichNoImprovements));
  });

  it('announces the exact updated fields and Genre count without provider internals', async () => {
    mocks.enrich.mockResolvedValue({
      success: true,
      status: 'updated',
      changedFields: ['description', 'publisher'],
      genresAdded: 2,
    });
    const { button } = renderControl();
    fireEvent.click(button);
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Description');
    expect(status.textContent).toContain('Publisher');
    expect(status.textContent).toContain('Genre (2)');
    expect(status.textContent).not.toMatch(/google|open library|rpc|confidence/i);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it('opens metadata review focus without invoking enrichment', () => {
    const { button } = renderControl('en', true);
    expect(screen.getByTestId('metadata-disclosure-panel')).toBeTruthy();
    expect(button).toBeTruthy();
    expect(mocks.enrich).not.toHaveBeenCalled();
  });

  it('distinguishes no-improvement and provider-unavailable states in EN/TR', async () => {
    mocks.enrich.mockResolvedValueOnce({
      success: false,
      status: 'no_improvements',
      changedFields: [],
      genresAdded: 0,
    });
    let rendered = renderControl('en');
    fireEvent.click(rendered.button);
    expect((await screen.findByRole('status')).textContent).toBe(rendered.dict.bookDetail.enrichNoImprovements);
    cleanup();

    mocks.enrich.mockResolvedValueOnce({
      success: false,
      status: 'unavailable',
      changedFields: [],
      genresAdded: 0,
    });
    rendered = renderControl('tr');
    fireEvent.click(rendered.button);
    expect((await screen.findByRole('alert')).textContent).toBe(rendered.dict.bookDetail.enrichUnavailable);
    expect(screen.getByTestId('book-detail-page').className).toContain('min-w-0');
  });

  it('recovers from an action transport failure without leaving the control busy', async () => {
    mocks.enrich.mockRejectedValue(new Error('transport failed'));
    const { button, dict } = renderControl();
    fireEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toBe(dict.bookDetail.enrichError);
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBe('false');
  });
});
