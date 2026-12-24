// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookDetailClient } from '@/components/library/book-detail-client';
import type { LibraryEntryWithBook } from '@/lib/queries/library';
import { getDictionary } from '@/lib/utils/i18n';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  updateEntryStatus: vi.fn(),
  updateEntryStartDate: vi.fn(),
  updateEntryReadDate: vi.fn(),
  removeLibraryEntry: vi.fn(),
  toggleBookShareAction: vi.fn(),
  setPreferredEditionAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));

vi.mock('@/lib/actions/library', () => ({
  updateEntryStatus: mocks.updateEntryStatus,
  updateEntryStartDate: mocks.updateEntryStartDate,
  updateEntryReadDate: mocks.updateEntryReadDate,
  removeLibraryEntry: mocks.removeLibraryEntry,
  toggleBookShareAction: mocks.toggleBookShareAction,
  setPreferredEditionAction: mocks.setPreferredEditionAction,
  searchEnrichmentCandidatesAction: vi.fn(),
  enrichBookMetadataAction: vi.fn(),
}));

const dict = getDictionary('en');

const baseEntry: LibraryEntryWithBook = {
  id: '11111111-1111-4111-8111-111111111111',
  work_id: '22222222-2222-4222-8222-222222222222',
  status: 'reading',
  started_at: '2026-08-10',
  read_at: '2026-08-20',
  added_at: '2026-08-01T10:00:00Z',
  updated_at: '2026-08-21T10:00:00Z',
  share_token: 'shared-book-token',
  is_shared: false,
  book: {
    id: '33333333-3333-4333-8333-333333333333',
    title: 'İnsan Sonrası',
    subtitle: 'İnsan Sonrası Üzerine Eleştirel Bir İnceleme',
    description: 'A considered exploration of posthuman thought and contemporary philosophy.',
    cover_url: 'https://covers.openlibrary.org/b/id/12130524-L.jpg',
    publication_year: 2014,
    language: 'tur',
    publisher: 'Kolektif Kitap',
    primary_isbn: '9786055029272',
  },
  authors: [{ id: '44444444-4444-4444-8444-444444444444', name: 'Rosi Braidotti' }],
  editions: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      title: 'The Posthuman',
      subtitle: null,
      cover_url: null,
      publication_year: 2013,
      language: 'eng',
      publisher: 'Polity',
      primary_isbn: '9780745641584',
    },
  ],
};

function makeEntry(overrides: Partial<LibraryEntryWithBook> = {}): LibraryEntryWithBook {
  return {
    ...baseEntry,
    ...overrides,
    book: { ...baseEntry.book, ...(overrides.book ?? {}) },
    authors: overrides.authors ?? baseEntry.authors,
    editions: overrides.editions ?? baseEntry.editions,
  };
}

function renderDetail(entry = baseEntry) {
  return render(<BookDetailClient entry={entry} dict={dict} ownerDisplayName="Sample Owner" />);
}

describe('Book Detail V1.1A Batch 4', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateEntryStatus.mockResolvedValue({ success: true });
    mocks.updateEntryStartDate.mockResolvedValue({ success: true });
    mocks.updateEntryReadDate.mockResolvedValue({ success: true });
    mocks.removeLibraryEntry.mockResolvedValue({ success: true });
    mocks.toggleBookShareAction.mockResolvedValue({ success: true, shareToken: 'shared-book-token' });
    mocks.setPreferredEditionAction.mockResolvedValue({ success: true });
  });

  afterEach(() => cleanup());

  it('1. renders the identity hero with cover, title, author and compact status', () => {
    renderDetail();
    const hero = screen.getByTestId('book-identity-hero');
    expect(within(hero).getByRole('img', { name: 'İnsan Sonrası' })).toBeTruthy();
    expect(within(hero).getByRole('heading', { level: 1, name: 'İnsan Sonrası' })).toBeTruthy();
    expect(within(hero).getByText('Rosi Braidotti')).toBeTruthy();
    expect(within(hero).getByTestId('book-detail-status-badge').textContent).toBe(dict.status.reading);
  });

  it('2. omits the subtitle cleanly when it is missing', () => {
    renderDetail(makeEntry({ book: { ...baseEntry.book, subtitle: null } }));
    expect(screen.queryByTestId('book-detail-subtitle')).toBeNull();
    expect(screen.getByTestId('book-detail-title').textContent).toBe('İnsan Sonrası');
  });

  it('3. uses started_at for Reading lifecycle information', () => {
    renderDetail(makeEntry({ status: 'reading', started_at: '2026-08-10', read_at: '2026-08-20' }));
    expect(screen.getByTestId('status-lifecycle-card').getAttribute('data-lifecycle-field')).toBe('started_at');
    expect(screen.getByTestId('lifecycle-date-value').textContent).toContain('August 10, 2026');
  });

  it('4. uses read_at for Read lifecycle information', () => {
    renderDetail(makeEntry({ status: 'read', started_at: '2026-08-10', read_at: '2026-08-20' }));
    expect(screen.getByTestId('status-lifecycle-card').getAttribute('data-lifecycle-field')).toBe('read_at');
    expect(screen.getByTestId('lifecycle-date-value').textContent).toContain('August 20, 2026');
  });

  it('5. uses added_at for Want to Read lifecycle information', () => {
    renderDetail(makeEntry({ status: 'want_to_read', added_at: '2026-08-01T10:00:00Z' }));
    expect(screen.getByTestId('status-lifecycle-card').getAttribute('data-lifecycle-field')).toBe('added_at');
    expect(screen.getByTestId('lifecycle-date-value').textContent).toContain('August 1, 2026');
  });

  it('6. uses added_at for To Buy lifecycle information', () => {
    renderDetail(makeEntry({ status: 'to_buy', added_at: '2026-08-01T10:00:00Z' }));
    expect(screen.getByTestId('status-lifecycle-card').getAttribute('data-lifecycle-field')).toBe('added_at');
    expect(screen.getByTestId('lifecycle-date-value').textContent).toContain('August 1, 2026');
  });

  it('7. preserves the Reading start-date edit action and payload', async () => {
    renderDetail(makeEntry({ status: 'reading' }));
    fireEvent.click(screen.getByTestId('started-reading-date-edit-button'));
    fireEvent.change(screen.getByTestId('started-reading-date-input'), { target: { value: '2026-08-12' } });
    fireEvent.click(screen.getByTestId('started-reading-date-save-button'));
    await waitFor(() => expect(mocks.updateEntryStartDate).toHaveBeenCalledWith(baseEntry.id, '2026-08-12'));
    expect(mocks.updateEntryReadDate).not.toHaveBeenCalled();
  });

  it('8. preserves the Read completion-date edit action and payload', async () => {
    renderDetail(makeEntry({ status: 'read' }));
    fireEvent.click(screen.getByTestId('read-date-edit-button'));
    fireEvent.change(screen.getByTestId('read-date-input'), { target: { value: '2026-08-22' } });
    fireEvent.click(screen.getByTestId('read-date-save-button'));
    await waitFor(() => expect(mocks.updateEntryReadDate).toHaveBeenCalledWith(baseEntry.id, '2026-08-22'));
    expect(mocks.updateEntryStartDate).not.toHaveBeenCalled();
  });

  it('9. renders available bibliographic fields in the Book Information definition list', () => {
    renderDetail();
    const information = screen.getByTestId('book-information-section');
    expect(within(information).getByText('Kolektif Kitap')).toBeTruthy();
    expect(within(information).getByText('2014')).toBeTruthy();
    expect(within(information).getByText('Turkish')).toBeTruthy();
    expect(within(information).getByText('9786055029272')).toBeTruthy();
  });

  it('10. omits the Book Information section when every metadata field is missing', () => {
    renderDetail(makeEntry({
      book: {
        ...baseEntry.book,
        publisher: null,
        publication_year: null,
        language: null,
        primary_isbn: null,
      },
    }));
    expect(screen.queryByTestId('book-information-section')).toBeNull();
  });

  it('11. displays only legitimate descriptions', () => {
    const legitimate = renderDetail();
    expect(screen.getByTestId('book-description-section')).toBeTruthy();
    legitimate.unmount();

    renderDetail(makeEntry({ book: { ...baseEntry.book, description: 'İnsan Sonrası - Rosi Braidotti (Kolektif Kitap, 2014)' } }));
    expect(screen.queryByTestId('book-description-section')).toBeNull();
  });

  it('12. keeps editions and enrichment controls collapsed by default', () => {
    renderDetail();
    const trigger = screen.getByTestId('metadata-disclosure-trigger');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('metadata-disclosure-panel')).toBeNull();
    expect(screen.queryByText('Polity')).toBeNull();
  });

  it('13. exposes the metadata disclosure as a focusable keyboard-operable button', () => {
    renderDetail();
    const trigger = screen.getByRole('button', { name: /Editions & additional metadata/ });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('metadata-disclosure-panel')).toBeTruthy();
  });

  it('13a. marks the current edition and permits an explicit preferred-edition change', async () => {
    renderDetail();
    const alternativeEdition = baseEntry.editions![0];
    fireEvent.click(screen.getByTestId('metadata-disclosure-trigger'));
    expect(screen.getByTestId('preferred-edition-marker').textContent).toBe(dict.bookDetail.preferredEditionLabel);
    fireEvent.click(screen.getByTestId(`set-preferred-edition-${alternativeEdition.id}`));
    await waitFor(() => expect(mocks.setPreferredEditionAction).toHaveBeenCalledWith(baseEntry.id, alternativeEdition.id));
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it('14. opens sharing without changing privacy until the explicit action', async () => {
    renderDetail();
    const shareButton = screen.getByRole('button', { name: dict.share.shareButton });
    expect(shareButton.className).toContain('h-11');
    fireEvent.click(shareButton);
    expect(mocks.toggleBookShareAction).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: dict.share.shareBookTitle })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: dict.share.enableBookButton }));
    await waitFor(() => expect(mocks.toggleBookShareAction).toHaveBeenCalledWith(baseEntry.id, true));
  });

  it('15. retains Remove from Library in a visually separated final Advanced section', () => {
    renderDetail();
    const advanced = screen.getByTestId('advanced-section');
    expect(advanced.className).toContain('border-t');
    expect(within(advanced).getByRole('heading', { name: dict.bookDetail.advancedTitle })).toBeTruthy();
    expect(within(advanced).getByRole('button', { name: dict.bookDetail.removeButton })).toBeTruthy();
    expect(screen.getByTestId('sharing-section').compareDocumentPosition(advanced) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('16. uses min-width-safe hero and stacked narrow date controls without fixed-width overflow', () => {
    renderDetail(makeEntry({ status: 'reading' }));
    const hero = screen.getByTestId('book-identity-hero');
    expect(hero.className).toContain('min-w-0');
    expect(hero.className).not.toContain('w-screen');
    fireEvent.click(screen.getByTestId('started-reading-date-edit-button'));
    const editor = screen.getByTestId('started-reading-date-editor');
    expect(editor.className).toContain('grid-cols-1');
    expect(editor.className).toContain('sm:grid-cols-');
    expect((screen.getByTestId('started-reading-date-input') as HTMLInputElement).className).toContain('min-w-0');
    expect(screen.getByTestId('started-reading-date-save-button').className).toContain('w-full');
    expect(screen.getByTestId('started-reading-date-cancel-button').className).toContain('w-full');
  });
});
