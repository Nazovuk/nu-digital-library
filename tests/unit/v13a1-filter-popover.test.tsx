// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type React from 'react';

const navigation = vi.hoisted(() => ({ push: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { LibraryOrganizationFilters } from '@/components/library/library-organization-filters';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');
const category = { id: 'cat-1', name: 'Research', normalized_name: 'research', usage_count: 1 };
const genre = { id: 'genre-1', name: 'History', normalized_name: 'history' };

function renderFilters(props: Partial<React.ComponentProps<typeof LibraryOrganizationFilters>> = {}) {
  return render(<LibraryOrganizationFilters categories={[category]} genres={[genre]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} {...props} />);
}

describe('V1.3A.1 anchored filter popover', () => {
  beforeEach(() => { navigation.search = 'q=history&status=read&sort=title&tab=owned'; vi.clearAllMocks(); });
  afterEach(() => cleanup());

  it('keeps the popover hidden before interaction', () => { renderFilters(); expect(screen.queryByTestId('library-filter-panel')).toBeNull(); });
  it('exposes disclosure and dialog relationships', () => { renderFilters(); const trigger = screen.getByTestId('library-filters-button'); expect(trigger).toHaveAttribute('aria-expanded', 'false'); expect(trigger).toHaveAttribute('aria-haspopup', 'dialog'); expect(trigger).toHaveAttribute('aria-controls', 'library-filter-panel'); });
  it('opens one compact dialog from the trigger', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByRole('dialog')).toBeTruthy(); expect(screen.getByTestId('library-filter-panel')).toHaveClass('w-[min(22rem,calc(100vw-2rem))]'); });
  it('uses a mobile-safe fixed presentation class', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByTestId('library-filter-panel')).toHaveClass('max-[479px]:fixed'); expect(screen.getByTestId('library-filter-panel')).toHaveClass('max-[479px]:bottom-3'); });
  it('labels the header and provides Clear all', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByRole('heading', { name: dict.discovery.filtersButton })).toBeTruthy(); expect(screen.getByRole('button', { name: dict.library.clearAllFilters })).toBeTruthy(); });
  it('disables Clear all when no discovery filter is active', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByTestId('clear-all-discovery-filters-panel')).toBeDisabled(); });
  it('shows active count and trigger emphasis', () => { renderFilters({ currentRating: '4plus', currentHasNotes: true }); const trigger = screen.getByTestId('library-filters-button'); expect(trigger).toHaveTextContent('2'); expect(trigger).toHaveClass('border-action'); });
  it('renders category, genre, rating, notes and quotes controls', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByTestId('category-filter-select')).toBeTruthy(); expect(screen.getByTestId('genre-filter-select')).toBeTruthy(); expect(screen.getByTestId('rating-filter-select')).toBeTruthy(); expect(screen.getByTestId('has-notes-filter')).toBeTruthy(); expect(screen.getByTestId('has-quotes-filter')).toBeTruthy(); });
  it('preserves unrelated URL state for category changes', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.change(screen.getByTestId('category-filter-select'), { target: { value: category.id } }); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('q=history')); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('category=cat-1')); });
  it('preserves unrelated URL state for genre changes', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.change(screen.getByTestId('genre-filter-select'), { target: { value: genre.id } }); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('genre=genre-1')); });
  it('preserves unrelated URL state for rating changes', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.change(screen.getByTestId('rating-filter-select'), { target: { value: '4plus' } }); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('rating=4plus')); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('status=read')); });
  it('toggles Has notes with explicit pressed state and URL value', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); const button = screen.getByTestId('has-notes-filter'); expect(button).toHaveAttribute('aria-pressed', 'false'); fireEvent.click(button); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('has_notes=true')); });
  it('toggles Has quotes with explicit pressed state and URL value', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.click(screen.getByTestId('has-quotes-filter')); expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('has_quotes=true')); });
  it('clears all discovery params while preserving route state', () => { renderFilters({ currentCategoryId: category.id, currentGenreId: genre.id, currentRating: '4plus', currentHasNotes: true, currentHasQuotes: true }); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.click(screen.getByTestId('clear-all-discovery-filters-panel')); expect(navigation.push).toHaveBeenLastCalledWith('/library?tab=owned'); });
  it('closes on outside pointer interaction', () => { render(<><div data-testid="outside" /><LibraryOrganizationFilters categories={[category]} genres={[genre]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} /></>); const trigger = screen.getByTestId('library-filters-button'); fireEvent.click(trigger); fireEvent.pointerDown(screen.getByTestId('outside')); expect(screen.queryByTestId('library-filter-panel')).toBeNull(); expect(trigger).toHaveFocus(); });
  it('closes on Escape and restores trigger focus', () => { renderFilters(); const trigger = screen.getByTestId('library-filters-button'); fireEvent.click(trigger); fireEvent.keyDown(document, { key: 'Escape' }); expect(trigger).toHaveFocus(); expect(screen.queryByTestId('library-filter-panel')).toBeNull(); });
  it('places the first filter control first in keyboard traversal order', () => { renderFilters(); fireEvent.click(screen.getByTestId('library-filters-button')); expect(screen.getByTestId('library-filter-panel').querySelector('select')).toBe(screen.getByTestId('category-filter-select')); });
  it('closes before handing off to Manage categories', () => { const onManageCategories = vi.fn(); renderFilters({ onManageCategories }); fireEvent.click(screen.getByTestId('library-filters-button')); fireEvent.click(screen.getByTestId('manage-categories-button')); expect(onManageCategories).toHaveBeenCalledOnce(); expect(screen.queryByTestId('library-filter-panel')).toBeNull(); });
});
