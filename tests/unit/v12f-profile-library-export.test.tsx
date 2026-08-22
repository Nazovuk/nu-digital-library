import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryExportSection } from '@/components/profile/library-export-section';
import { getDictionary } from '@/lib/utils/i18n';

describe('V1.2F Profile library export', () => {
  const fetchMock = vi.fn();
  const createObjectUrl = vi.fn(() => 'blob:library-export');
  const revokeObjectUrl = vi.fn();
  const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

  beforeEach(() => {
    fetchMock.mockReset();
    createObjectUrl.mockClear();
    revokeObjectUrl.mockClear();
    anchorClick.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrl });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectUrl });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders a compact mobile-first EN owner export surface with accessible controls', () => {
    const dict = getDictionary('en');
    render(<LibraryExportSection dict={dict} />);
    const section = screen.getByTestId('profile-export-section');
    expect(screen.getByRole('heading', { name: dict.profile.yourDataTitle })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: dict.profile.exportJsonButton })).toHaveClass('h-11', 'w-full');
    expect(screen.getByRole('button', { name: dict.profile.exportCsvButton })).toHaveClass('h-11', 'w-full');
    expect(section.querySelector('.grid')).toHaveClass('grid-cols-1', 'sm:grid-cols-2');
    expect(section).toHaveAttribute('aria-busy', 'false');
  });

  it('keeps all visible export strings in EN/TR parity', () => {
    const en = getDictionary('en');
    const tr = getDictionary('tr');
    expect(Object.keys(en.profile)).toEqual(Object.keys(tr.profile));

    const { rerender } = render(<LibraryExportSection dict={en} />);
    expect(screen.getByText(en.profile.exportLibraryDescription)).toBeInTheDocument();
    rerender(<LibraryExportSection dict={tr} />);
    expect(screen.getByRole('heading', { name: tr.profile.yourDataTitle })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tr.profile.exportJsonButton })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tr.profile.exportCsvButton })).toBeInTheDocument();
  });

  it('downloads the authenticated JSON response using its safe server filename', async () => {
    fetchMock.mockResolvedValue(new Response('{"version":1}', {
      status: 200,
      headers: { 'content-disposition': 'attachment; filename="nu-digital-library-2026-08-22.json"' },
    }));
    render(<LibraryExportSection dict={getDictionary('en')} />);
    fireEvent.click(screen.getByTestId('export-json-button'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/library/export?format=json', {
      method: 'GET', credentials: 'same-origin', cache: 'no-store',
    }));
    await waitFor(() => expect(anchorClick).toHaveBeenCalledOnce());
    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:library-export');
    expect(screen.getByRole('status')).toHaveTextContent(getDictionary('en').profile.exportReady);
  });

  it('exposes busy and safe alert states without leaking server details', async () => {
    let resolveResponse: ((response: Response) => void) | undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => { resolveResponse = resolve; }));
    const dict = getDictionary('en');
    render(<LibraryExportSection dict={dict} />);
    fireEvent.click(screen.getByTestId('export-csv-button'));
    expect(screen.getByTestId('profile-export-section')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('export-json-button')).toBeDisabled();
    resolveResponse?.(new Response('private SQL error', { status: 500 }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(dict.profile.exportFailed));
    expect(screen.queryByText(/private SQL error/i)).not.toBeInTheDocument();
  });
});
