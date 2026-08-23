// @vitest-environment jsdom

import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntryWithBook, PublicOwnerProfile } from '@/lib/queries/library';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  search: '',
  create: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  assign: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }));
vi.mock('@/lib/actions/categories', () => ({
  createCategoryAction: mocks.create,
  renameCategoryAction: mocks.rename,
  deleteCategoryAction: mocks.remove,
  setEntryCategoryAction: mocks.assign,
}));

import { applyLibraryOrganizationFilters } from '@/lib/queries/library';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';
import { getDictionary } from '@/lib/utils/i18n';
import { LibraryOrganizationFilters } from '@/components/library/library-organization-filters';
import { CategoryManagerDialog } from '@/components/library/category-manager-dialog';
import { BookCategoriesControl } from '@/components/library/book-categories-control';
import { BookInformation } from '@/components/library/book-detail-sections';
import { PublicBookClient } from '@/components/library/public-book-client';

const dict = getDictionary('en');
const category = { id: '11111111-1111-4111-8111-111111111111', name: 'To Research', normalized_name: 'to research', usage_count: 2 };
const genre = { id: '22222222-2222-4222-8222-222222222222', name: 'Science Fiction', normalized_name: 'science fiction' };
const entry: LibraryEntryWithBook = {
  id: '33333333-3333-4333-8333-333333333333',
  work_id: '44444444-4444-4444-8444-444444444444',
  status: 'want_to_read', started_at: null, read_at: null,
  added_at: '2026-08-22T10:00:00Z', updated_at: '2026-08-22T10:00:00Z',
  share_token: '55555555-5555-4555-8555-555555555555', is_shared: true,
  book: { id: '66666666-6666-4666-8666-666666666666', title: 'The Left Hand of Darkness', subtitle: null, description: 'A diplomatic journey across Gethen.', cover_url: null, publication_year: 1969, language: 'en', publisher: 'Ace', primary_isbn: '9780441478125' },
  authors: [{ id: '77777777-7777-4777-8777-777777777777', name: 'Ursula K. Le Guin' }],
  categories: [category], genres: [genre],
};

const migration = readFileSync(join(process.cwd(), 'supabase/migrations/20260822125434_v1_2a_categories_genres.sql'), 'utf8');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.search = 'status=want_to_read&q=darkness&sort=title';
  mocks.create.mockResolvedValue({ success: true, categoryId: '88888888-8888-4888-8888-888888888888' });
  mocks.rename.mockResolvedValue({ success: true, categoryId: category.id });
  mocks.remove.mockResolvedValue({ success: true, categoryId: category.id });
  mocks.assign.mockResolvedValue({ success: true, categoryId: category.id });
});

afterEach(() => cleanup());

describe('V1.2A Categories and Genres', () => {
  it('1. creates separate personal Category and canonical Genre domains', () => {
    expect(migration).toContain('CREATE TABLE public.library_categories');
    expect(migration).toContain('CREATE TABLE public.user_library_entry_categories');
    expect(migration).toContain('CREATE TABLE public.genres');
    expect(migration).toContain('CREATE TABLE public.work_genres');
    expect(migration).not.toMatch(/CREATE TABLE public\.(tags|generic_tags)/);
  });

  it('2. attaches Categories to entries and Genres to Works with non-destructive category deletion', () => {
    expect(migration).toContain('entry_id UUID NOT NULL REFERENCES public.user_library_entries(id) ON DELETE CASCADE');
    expect(migration).toContain('work_id UUID NOT NULL REFERENCES public.works(id) ON DELETE CASCADE');
    expect(migration).toContain('category_id UUID NOT NULL REFERENCES public.library_categories(id) ON DELETE CASCADE');
    expect(migration).not.toMatch(/library_categories[\s\S]{0,400}REFERENCES public\.(works|books)/);
  });

  it('3. enforces normalized per-user uniqueness and owner-only Category RLS', () => {
    expect(migration).toContain('UNIQUE (user_id, normalized_name)');
    expect(migration).toContain("REGEXP_REPLACE(BTRIM(NEW.name), '\\s+', ' ', 'g')");
    expect(migration).toContain('USING ((SELECT auth.uid()) = user_id)');
    expect(migration).toContain('WITH CHECK ((SELECT auth.uid()) = user_id)');
    expect(migration).toContain('entry.user_id = (SELECT auth.uid())');
    expect(migration).toContain('category.user_id = (SELECT auth.uid())');
  });

  it('4. grants no anonymous Category access while Genres are read-only metadata', () => {
    expect(migration).toContain('REVOKE ALL ON TABLE public.library_categories FROM anon, authenticated');
    expect(migration).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.library_categories TO authenticated');
    expect(migration).not.toMatch(/GRANT SELECT[^;]*library_categories TO anon/);
    expect(migration).toContain('GRANT SELECT ON TABLE public.genres TO anon, authenticated');
    expect(migration).not.toMatch(/GRANT (INSERT|UPDATE|DELETE)[^;]*public\.genres/);
  });

  it('5. applies AND semantics across category and genre dimensions', () => {
    const categoryOnly = { ...entry, id: 'a', genres: [] };
    const genreOnly = { ...entry, id: 'b', categories: [] };
    expect(applyLibraryOrganizationFilters([entry, categoryOnly, genreOnly], category.id, genre.id)).toEqual([entry]);
    expect(applyLibraryOrganizationFilters([entry, categoryOnly, genreOnly], category.id, null)).toEqual([entry, categoryOnly]);
    expect(applyLibraryOrganizationFilters([entry, categoryOnly, genreOnly], null, genre.id)).toEqual([entry, genreOnly]);
  });

  it('6. extends deterministic search to ISBN, Category, and Genre', () => {
    const fields = (item: LibraryEntryWithBook) => ({ title: item.book.title, authors: item.authors.map((author) => author.name), isbn: item.book.primary_isbn, categories: item.categories?.map((value) => value.name), genres: item.genres?.map((value) => value.name) });
    expect(filterAndRankLibraryEntries([entry], '9780441478125', fields).matches).toEqual([entry]);
    expect(filterAndRankLibraryEntries([entry], 'To Research', fields).matches).toEqual([entry]);
    expect(filterAndRankLibraryEntries([entry], 'Science Fiction', fields).matches).toEqual([entry]);
  });

  it('7. preserves existing URL state when Category and Genre filters change', () => {
    render(<LibraryOrganizationFilters categories={[category]} genres={[genre]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} />);
    fireEvent.click(screen.getByTestId('library-filters-button'));
    fireEvent.change(screen.getByTestId('category-filter-select'), { target: { value: category.id } });
    expect(mocks.push).toHaveBeenCalledWith(expect.stringContaining(`category=${category.id}`));
    expect(mocks.push).toHaveBeenCalledWith(expect.stringContaining('status=want_to_read'));
    fireEvent.change(screen.getByTestId('genre-filter-select'), { target: { value: genre.id } });
    expect(mocks.push).toHaveBeenCalledWith(expect.stringContaining(`genre=${genre.id}`));
  });

  it('8. renders an accessible empty manager and creates a Category', async () => {
    render(<CategoryManagerDialog open onClose={vi.fn()} categories={[]} dict={dict} />);
    expect(screen.getByRole('dialog', { name: dict.organization.manageCategories })).toBeInTheDocument();
    expect(screen.getByTestId('category-manager-empty')).toHaveTextContent(dict.organization.emptyCategories);
    fireEvent.change(screen.getByTestId('new-category-input'), { target: { value: 'Favourites' } });
    fireEvent.click(screen.getByTestId('create-category-button'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('Favourites'));
    expect(await screen.findByText('Favourites')).toBeInTheDocument();
  });

  it('9. renames and explicitly confirms deletion without deleting books', async () => {
    render(<CategoryManagerDialog open onClose={vi.fn()} categories={[category]} dict={dict} />);
    fireEvent.click(screen.getByRole('button', { name: `${dict.organization.renameCategory}: ${category.name}` }));
    fireEvent.change(screen.getByRole('textbox', { name: dict.organization.renameCategory }), { target: { value: 'Research Queue' } });
    fireEvent.click(screen.getByRole('button', { name: dict.organization.saveRename }));
    await waitFor(() => expect(mocks.rename).toHaveBeenCalledWith(category.id, 'Research Queue'));
    fireEvent.click(screen.getByRole('button', { name: `${dict.organization.deleteCategory}: Research Queue` }));
    expect(screen.getByText(/remove the label from those books/i)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-delete-category'));
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith(category.id));
  });

  it('10. assigns, removes, and creates Categories from Book Detail', async () => {
    render(<BookCategoriesControl entryId={entry.id} categories={[category]} assignedCategories={[]} dict={dict} />);
    fireEvent.click(screen.getByTestId(`book-category-${category.id}`));
    await waitFor(() => expect(mocks.assign).toHaveBeenCalledWith(entry.id, category.id, true));
    fireEvent.click(screen.getByTestId(`book-category-${category.id}`));
    await waitFor(() => expect(mocks.assign).toHaveBeenLastCalledWith(entry.id, category.id, false));
    fireEvent.change(screen.getByTestId('book-new-category-input'), { target: { value: 'AI & Technology' } });
    fireEvent.click(screen.getByTestId('book-create-category-button'));
    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('AI & Technology'));
    expect(mocks.assign).toHaveBeenLastCalledWith(entry.id, '88888888-8888-4888-8888-888888888888', true);
  });

  it('10b. exposes the existing Category Manager from Book Detail', () => {
    render(<BookCategoriesControl entryId={entry.id} categories={[category]} assignedCategories={[category]} dict={dict} />);
    fireEvent.click(screen.getByTestId('book-manage-categories-button'));
    expect(screen.getByRole('dialog', { name: dict.organization.manageCategories })).toBeInTheDocument();
    expect(screen.getByTestId('category-manager-list')).toHaveTextContent(category.name);
    expect(screen.getByRole('button', { name: dict.organization.removeCategoryFromBook.replace('{category}', category.name) })).toBeInTheDocument();
  });

  it('10c. uses explicit one-book and unused delete warnings', () => {
    const oneBook = { ...category, usage_count: 1 };
    render(<CategoryManagerDialog open onClose={vi.fn()} categories={[oneBook]} dict={dict} />);
    fireEvent.click(screen.getByRole('button', { name: `${dict.organization.deleteCategory}: ${oneBook.name}` }));
    expect(screen.getByText(dict.organization.deleteConfirmAssignedOne)).toBeInTheDocument();
    expect(screen.getByText(dict.organization.deleteConfirmNamed.replace('{name}', oneBook.name))).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: dict.organization.cancel }));
    cleanup();
    render(<CategoryManagerDialog open onClose={vi.fn()} categories={[{ ...oneBook, usage_count: 0 }]} dict={dict} />);
    fireEvent.click(screen.getByRole('button', { name: `${dict.organization.deleteCategory}: ${oneBook.name}` }));
    expect(screen.getByText(dict.organization.deleteConfirmUnusedNamed.replace('{name}', oneBook.name))).toBeInTheDocument();
  });

  it('11. shows zero, one, or multiple Genres only in bibliographic information', () => {
    const { rerender } = render(<BookInformation book={entry.book} formattedLanguage="English" genres={[]} dict={dict} />);
    expect(screen.queryByTestId('book-genres')).not.toBeInTheDocument();
    rerender(<BookInformation book={entry.book} formattedLanguage="English" genres={[genre]} dict={dict} />);
    expect(within(screen.getByTestId('book-genres')).getByText('Science Fiction')).toBeInTheDocument();
    rerender(<BookInformation book={entry.book} formattedLanguage="English" genres={[genre, { id: '99999999-9999-4999-8999-999999999999', name: 'Political Philosophy', normalized_name: 'political philosophy' }]} dict={dict} />);
    expect(within(screen.getByTestId('book-genres')).getByText('Political Philosophy')).toBeInTheDocument();
  });

  it('12. keeps private Categories out of public rendering while allowing Genres', () => {
    const owner: PublicOwnerProfile = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', username: 'reader', public_slug: 'reader', full_name: 'Reader', avatar_url: null, is_public: true };
    render(<PublicBookClient entry={entry} owner={owner} dict={dict} />);
    expect(screen.queryByText('To Research')).not.toBeInTheDocument();
    expect(screen.getByText('Science Fiction')).toBeInTheDocument();
  });

  it('13. keeps EN/TR organization dictionaries in parity and mobile controls stacked', () => {
    const english = getDictionary('en').organization;
    const turkish = getDictionary('tr').organization;
    expect(Object.keys(english)).toEqual(Object.keys(turkish));
    const { container } = render(<LibraryOrganizationFilters categories={[]} genres={[]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} />);
    fireEvent.click(screen.getByTestId('library-filters-button'));
    expect(container.querySelector('.grid-cols-1')).toBeInTheDocument();
    expect(screen.getByTestId('manage-categories-button')).toHaveClass('h-11');
  });
});
