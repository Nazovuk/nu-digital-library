import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'test-user' } } }) } }),
}));

vi.mock('@/lib/utils/locale-server', () => ({ getAppLocale: async () => 'en' }));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }) }),
  }),
}));

vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: class {
    setHints() {}
    decodeFromConstraints() { return Promise.resolve({ stop: vi.fn() }); }
    decodeFromImageUrl() { return Promise.resolve(null); }
  },
}));

vi.mock('@/lib/actions/providers', () => ({ getConnectedProvidersMetadataAction: vi.fn(async () => []) }));
vi.mock('@/lib/actions/bookshelf', () => ({
  analyzeBookshelfVisionAction: vi.fn(),
  batchAddBookshelfBooksAction: vi.fn(),
  findSpineCandidatesAction: vi.fn(),
}));

vi.mock('@/lib/services/ocr/image-preprocessing', () => ({
  preprocessCoverImage: vi.fn(async () => ({ blob: new Blob(['image'], { type: 'image/jpeg' }), dataUrl: 'data:image/jpeg;base64,aW1hZ2U=' })),
}));
vi.mock('@/lib/services/ocr/ocr-service', () => ({
  recognizeCoverText: vi.fn(async () => ({ rawText: '1984 George Orwell', lines: ['1984', 'George Orwell'], confidence: 92, suggestedTitle: '1984', suggestedAuthor: 'George Orwell' })),
  createReusableOcrWorker: vi.fn(),
  terminateReusableWorker: vi.fn(),
}));

vi.mock('@/lib/actions/library', () => ({
  addBookToLibrary: vi.fn(),
  addIdentifiedBookAction: vi.fn(),
  analyzeSingleCoverPhotoAction: vi.fn(),
  identifyBookFromCoverAction: vi.fn(),
  lookupIsbnAction: vi.fn(),
  resolveBarcodeEditionContextAction: vi.fn(),
  searchBookCandidatesAction: vi.fn(),
}));

import AddBookHubPage from '@/app/(app)/library/add/page';
import BarcodeScanPage from '@/app/(app)/library/add/barcode/page';
import CoverScanPage from '@/app/(app)/library/add/cover/page';
import CatalogSearchPage from '@/app/(app)/library/add/search/page';
import BookshelfScanPage, { BookshelfAddSelectionButton, BookshelfReviewSummary } from '@/app/(app)/library/add/bookshelf/page';
import { AddBookForm } from '@/components/library/add-book-form';
import { BookCandidateConfirmation } from '@/components/library/book-confirmation';
import { DuplicateDialog } from '@/components/library/duplicate-dialog';
import { getDictionary } from '@/lib/utils/i18n';
import {
  addBookToLibrary,
  addIdentifiedBookAction,
  analyzeSingleCoverPhotoAction,
  lookupIsbnAction,
  searchBookCandidatesAction,
} from '@/lib/actions/library';
import type { BookCandidate } from '@/lib/services/books/types';

const dict = getDictionary('en');
const candidate = {
  title: '1984', subtitle: null, authors: ['George Orwell'], description: 'A novel.', publicationYear: 1949,
  publishedDate: '1949', publisher: 'Secker & Warburg', language: 'en', isbn13: '9780141036144', isbn10: null,
  coverUrl: 'https://example.com/1984.jpg', provider: 'google_books', providerId: 'book-1984', editionKey: null,
  sourceUrl: null, confidence: 'high', matchType: 'exact_isbn', matchReasons: ['isbn'],
} as BookCandidate;

beforeEach(() => {
  vi.mocked(addBookToLibrary).mockResolvedValue({ ok: true, success: true, entryId: 'entry-1' });
  vi.mocked(addIdentifiedBookAction).mockResolvedValue({ success: true, entryId: 'entry-1', alreadyInLibrary: false });
  vi.mocked(analyzeSingleCoverPhotoAction).mockResolvedValue({
    success: true,
    evidence: { final: { title: '1984', author: 'George Orwell' } },
    candidates: [candidate],
  } as never);
  vi.mocked(lookupIsbnAction).mockResolvedValue({ success: true, results: [{ providerCandidate: candidate }] } as never);
  vi.mocked(searchBookCandidatesAction).mockResolvedValue({ success: true, candidates: [candidate] } as never);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:cover') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  push.mockClear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('V1.1A Batch 5 actual ingestion UI', () => {
  it('1. Add Book landing shows all five supported methods', async () => {
    render(await AddBookHubPage());
    for (const label of ['Scan Barcode', 'Scan Bookshelf', 'Search for a Book', 'Scan Book Cover', 'Enter Manually']) {
      expect(screen.getByRole('heading', { name: label })).toBeInTheDocument();
    }
  });

  it('2. Barcode route retains camera and manual ISBN fallback', () => {
    render(<BarcodeScanPage />);
    expect(screen.getByRole('button', { name: 'Start Camera' })).toBeInTheDocument();
    expect(screen.getByLabelText('Type ISBN Manually')).toBeInTheDocument();
    expect(screen.getByText('Upload Barcode Image')).toBeInTheDocument();
  });

  it('3. Barcode found state renders the real candidate review', async () => {
    render(<BarcodeScanPage />);
    fireEvent.change(screen.getByLabelText('Type ISBN Manually'), { target: { value: candidate.isbn13 } });
    fireEvent.click(screen.getByRole('button', { name: 'Look up ISBN' }));
    expect(await screen.findByTestId('candidate-confirmation')).toHaveTextContent('1984');
  });

  it('4. Barcode unresolved state offers truthful fallback paths', async () => {
    vi.mocked(lookupIsbnAction).mockResolvedValueOnce({ success: false, results: [] } as never);
    render(<BarcodeScanPage />);
    fireEvent.change(screen.getByLabelText('Type ISBN Manually'), { target: { value: candidate.isbn13 } });
    fireEvent.click(screen.getByRole('button', { name: 'Look up ISBN' }));
    expect(await screen.findByTestId('no-result-panel')).toHaveTextContent(candidate.isbn13!);
    expect(screen.getByRole('link', { name: 'Scan Cover' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search by Title or Author' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add with this ISBN' })).toBeInTheDocument();
  });

  it('5. Cover identification proceeds from photo to candidate review', async () => {
    render(<CoverScanPage />);
    const input = screen.getByText('Upload Cover Image').closest('label')?.querySelector('input[type="file"]');
    expect(input).toBeTruthy();
    fireEvent.change(input!, { target: { files: [new File(['cover'], 'cover.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByRole('heading', { name: 'Check the details' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /1984/ }));
    expect(await screen.findByTestId('candidate-confirmation')).toHaveTextContent('George Orwell');
  });

  it('6. Bookshelf normal state does not expose developer diagnostics', async () => {
    render(<BookshelfScanPage />);
    expect((await screen.findAllByRole('heading', { name: 'Scan Bookshelf' })).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Debug View|OCR|Pipeline|Provider/i)).not.toBeInTheDocument();
  });

  it('7. Bookshelf review states are visually and textually distinguishable', () => {
    render(<BookshelfReviewSummary ready={6} alreadyInLibrary={1} coverRequired={1} needsReview={2} dict={dict} />);
    expect(screen.getByText('Ready: 6')).toBeInTheDocument();
    expect(screen.getByText('Already in Library: 1')).toBeInTheDocument();
    expect(screen.getByText('Cover required: 1')).toBeInTheDocument();
    expect(screen.getByText('Needs review: 2')).toBeInTheDocument();
  });

  it('8. Bookshelf selected-book add control remains actionable', () => {
    const onClick = vi.fn();
    render(<BookshelfAddSelectionButton count={3} disabled={false} isLoading={false} dict={dict} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add selected books (3)' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('9. Candidate confirmation displays cover, title, author, and exact ISBN truth', () => {
    render(<BookCandidateConfirmation candidate={candidate} dict={dict} onSuccess={vi.fn()} scannedIsbn="9780141036144" />);
    expect(screen.getByTestId('candidate-cover')).toHaveAttribute('src', candidate.coverUrl);
    expect(screen.getByTestId('candidate-title')).toHaveTextContent('1984');
    expect(screen.getByTestId('candidate-author')).toHaveTextContent('George Orwell');
    expect(screen.getByTestId('candidate-isbn')).toHaveTextContent('9780141036144');
    expect(screen.queryByText(/Match Evidence|High Match|Provider/i)).not.toBeInTheDocument();
  });

  it('10. Candidate confirmation keeps the reading-status selector', () => {
    render(<BookCandidateConfirmation candidate={candidate} dict={dict} onSuccess={vi.fn()} />);
    const reading = screen.getByRole('button', { name: 'Reading' });
    fireEvent.click(reading);
    expect(reading).toHaveAttribute('aria-pressed', 'true');
  });

  it('11. Duplicate choice remains explicit and functional', () => {
    const same = vi.fn();
    const different = vi.fn();
    render(<DuplicateDialog isOpen onClose={vi.fn()} dict={dict} isAmbiguous onSelectSameWork={same} onSelectDifferentWork={different} />);
    fireEvent.click(screen.getByRole('button', { name: 'Same book, another edition' }));
    fireEvent.click(screen.getByRole('button', { name: 'A different book' }));
    expect(same).toHaveBeenCalledOnce();
    expect(different).toHaveBeenCalledOnce();
  });

  it('12. Search result selection continues into confirmation', async () => {
    render(<CatalogSearchPage />);
    fireEvent.change(screen.getByLabelText('Enter book title, author, or ISBN...'), { target: { value: '1984' } });
    expect(await screen.findByRole('button', { name: 'Review book' }, { timeout: 1500 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Review book' }));
    expect(screen.getByTestId('candidate-confirmation')).toHaveTextContent('1984');
  });

  it('13. Manual entry keeps required identity fields and submission', async () => {
    render(<AddBookForm dict={dict} />);
    fireEvent.change(screen.getByLabelText(/Book Title/), { target: { value: 'The Trial' } });
    fireEvent.change(screen.getByLabelText(/Author/), { target: { value: 'Franz Kafka' } });
    fireEvent.click(screen.getByTestId('submit-button'));
    await waitFor(() => expect(addBookToLibrary).toHaveBeenCalledOnce());
  });

  it('14. Loading state announces user-facing lookup language', async () => {
    vi.mocked(lookupIsbnAction).mockReturnValueOnce(new Promise(() => {}) as never);
    render(<BarcodeScanPage />);
    fireEvent.change(screen.getByLabelText('Type ISBN Manually'), { target: { value: candidate.isbn13 } });
    fireEvent.click(screen.getByRole('button', { name: 'Look up ISBN' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Looking up ISBN...');
  });

  it('15. Core duplicate dialog is accessible and closes with Escape', async () => {
    const onClose = vi.fn();
    render(<DuplicateDialog isOpen onClose={onClose} dict={dict} />);
    expect(screen.getByRole('dialog', { name: 'Already in your library' })).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('16. Narrow-width control structures use mobile-first layouts', async () => {
    const { container } = render(await AddBookHubPage());
    expect(container.querySelectorAll('.grid-cols-1').length).toBeGreaterThan(1);
    expect(container.querySelector('.md\\:grid-cols-2')).toBeTruthy();
    expect(container.querySelector('.md\\:grid-cols-3')).toBeTruthy();
  });
});
