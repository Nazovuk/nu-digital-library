// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LibraryInsightsDashboard } from '@/components/library/library-insights-dashboard';
import type { LibraryInsights } from '@/lib/utils/library-insights';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');
const insights: LibraryInsights = {
  total: 10,
  statusCounts: { read: 4, reading: 2, want_to_read: 3, to_buy: 1 },
  statusDistribution: [
    { status: 'read', count: 4, percentage: 40 },
    { status: 'reading', count: 2, percentage: 20 },
    { status: 'want_to_read', count: 3, percentage: 30 },
    { status: 'to_buy', count: 1, percentage: 10 },
  ],
  averageRating: 4.3,
  ratedBooks: 7,
  ratingDistribution: [
    { rating: 5, count: 3 }, { rating: 4, count: 2 }, { rating: 3, count: 1 }, { rating: 2, count: 1 }, { rating: 1, count: 0 },
  ],
  booksAddedOverTime: [{ label: '2026-01', count: 4 }, { label: '2026-02', count: 6 }],
  growthGrouping: 'month',
  topCategories: [{ name: 'Work', count: 4 }, { name: 'Personal', count: 2 }],
  topGenres: [{ name: 'Fiction', count: 6 }, { name: 'History', count: 2 }],
};

const emptyInsights: LibraryInsights = {
  total: 0,
  statusCounts: { read: 0, reading: 0, want_to_read: 0, to_buy: 0 },
  statusDistribution: [
    { status: 'read', count: 0, percentage: 0 }, { status: 'reading', count: 0, percentage: 0 }, { status: 'want_to_read', count: 0, percentage: 0 }, { status: 'to_buy', count: 0, percentage: 0 },
  ],
  averageRating: null,
  ratedBooks: 0,
  ratingDistribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 0 })),
  booksAddedOverTime: [], growthGrouping: 'month', topCategories: [], topGenres: [],
};

describe('V1.3A Library Insights dashboard', () => {
  afterEach(() => cleanup());

  it('renders an authenticated dashboard heading and library back link', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    expect(screen.getByTestId('library-insights-dashboard')).toBeTruthy();
    expect(screen.getByRole('heading', { name: dict.insights.title })).toBeTruthy();
    expect(screen.getByTestId('insights-back-link').getAttribute('href')).toBe('/library');
  });

  it('keeps the complete status row on Insights with Insights current', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    const nav = screen.getByTestId('insights-status-nav');
    expect(within(nav).getByText(dict.library.filterAll)).toBeTruthy();
    expect(within(nav).getByText(dict.library.filterRead)).toBeTruthy();
    expect(within(nav).getByText(dict.library.filterReading)).toBeTruthy();
    expect(within(nav).getByText(dict.library.filterWantToRead)).toBeTruthy();
    expect(within(nav).getByText(dict.library.filterToBuy)).toBeTruthy();
    expect(screen.getByTestId('insights-current-nav-link').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('insights-current-nav-link').getAttribute('href')).toBe('/library/insights');
  });

  it('renders all overview metric cards', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    expect(screen.getByTestId('insights-overview-cards').querySelectorAll('[data-testid="insights-metric-card"]').length).toBe(6);
    expect(screen.getByTestId('insights-overview-cards').textContent).toContain('10');
    expect(screen.getByTestId('insights-overview-cards').textContent).toContain('4.3 / 5');
  });

  it('renders status distribution with textual labels, counts and percentages', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    const panel = screen.getByTestId('insights-status-distribution');
    expect(within(panel).getByText(dict.insights.read)).toBeTruthy();
    expect(panel.textContent).toContain('40%');
    expect(panel.textContent).toContain('4');
  });

  it('renders growth points with labels and counts', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    const panel = screen.getByTestId('insights-growth');
    expect(panel.textContent).toContain('2026-01');
    expect(panel.textContent).toContain('2026-02');
    expect(panel.textContent).toContain('6');
  });

  it('renders rating distribution as text-backed bars', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    const panel = screen.getByTestId('insights-rating-distribution');
    expect(panel.textContent).toContain('5 / 5');
    expect(panel.textContent).toContain('3');
  });

  it('renders top categories and canonical genres', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    expect(screen.getByTestId('insights-top-categories').textContent).toContain('Work');
    expect(screen.getByTestId('insights-top-genres').textContent).toContain('Fiction');
  });

  it('renders the rating empty state without inventing a zero average', () => {
    render(<LibraryInsightsDashboard insights={{ ...insights, averageRating: null, ratedBooks: 0, ratingDistribution: emptyInsights.ratingDistribution }} dict={dict} locale="en" />);
    expect(screen.getByTestId('insights-rating-distribution').textContent).toContain(dict.insights.noRatingsYet);
    expect(screen.getByTestId('insights-overview-cards').textContent).toContain('—');
  });

  it('renders category and genre empty states', () => {
    render(<LibraryInsightsDashboard insights={{ ...insights, topCategories: [], topGenres: [] }} dict={dict} locale="en" />);
    expect(screen.getByTestId('insights-top-categories').textContent).toContain(dict.insights.noCategoriesYet);
    expect(screen.getByTestId('insights-top-genres').textContent).toContain(dict.insights.noGenresYet);
  });

  it('renders one intentional dashboard empty state for an empty library', () => {
    render(<LibraryInsightsDashboard insights={emptyInsights} dict={dict} locale="en" />);
    expect(screen.getByTestId('library-insights-empty-state')).toBeTruthy();
    expect(screen.queryByTestId('insights-status-nav')).toBeNull();
    expect(screen.queryByTestId('insights-overview-cards')).toBeNull();
    expect(screen.queryByTestId('insights-charts')).toBeNull();
  });

  it('offers an add-book action from the empty dashboard', () => {
    render(<LibraryInsightsDashboard insights={emptyInsights} dict={dict} locale="en" />);
    expect(screen.getByTestId('insights-empty-add-book').getAttribute('href')).toBe('/library/add');
  });

  it('keeps chart panels labelled for assistive technology', () => {
    render(<LibraryInsightsDashboard insights={insights} dict={dict} locale="en" />);
    for (const id of ['insights-status-distribution', 'insights-growth', 'insights-rating-distribution', 'insights-top-categories', 'insights-top-genres']) {
      const panel = screen.getByTestId(id);
      expect(panel.getAttribute('aria-labelledby')).toBe(`${id}-title`);
      expect(screen.getByRole('heading', { name: panel.querySelector('h2')?.textContent ?? '' })).toBeTruthy();
    }
  });
});
