// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryClientView } from '@/components/library/library-client-view';
import type { LibraryCategoryWithCount, LibraryEntryWithBook } from '@/lib/queries/library';
import { getDictionary } from '@/lib/utils/i18n';
import { bulkOrganizeLibraryEntriesAction } from '@/lib/actions/library';

const push = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/actions/library', () => ({
  bulkOrganizeLibraryEntriesAction: vi.fn(),
}));

const dict = getDictionary('en');
const categories: LibraryCategoryWithCount[] = [
  { id: '61000000-0000-4000-8000-000000000001', name: 'Philosophy', normalized_name: 'philosophy', usage_count: 1 },
  { id: '61000000-0000-4000-8000-000000000002', name: 'Favorites', normalized_name: 'favorites', usage_count: 0 },
];

function makeEntry(index: number, status: LibraryEntryWithBook['status']): LibraryEntryWithBook {
  return {
    id: `41000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    work_id: `21000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    status,
    started_at: null,
    read_at: null,
    added_at: '2026-08-22T10:00:00Z',
    updated_at: '2026-08-22T10:00:00Z',
    share_token: `share-${index}`,
    is_shared: false,
    rating: index === 1 ? 5 : 4,
    has_notes: index === 1,
    has_quotes: index === 2,
    book: {
      id: `31000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
      title: `Visible Book ${index}`,
      subtitle: null,
      description: null,
      cover_url: null,
      publication_year: 2020 + index,
      language: 'en',
      publisher: 'Qualified Publisher',
      primary_isbn: `978000000000${index}`,
    },
    authors: [{ id: `51000000-0000-4000-8000-${String(index).padStart(12, '0')}`, name: `Author ${index}` }],
    categories: index === 1 ? [categories[0]] : [],
    genres: [{ id: '81000000-0000-4000-8000-000000000001', name: 'Philosophy', normalized_name: 'philosophy' }],
  };
}

const entries = [makeEntry(1, 'read'), makeEntry(2, 'want_to_read'), makeEntry(3, 'reading')];
const counts = { all: 3, read: 1, reading: 1, want_to_read: 1, to_buy: 0 };

function viewProps(overrides: Partial<React.ComponentProps<typeof LibraryClientView>> = {}) {
  return {
    initialEntries: entries,
    initialCounts: counts,
    currentStatus: null,
    currentQuery: '',
    currentSort: 'added_at' as const,
    currentCategoryId: null,
    currentGenreId: null,
    currentRating: null,
    currentHasNotes: false,
    currentHasQuotes: false,
    categories,
    genres: entries[0].genres,
    userLocale: 'en' as const,
    dict,
    profileUsername: 'owner',
    ...overrides,
  };
}

function enterSelection() {
  fireEvent.click(screen.getByTestId('toggle-selection-mode-button'));
}

function selectEntry(index: number) {
  fireEvent.click(screen.getByTestId(`book-card-${entries[index].id}`));
}

describe('V1.2E bulk Library organization UI', () => {
  beforeEach(() => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockReset();
    push.mockClear();
    refresh.mockClear();
  });

  afterEach(() => cleanup());

  it('keeps selection mode off and normal BookCard navigation intact by default', () => {
    render(<LibraryClientView {...viewProps()} />);
    expect(screen.queryByTestId('selection-toolbar')).toBeNull();
    expect(screen.getByTestId(`book-card-${entries[0].id}`).getAttribute('href')).toBe(`/library/${entries[0].id}`);
  });

  it('selects and deselects individual Library Entry IDs with exposed pressed state', () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    const card = screen.getByTestId(`book-card-${entries[0].id}`);
    fireEvent.click(card);
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('1');
    fireEvent.click(card);
    expect(card.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('0');
  });

  it('selects multiple entries and announces the truthful count', () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    selectEntry(1);
    expect(screen.getByRole('status').textContent).toContain('2 selected');
  });

  it('Select All selects only the visible authoritative result set', () => {
    const visible = [entries[1], entries[2]];
    render(<LibraryClientView {...viewProps({ initialEntries: visible, currentStatus: 'reading' })} />);
    enterSelection();
    fireEvent.click(screen.getByTestId('select-all-button'));
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('2');
    expect(screen.queryByTestId(`book-card-${entries[0].id}`)).toBeNull();
  });

  it('Clear removes selection while Cancel clears and exits selection mode', () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    fireEvent.click(screen.getByTestId('clear-selection-button'));
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('0');
    selectEntry(1);
    fireEvent.click(screen.getByTestId('cancel-selection-mode-button'));
    expect(screen.queryByTestId('selection-toolbar')).toBeNull();
    expect(screen.getByTestId(`book-card-${entries[1].id}`).getAttribute('href')).toBe(`/library/${entries[1].id}`);
  });

  it('clears selection when search/filter/sort state changes', async () => {
    const rendered = render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    rendered.rerender(<LibraryClientView {...viewProps({ currentQuery: 'visible', currentSort: 'title' })} />);
    await waitFor(() => expect(screen.getByTestId('selected-count-badge').textContent).toContain('0'));
  });

  it('opens an accessible organization dialog and restores focus after Escape', async () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    const trigger = screen.getByTestId('bulk-organize-button');
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: dict.organization.bulkOrganizeTitle });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('bulk-category-select')));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('bulk-organize-dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('submits one Category add action with selected entry IDs and clears selection on success', async () => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockResolvedValue({ success: true, status: 'success', action: 'add_category', affectedCount: 2 });
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    selectEntry(1);
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.change(screen.getByTestId('bulk-category-select'), { target: { value: categories[1].id } });
    fireEvent.click(screen.getByTestId('bulk-add-category-button'));
    await waitFor(() => expect(bulkOrganizeLibraryEntriesAction).toHaveBeenCalledWith({
      entryIds: [entries[0].id, entries[1].id],
      action: 'add_category',
      categoryId: categories[1].id,
      status: undefined,
    }));
    await waitFor(() => expect(screen.queryByTestId('selection-toolbar')).toBeNull());
    expect(screen.getByRole('status').textContent).toContain('2 books added to Favorites');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('reports idempotent Category no-op truthfully', async () => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockResolvedValue({ success: true, status: 'no_change', action: 'add_category', affectedCount: 0 });
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.change(screen.getByTestId('bulk-category-select'), { target: { value: categories[0].id } });
    fireEvent.click(screen.getByTestId('bulk-add-category-button'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('already in Philosophy'));
  });

  it('submits Category removal through the same single mutation boundary', async () => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockResolvedValue({ success: true, status: 'success', action: 'remove_category', affectedCount: 1 });
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.change(screen.getByTestId('bulk-category-select'), { target: { value: categories[0].id } });
    fireEvent.click(screen.getByTestId('bulk-remove-category-button'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('removed from Philosophy'));
  });

  it('keeps the full Smart Discovery URL meaningful and renders no-results after filtered Category removal', async () => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockResolvedValue({ success: true, status: 'success', action: 'remove_category', affectedCount: 2 });
    const discoveryProps = {
      initialEntries: entries.slice(0, 2),
      currentStatus: 'read' as const,
      currentQuery: 'visible',
      currentSort: 'title' as const,
      currentCategoryId: categories[0].id,
      currentGenreId: entries[0].genres![0].id,
      currentRating: '4plus' as const,
      currentHasNotes: true,
      currentHasQuotes: true,
    };
    const rendered = render(<LibraryClientView {...viewProps(discoveryProps)} />);
    enterSelection();
    fireEvent.click(screen.getByTestId('select-all-button'));
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('2');
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.change(screen.getByTestId('bulk-category-select'), { target: { value: categories[0].id } });
    fireEvent.click(screen.getByTestId('bulk-remove-category-button'));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(push).not.toHaveBeenCalled();

    rendered.rerender(<LibraryClientView {...viewProps({ ...discoveryProps, initialEntries: [] })} />);
    expect(screen.getByTestId('empty-state').getAttribute('data-empty-reason')).toBe('search-empty');
    expect(screen.queryByTestId('empty-state-add-book-button')).toBeNull();
  });

  it.each([
    ['want_to_read', dict.status.wantToRead],
    ['reading', dict.status.reading],
    ['read', dict.status.read],
    ['to_buy', dict.status.toBuy],
  ] as const)('changes selected status to %s without a confirmation modal', async (status, label) => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockResolvedValue({ success: true, status: 'success', action: 'change_status', affectedCount: 1 });
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.click(screen.getByTestId(`bulk-status-${status}`));
    await waitFor(() => expect(bulkOrganizeLibraryEntriesAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'change_status', status })));
    expect(screen.getByRole('status').textContent).toContain(`1 books moved to ${label}`);
    expect(screen.queryByTestId('bulk-delete-confirm-dialog')).toBeNull();
  });

  it('recovers from a thrown transport failure without clearing the selection', async () => {
    vi.mocked(bulkOrganizeLibraryEntriesAction).mockRejectedValue(new Error('private transport detail'));
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    fireEvent.click(screen.getByTestId('bulk-organize-button'));
    fireEvent.click(screen.getByTestId('bulk-status-reading'));
    await waitFor(() => expect(screen.queryByTestId('bulk-organize-dialog')).toBeNull());
    expect(screen.getByText(dict.organization.bulkMutationError)).toBeTruthy();
    expect(screen.getByTestId('selected-count-badge').textContent).toContain('1');
  });

  it('requires destructive confirmation with the selected count', () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    selectEntry(1);
    fireEvent.click(screen.getByTestId('bulk-delete-button'));
    const dialog = screen.getByRole('dialog', { name: dict.library.bulkDeleteConfirmTitle });
    expect(within(dialog).getByText('2 books selected')).toBeTruthy();
    expect(within(dialog).getByTestId('confirm-bulk-delete-button')).toBeTruthy();
  });

  it('keeps the mobile action surface stacked and avoids fixed-width overflow classes', () => {
    render(<LibraryClientView {...viewProps()} />);
    enterSelection();
    selectEntry(0);
    const toolbar = screen.getByTestId('selection-toolbar');
    expect(toolbar.innerHTML).toContain('sm:flex-row');
    expect(toolbar.innerHTML).toContain('grid-cols-3');
    expect(toolbar.className).not.toContain('w-screen');
    expect(screen.getByTestId('bulk-organize-button').className).toContain('min-w-0');
  });

  it('keeps English and Turkish bulk dictionaries in exact parity', () => {
    expect(Object.keys(getDictionary('en').library)).toEqual(Object.keys(getDictionary('tr').library));
    expect(Object.keys(getDictionary('en').organization)).toEqual(Object.keys(getDictionary('tr').organization));
  });
});
