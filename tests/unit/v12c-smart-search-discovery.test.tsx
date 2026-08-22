// @vitest-environment jsdom

import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntryWithBook } from '@/lib/queries/library';

const navigation = vi.hoisted(() => ({ push: vi.fn(), search: '' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { LibraryOrganizationFilters } from '@/components/library/library-organization-filters';
import { getDictionary } from '@/lib/utils/i18n';
import {
  applyLibraryStructuredFilters,
  clearLibraryDiscoveryParams,
  parseExistenceFilter,
  parseRatingFilter,
  ratingMatches,
} from '@/lib/utils/library-discovery';
import { filterAndRankLibraryEntries } from '@/lib/utils/search-utils';

const dict = getDictionary('en');
const category = { id: 'cat-philosophy', name: 'Philosophy', normalized_name: 'philosophy', usage_count: 2 };
const genre = { id: 'genre-dystopia', name: 'Dystopian', normalized_name: 'dystopian' };

function entry({ id, title, ...overrides }: Partial<LibraryEntryWithBook> & { id: string; title: string }): LibraryEntryWithBook {
  return {
    id,
    work_id: `work-${id}`,
    status: 'want_to_read',
    started_at: null,
    read_at: null,
    added_at: '2026-08-22T10:00:00Z',
    updated_at: '2026-08-22T10:00:00Z',
    share_token: `token-${id}`,
    is_shared: false,
    rating: null,
    has_notes: false,
    has_quotes: false,
    book: {
      id: `book-${id}`,
      title,
      subtitle: null,
      description: null,
      cover_url: null,
      publication_year: 2026,
      language: 'en',
      publisher: null,
      primary_isbn: null,
    },
    authors: [],
    categories: [],
    genres: [],
    ...overrides,
  };
}

const insan = entry({
  id: 'insan',
  title: 'İnsan Sonrası',
  rating: 5,
  has_notes: true,
  has_quotes: true,
  book: {
    id: 'book-insan', title: 'İnsan Sonrası', subtitle: 'Posthuman Futures', description: null,
    cover_url: null, publication_year: 2014, language: 'tr', publisher: 'Kolektif Kitap', primary_isbn: '9786055029272',
  },
  authors: [{ id: 'author-rosi', name: 'Rosi Braidotti' }],
  categories: [category],
  genres: [genre],
});
const future = entry({ id: 'future', title: 'Future Philosophy', rating: 4, categories: [category] });
const unrated = entry({ id: 'unrated', title: 'Kürk Mantolu Madonna', authors: [{ id: 'author-sabahattin', name: 'Sabahattin Ali' }] });
const fields = (item: LibraryEntryWithBook) => ({
  title: item.book.title,
  subtitle: item.book.subtitle,
  authors: item.authors.map(({ name }) => name),
  publisher: item.book.publisher,
  isbn: item.book.primary_isbn,
  categories: item.categories?.map(({ name }) => name),
  genres: item.genres?.map(({ name }) => name),
});

beforeEach(() => {
  vi.clearAllMocks();
  navigation.search = 'q=future&status=want_to_read&sort=title&tab=owned';
});
afterEach(() => cleanup());

describe('V1.2C deterministic Smart Search', () => {
  it('returns the active collection for an empty query and searches every approved bibliographic field', () => {
    const entries = [insan, future, unrated];
    expect(filterAndRankLibraryEntries(entries, '   ', fields).matches).toEqual(entries);
    for (const query of ['insan', 'braidotti', '9786055029272', 'kolektif', 'dystopian', 'Posthuman']) {
      expect(filterAndRankLibraryEntries(entries, query, fields).matches[0]).toBe(insan);
    }
    expect(filterAndRankLibraryEntries(entries, 'philosophy', fields).matches).toEqual(expect.arrayContaining([insan, future]));
  });

  it('keeps Turkish and accented-Latin normalization useful without weakening English', () => {
    expect(filterAndRankLibraryEntries([insan], 'INSAN', fields).matches).toEqual([insan]);
    expect(filterAndRankLibraryEntries([unrated], 'kurk', fields).matches).toEqual([unrated]);
    expect(filterAndRankLibraryEntries([future], 'future', fields).matches).toEqual([future]);
  });

  it('ranks exact ISBN and exact title ahead of weaker matches while preserving stable ties', () => {
    const isbnMention = entry({ id: 'isbn-mention', title: '9786055029272 Reference Guide' });
    expect(filterAndRankLibraryEntries([isbnMention, insan], '9786055029272', fields).matches[0]).toBe(insan);
    const exact = entry({ id: 'exact', title: 'Future' });
    expect(filterAndRankLibraryEntries([future, exact], 'future', fields).matches[0]).toBe(exact);
  });

  it('returns no matches for irrelevant text and offers only conservative suggestions', () => {
    expect(filterAndRankLibraryEntries([insan], 'astronomy', fields).matches).toEqual([]);
    expect(filterAndRankLibraryEntries([insan], 'insna sonrasi', fields).suggestion).toBe('İnsan Sonrası');
  });
});

describe('V1.2C structured AND filters and URL contract', () => {
  it('implements exact 5, threshold ratings, and unrated semantics', () => {
    expect(ratingMatches(5, '5')).toBe(true);
    expect(ratingMatches(4, '5')).toBe(false);
    expect(ratingMatches(4, '4plus')).toBe(true);
    expect(ratingMatches(3, '4plus')).toBe(false);
    expect(ratingMatches(null, 'unrated')).toBe(true);
    expect(ratingMatches(1, '1plus')).toBe(true);
  });

  it('composes Category, Genre, Rating, Has Notes, and Has Quotes with AND semantics', () => {
    const matches = applyLibraryStructuredFilters([insan, future, unrated], {
      categoryId: category.id,
      genreId: genre.id,
      rating: '4plus',
      hasNotes: true,
      hasQuotes: true,
    });
    expect(matches).toEqual([insan]);
    expect(applyLibraryStructuredFilters([insan, future], { rating: '5' })).toEqual([insan]);
    expect(applyLibraryStructuredFilters([insan, future], { rating: '4plus' })).toEqual([insan, future]);
    expect(applyLibraryStructuredFilters([insan, unrated], { rating: 'unrated' })).toEqual([unrated]);
  });

  it('fails malformed URL values safely and treats only explicit true as an existence filter', () => {
    expect(parseRatingFilter('4plus')).toBe('4plus');
    expect(parseRatingFilter('4.5')).toBeNull();
    expect(parseRatingFilter('garbage')).toBeNull();
    expect(parseExistenceFilter('true')).toBe(true);
    expect(parseExistenceFilter('false')).toBe(false);
    expect(parseExistenceFilter(undefined)).toBe(false);
  });

  it('Clear All removes only discovery state and preserves unrelated route state', () => {
    const params = clearLibraryDiscoveryParams(new URLSearchParams('q=x&status=read&sort=author&category=c&genre=g&rating=5&has_notes=true&has_quotes=true&tab=owned'));
    expect(params.toString()).toBe('tab=owned');
  });
});

describe('V1.2C filter UX', () => {
  it('uses a compact named disclosure with all filters and preserves other URL state', () => {
    render(<LibraryOrganizationFilters categories={[category]} genres={[genre]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} />);
    const trigger = screen.getByTestId('library-filters-button');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.change(screen.getByTestId('rating-filter-select'), { target: { value: '4plus' } });
    expect(navigation.push).toHaveBeenCalledWith(expect.stringContaining('rating=4plus'));
    expect(navigation.push).toHaveBeenCalledWith(expect.stringContaining('q=future'));
    expect(screen.getByTestId('has-notes-filter')).toHaveAttribute('aria-pressed', 'false');
  });

  it('renders independently removable wrapping chips and a discovery-only Clear All', () => {
    navigation.search = 'q=future&category=cat-philosophy&genre=genre-dystopia&rating=4plus&has_notes=true&has_quotes=true&tab=owned';
    render(<LibraryOrganizationFilters categories={[category]} genres={[genre]} currentCategoryId={category.id} currentGenreId={genre.id} currentRating="4plus" currentHasNotes currentHasQuotes onManageCategories={vi.fn()} dict={dict} />);
    const chips = screen.getByTestId('active-organization-filters');
    expect(chips).toHaveClass('flex-wrap');
    fireEvent.click(screen.getByRole('button', { name: dict.discovery.clearNotes }));
    expect(navigation.push).toHaveBeenLastCalledWith(expect.not.stringContaining('has_notes=true'));
    expect(navigation.push).toHaveBeenLastCalledWith(expect.stringContaining('rating=4plus'));
    fireEvent.click(screen.getByTestId('clear-all-discovery-filters'));
    expect(navigation.push).toHaveBeenLastCalledWith('/library?tab=owned');
  });

  it('closes the filter disclosure with Escape and restores trigger focus', () => {
    render(<LibraryOrganizationFilters categories={[]} genres={[]} currentCategoryId={null} currentGenreId={null} onManageCategories={vi.fn()} dict={dict} />);
    const trigger = screen.getByTestId('library-filters-button');
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('keeps EN/TR discovery dictionaries in exact parity', () => {
    expect(Object.keys(getDictionary('en').discovery)).toEqual(Object.keys(getDictionary('tr').discovery));
  });

  it('loads only annotation entry identifiers and adds no AI/provider dependency to Library search', () => {
    const source = readFileSync(join(process.cwd(), 'src/lib/queries/library.ts'), 'utf8');
    const discoveryQuery = source.slice(source.indexOf('async function loadPersonalDiscoveryExistence'), source.indexOf('export type LibraryDiscoveryResult'));
    expect(discoveryQuery).toContain("select('entry_id')");
    expect(discoveryQuery).not.toMatch(/select\([^)]*(body|quote_text)/);
    expect(source).not.toMatch(/getUserLibraryDiscovery[\s\S]{0,500}(openai|gemini|provider)/i);
  });
});
