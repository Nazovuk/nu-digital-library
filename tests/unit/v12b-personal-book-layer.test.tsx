// @vitest-environment jsdom

import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntryWithBook, PersonalBookLayer, PublicOwnerProfile } from '@/lib/queries/library';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  setRating: vi.fn(),
  createNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
  createQuote: vi.fn(),
  updateQuote: vi.fn(),
  deleteQuote: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock('@/lib/actions/personal-book', () => ({
  setPersonalRatingAction: mocks.setRating,
  createPersonalNoteAction: mocks.createNote,
  updatePersonalNoteAction: mocks.updateNote,
  deletePersonalNoteAction: mocks.deleteNote,
  createPersonalQuoteAction: mocks.createQuote,
  updatePersonalQuoteAction: mocks.updateQuote,
  deletePersonalQuoteAction: mocks.deleteQuote,
}));
vi.mock('@/lib/actions/library', () => ({
  updateEntryStatus: vi.fn(),
  updateEntryStartDate: vi.fn(),
  updateEntryReadDate: vi.fn(),
  removeLibraryEntry: vi.fn(),
  toggleBookShareAction: vi.fn(),
  searchEnrichmentCandidatesAction: vi.fn(),
  enrichBookMetadataAction: vi.fn(),
}));
vi.mock('@/lib/actions/categories', () => ({
  createCategoryAction: vi.fn(),
  setEntryCategoryAction: vi.fn(),
}));

import { BookDetailClient } from '@/components/library/book-detail-client';
import { PersonalAnnotationsSection, PersonalRatingControl } from '@/components/library/personal-book-section';
import { PublicBookClient } from '@/components/library/public-book-client';
import { PublicLibraryClient } from '@/components/library/public-library-client';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');
const entry: LibraryEntryWithBook = {
  id: '11111111-1111-4111-8111-111111111111',
  work_id: '22222222-2222-4222-8222-222222222222',
  status: 'reading',
  started_at: '2026-08-10',
  read_at: null,
  added_at: '2026-08-01T10:00:00Z',
  updated_at: '2026-08-22T10:00:00Z',
  share_token: '33333333-3333-4333-8333-333333333333',
  is_shared: true,
  book: {
    id: '44444444-4444-4444-8444-444444444444',
    title: 'The Dispossessed',
    subtitle: null,
    description: 'An anarchist physicist crosses between two worlds.',
    cover_url: null,
    publication_year: 1974,
    language: 'en',
    publisher: 'Harper',
    primary_isbn: '9780061054884',
  },
  authors: [{ id: '55555555-5555-4555-8555-555555555555', name: 'Ursula K. Le Guin' }],
  categories: [],
  genres: [{ id: '66666666-6666-4666-8666-666666666666', name: 'Science Fiction', normalized_name: 'science fiction' }],
  editions: [],
};
const owner: PublicOwnerProfile = {
  id: '77777777-7777-4777-8777-777777777777',
  username: 'reader',
  public_slug: 'reader',
  full_name: 'Reader',
  avatar_url: null,
  is_public: true,
};
const initialLayer: PersonalBookLayer = {
  rating: 4,
  notes: [{ id: '81000000-0000-4000-8000-000000000001', body: 'Newest private note', created_at: '2026-08-22T11:00:00Z', updated_at: '2026-08-22T11:00:00Z' }],
  quotes: [{ id: '91000000-0000-4000-8000-000000000001', quote_text: 'Private saved quotation', location: 'Page 42', created_at: '2026-08-22T11:00:00Z', updated_at: '2026-08-22T11:00:00Z' }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setRating.mockImplementation(async (_entryId: string, rating: number | null) => ({ success: true, data: { rating } }));
  mocks.createNote.mockResolvedValue({ success: true, data: { id: '81000000-0000-4000-8000-000000000002', body: 'Created note', created_at: '2026-08-22T12:00:00Z', updated_at: '2026-08-22T12:00:00Z' } });
  mocks.updateNote.mockResolvedValue({ success: true, data: { ...initialLayer.notes[0], body: 'Edited note' } });
  mocks.deleteNote.mockResolvedValue({ success: true });
  mocks.createQuote.mockResolvedValue({ success: true, data: { id: '91000000-0000-4000-8000-000000000002', quote_text: 'Created quote', location: 'Chapter 2', created_at: '2026-08-22T12:00:00Z', updated_at: '2026-08-22T12:00:00Z' } });
  mocks.updateQuote.mockResolvedValue({ success: true, data: { ...initialLayer.quotes[0], quote_text: 'Edited quote', location: null } });
  mocks.deleteQuote.mockResolvedValue({ success: true });
});

afterEach(() => cleanup());

describe('V1.2B personal book layer', () => {
  it('12. renders no fabricated rating and exposes five keyboard-focusable choices', () => {
    render(<PersonalRatingControl entryId={entry.id} initialRating={null} dict={dict} />);
    expect(screen.getByTestId('personal-rating-control')).toHaveAttribute('data-rating', 'none');
    const choice = screen.getByRole('button', { name: 'Set rating to 5 of 5' });
    choice.focus();
    expect(document.activeElement).toBe(choice);
    expect(screen.getAllByRole('button', { name: /Set rating to/ })).toHaveLength(5);
  });

  it('13–15. sets, changes, and clears the owner rating', async () => {
    render(<PersonalRatingControl entryId={entry.id} initialRating={null} dict={dict} />);
    fireEvent.click(screen.getByTestId('rating-5'));
    await waitFor(() => expect(mocks.setRating).toHaveBeenCalledWith(entry.id, 5));
    fireEvent.click(screen.getByTestId('rating-3'));
    await waitFor(() => expect(mocks.setRating).toHaveBeenCalledWith(entry.id, 3));
    fireEvent.click(screen.getByTestId('clear-rating-button'));
    await waitFor(() => expect(mocks.setRating).toHaveBeenCalledWith(entry.id, null));
  });

  it('16–17. keeps Notes collapsed and reveals existing content only on request', () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={initialLayer} dict={dict} />);
    expect(screen.getByTestId('notes-disclosure')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Newest private note')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('notes-disclosure'));
    expect(screen.getByText('Newest private note')).toBeInTheDocument();
  });

  it('18–19. keeps Quotes collapsed and reveals quote and optional location on request', () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={initialLayer} dict={dict} />);
    expect(screen.getByTestId('quotes-disclosure')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Private saved quotation/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quotes-disclosure'));
    expect(screen.getByText(/Private saved quotation/)).toBeInTheDocument();
    expect(screen.getByText('Page 42')).toBeInTheDocument();
  });

  it('20. creates a non-empty Note through the production component', async () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={{ ...initialLayer, notes: [] }} dict={dict} />);
    fireEvent.click(screen.getByTestId('notes-disclosure'));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.addNote }));
    const input = screen.getByTestId('note-body-input');
    expect(screen.getByTestId('note-save-button')).toBeDisabled();
    fireEvent.change(input, { target: { value: 'Created note' } });
    fireEvent.click(screen.getByTestId('note-save-button'));
    await waitFor(() => expect(mocks.createNote).toHaveBeenCalledWith(entry.id, 'Created note'));
    expect(await screen.findByText('Created note')).toBeInTheDocument();
  });

  it('21–22. edits a Note and requires explicit confirmation before delete', async () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={initialLayer} dict={dict} />);
    fireEvent.click(screen.getByTestId('notes-disclosure'));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.editNote }));
    fireEvent.change(screen.getByTestId('note-body-input'), { target: { value: 'Edited note' } });
    fireEvent.click(screen.getByTestId('note-save-button'));
    await waitFor(() => expect(mocks.updateNote).toHaveBeenCalledWith(entry.id, initialLayer.notes[0].id, 'Edited note'));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.deleteNote }));
    expect(mocks.deleteNote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('note-delete-confirm').querySelector('button')!);
    await waitFor(() => expect(mocks.deleteNote).toHaveBeenCalledWith(entry.id, initialLayer.notes[0].id));
  });

  it('23. creates a Quote with an optional location', async () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={{ ...initialLayer, quotes: [] }} dict={dict} />);
    fireEvent.click(screen.getByTestId('quotes-disclosure'));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.addQuote }));
    fireEvent.change(screen.getByTestId('quote-body-input'), { target: { value: 'Created quote' } });
    fireEvent.change(screen.getByTestId('quote-location-input'), { target: { value: 'Chapter 2' } });
    fireEvent.click(screen.getByTestId('quote-save-button'));
    await waitFor(() => expect(mocks.createQuote).toHaveBeenCalledWith(entry.id, 'Created quote', 'Chapter 2'));
    expect(await screen.findByText(/Created quote/)).toBeInTheDocument();
  });

  it('24–25. edits a Quote and requires explicit confirmation before delete', async () => {
    render(<PersonalAnnotationsSection entryId={entry.id} initialLayer={initialLayer} dict={dict} />);
    fireEvent.click(screen.getByTestId('quotes-disclosure'));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.editQuote }));
    fireEvent.change(screen.getByTestId('quote-body-input'), { target: { value: 'Edited quote' } });
    fireEvent.change(screen.getByTestId('quote-location-input'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('quote-save-button'));
    await waitFor(() => expect(mocks.updateQuote).toHaveBeenCalledWith(entry.id, initialLayer.quotes[0].id, 'Edited quote', ''));
    fireEvent.click(screen.getByRole('button', { name: dict.personalBook.deleteQuote }));
    expect(mocks.deleteQuote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('quote-delete-confirm').querySelector('button')!);
    await waitFor(() => expect(mocks.deleteQuote).toHaveBeenCalledWith(entry.id, initialLayer.quotes[0].id));
  });

  it('26–29. omits personal data from real public library and public book views', () => {
    const contaminated = { ...entry, rating: 5, notes: initialLayer.notes, quotes: initialLayer.quotes } as LibraryEntryWithBook;
    const publicLibrary = render(<PublicLibraryClient owner={owner} ownerName="Reader" entries={[contaminated]} dict={dict} currentSort="added_at" currentSearch="" currentStatus={null} identifier="reader" />);
    expect(screen.queryByText('Newest private note')).not.toBeInTheDocument();
    expect(screen.queryByText(/Private saved quotation/)).not.toBeInTheDocument();
    expect(screen.queryByText(dict.personalBook.ratingLabel)).not.toBeInTheDocument();
    publicLibrary.unmount();
    render(<PublicBookClient entry={contaminated} owner={owner} dict={dict} />);
    expect(screen.queryByText('Newest private note')).not.toBeInTheDocument();
    expect(screen.queryByText(/Private saved quotation/)).not.toBeInTheDocument();
    expect(screen.queryByText(dict.personalBook.ratingLabel)).not.toBeInTheDocument();
  });

  it('30. places the quiet Personal section after metadata and before Sharing without narrow-width fixed sizing', () => {
    render(<BookDetailClient entry={entry} dict={dict} personalLayer={initialLayer} />);
    const personal = screen.getByTestId('personal-book-section');
    const metadata = screen.getByTestId('metadata-disclosure-section');
    const sharing = screen.getByTestId('sharing-section');
    expect(metadata.compareDocumentPosition(personal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(personal.compareDocumentPosition(sharing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(personal.querySelector('.w-screen')).toBeNull();
    expect(screen.getByTestId('notes-disclosure')).toHaveClass('min-w-0');
  });

  it('31. keeps English and Turkish personal dictionaries in exact key parity', () => {
    expect(Object.keys(getDictionary('en').personalBook)).toEqual(Object.keys(getDictionary('tr').personalBook));
  });
});
