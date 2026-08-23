// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LibraryHealthDashboard } from '@/components/library/library-health-dashboard';
import type { LibraryHealthResult } from '@/lib/queries/library-health';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');

const result: LibraryHealthResult = {
  scannedEntries: 3,
  findings: [
    { id: 'possible-1', kind: 'possible_duplicate', severity: 'review', entryIds: ['entry-1', 'entry-2'], entryTitles: ['Book One', 'Book One'], title: 'Possible duplicate work', description: 'Review this.', action: 'review' },
    { id: 'editions-1', kind: 'multiple_editions', severity: 'info', entryIds: ['entry-3'], entryTitles: ['Book Three'], title: 'Multiple editions available', description: 'Different editions.', action: 'view_editions' },
    { id: 'metadata-1', kind: 'metadata', severity: 'review', entryIds: ['entry-3'], entryTitles: ['Book Three'], title: 'Metadata needs review', description: 'Review metadata.', action: 'review', metadataIssues: ['cover', 'isbn'], metadataEnrichableIssues: ['cover'] },
  ],
};

describe('V1.3B Library Health dashboard', () => {
  afterEach(() => cleanup());

  it('renders owner-facing summary and findings without technical IDs', () => {
    render(<LibraryHealthDashboard result={result} dict={dict} />);
    expect(screen.getByRole('heading', { name: dict.health.title })).toBeTruthy();
    expect(screen.getByTestId('health-summary')).toHaveTextContent('3 books checked');
    expect(screen.getByTestId('library-health-dashboard').textContent).not.toContain('entry-1');
    expect(screen.getByTestId('library-health-dashboard').textContent).not.toContain('RPC');
    expect(screen.queryByText(/Fix all/i)).toBeNull();
  });

  it('filters duplicates, editions and metadata without changing findings', () => {
    render(<LibraryHealthDashboard result={result} dict={dict} />);
    fireEvent.click(screen.getByTestId('health-filter-duplicates'));
    expect(screen.getByTestId('health-finding-possible_duplicate')).toBeTruthy();
    expect(screen.queryByTestId('health-finding-multiple_editions')).toBeNull();
    fireEvent.click(screen.getByTestId('health-filter-editions'));
    expect(screen.getByTestId('health-finding-multiple_editions')).toBeTruthy();
    fireEvent.click(screen.getByTestId('health-filter-metadata'));
    expect(screen.getByTestId('health-finding-metadata')).toBeTruthy();
  });

  it('uses owner-safe actions for findings', () => {
    render(<LibraryHealthDashboard result={result} dict={dict} />);
    expect(screen.getAllByTestId('health-finding-action')[0]).toHaveAttribute('href', '/library/entry-1');
    fireEvent.click(screen.getByTestId('health-filter-metadata'));
    expect(screen.getByTestId('health-finding-action')).toHaveAttribute('href', '/library/entry-3?focus=metadata');
    expect(screen.getByTestId('health-finding-metadata')).toHaveTextContent('ISBN missing');
    expect(screen.getByTestId('health-finding-metadata')).toHaveTextContent(dict.health.someFieldsRecoverable);
    fireEvent.click(screen.getByTestId('health-filter-editions'));
    expect(screen.getByText(dict.health.viewEditions)).toBeTruthy();
  });

  it('renders a healthy state when there are no findings', () => {
    render(<LibraryHealthDashboard result={{ findings: [], scannedEntries: 2 }} dict={dict} />);
    expect(screen.getByTestId('health-healthy-state')).toHaveTextContent(dict.health.healthyTitle);
    expect(screen.queryByTestId('health-findings')).toBeNull();
  });
});
