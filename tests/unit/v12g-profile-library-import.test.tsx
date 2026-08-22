// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryImportSection } from '@/components/profile/library-import-section';
import { getDictionary } from '@/lib/utils/i18n';
import { importLibraryBackupAction, previewLibraryImportAction } from '@/lib/actions/library-import';

vi.mock('@/lib/actions/library-import', () => ({
  previewLibraryImportAction: vi.fn(),
  importLibraryBackupAction: vi.fn(),
}));

const preview = {
  success: true as const,
  summary: { total: 4, newBooks: 1, alreadyPresent: 1, willMerge: 1, reviewRequired: 1, invalid: 0 },
  items: [
    { sourceIndex: 0, title: 'New Book', author: 'Author', isbn13: '9780306406157', status: 'new' as const, reason: null, importedSharedState: false },
    { sourceIndex: 1, title: 'Existing Book', author: 'Author', isbn13: null, status: 'already_present' as const, reason: null, importedSharedState: false },
    { sourceIndex: 2, title: 'Merge Book', author: 'Author', isbn13: null, status: 'merge' as const, reason: null, importedSharedState: false },
    { sourceIndex: 3, title: 'Ambiguous Very Long Book Title That Must Wrap Safely', author: 'Author', isbn13: null, status: 'review_required' as const, reason: 'ambiguous_work', importedSharedState: true },
  ],
};

function jsonFile(name = 'nu-library.json', size?: number) {
  const file = new File(['{}'], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => '{"portable":true}' });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  return file;
}

async function chooseAndPreview() {
  fireEvent.change(screen.getByLabelText(/JSON backup|JSON yedeği/i), { target: { files: [jsonFile()] } });
  await waitFor(() => expect(screen.getByTestId('import-file-name')).toHaveTextContent('nu-library.json'));
  fireEvent.click(screen.getByTestId('preview-import-button'));
  await waitFor(() => expect(screen.getByTestId('import-preview')).toBeInTheDocument());
}

describe('V1.2G Profile import UI', () => {
  beforeEach(() => {
    vi.mocked(previewLibraryImportAction).mockReset();
    vi.mocked(importLibraryBackupAction).mockReset();
    vi.mocked(previewLibraryImportAction).mockResolvedValue(preview);
  });

  afterEach(() => cleanup());

  it('renders labelled 44px controls, file constraints and mobile-safe stacked structure', () => {
    const dict = getDictionary('en');
    render(<LibraryImportSection dict={dict} />);
    expect(screen.getByRole('heading', { name: dict.profile.importLibraryTitle })).toBeInTheDocument();
    expect(screen.getByLabelText(dict.profile.importChooseFile)).toHaveAttribute('accept', '.json,application/json');
    expect(screen.getByTestId('preview-import-button')).toHaveClass('h-11', 'w-full', 'sm:w-auto');
    expect(screen.getByText(dict.profile.importFileHelp)).toBeInTheDocument();
  });

  it('keeps visible import copy in EN/TR dictionary parity', () => {
    const en = getDictionary('en');
    const tr = getDictionary('tr');
    expect(Object.keys(en.profile)).toEqual(Object.keys(tr.profile));
    const rendered = render(<LibraryImportSection dict={en} />);
    expect(screen.getByText(en.profile.importLibraryDescription)).toBeInTheDocument();
    rendered.rerender(<LibraryImportSection dict={tr} />);
    expect(screen.getByRole('heading', { name: tr.profile.importLibraryTitle })).toBeInTheDocument();
  });

  it('shows compact preview counts and only useful review rows', async () => {
    render(<LibraryImportSection dict={getDictionary('en')} />);
    await chooseAndPreview();
    expect(screen.getByText('Books in file').parentElement).toHaveTextContent('4');
    expect(screen.getByText('New').parentElement).toHaveTextContent('1');
    expect(screen.getByTestId('import-review-items')).toHaveTextContent('Ambiguous Very Long Book Title');
    expect(screen.getByTestId('import-review-items').querySelector('.break-words')).not.toBeNull();
  });

  it('uses an accessible confirmation dialog with Escape and focus restoration', async () => {
    const dict = getDictionary('en');
    render(<LibraryImportSection dict={dict} />);
    await chooseAndPreview();
    const trigger = screen.getByTestId('open-import-confirmation');
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: dict.profile.importConfirmTitle })).toHaveAttribute('aria-modal', 'true');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('confirm-library-import')));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('library-import-confirm-dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('imports only after confirmation and announces partial completion safely', async () => {
    vi.mocked(importLibraryBackupAction).mockResolvedValue({
      success: true, status: 'partial',
      counts: { total: 4, imported: 1, merged: 1, alreadyPresent: 1, reviewRequired: 1, skipped: 1, failed: 0 },
      items: [],
    });
    vi.mocked(previewLibraryImportAction).mockResolvedValue(preview);
    const dict = getDictionary('en');
    render(<LibraryImportSection dict={dict} />);
    await chooseAndPreview();
    fireEvent.click(screen.getByTestId('open-import-confirmation'));
    fireEvent.click(screen.getByTestId('confirm-library-import'));
    await waitFor(() => expect(importLibraryBackupAction).toHaveBeenCalledWith('{"portable":true}'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(dict.profile.importPartial));
  });

  it('rejects non-JSON and oversized files before preview', async () => {
    const dict = getDictionary('en');
    render(<LibraryImportSection dict={dict} />);
    fireEvent.change(screen.getByLabelText(dict.profile.importChooseFile), { target: { files: [jsonFile('backup.csv')] } });
    expect(screen.getByRole('alert')).toHaveTextContent(dict.profile.importUnsupportedFile);
    fireEvent.change(screen.getByLabelText(dict.profile.importChooseFile), { target: { files: [jsonFile('backup.json', 5 * 1024 * 1024 + 1)] } });
    expect(screen.getByRole('alert')).toHaveTextContent(dict.profile.importFileTooLarge);
    expect(previewLibraryImportAction).not.toHaveBeenCalled();
  });
});
