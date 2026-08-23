import React, { useState } from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntryWithBook, PublicOwnerProfile } from '@/lib/queries/library';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  updateProfile: vi.fn(),
  clipboardWrite: vi.fn(),
  profile: {
    id: 'user-123', full_name: 'Jane Reader', username: 'jane', public_slug: 'jane-reader',
    avatar_url: '', preferred_language: 'en', is_public: false,
  },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }));
vi.mock('@/lib/actions/locale', () => ({ updateLocaleAction: vi.fn().mockResolvedValue({ success: true }) }));
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-123', email: 'jane@example.com' } } }) },
    from: () => ({
      select: () => ({ eq: () => ({ single: vi.fn().mockImplementation(async () => ({ data: { ...mocks.profile }, error: null })) }) }),
      update: (payload: unknown) => ({ eq: vi.fn().mockImplementation(async () => { mocks.updateProfile(payload); return { error: null }; }) }),
    }),
    storage: { from: () => ({ upload: vi.fn().mockResolvedValue({ error: null }), getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'https://example.test/avatar.jpg' } }) }) },
  }),
}));

import ProfilePage from '@/app/(app)/profile/page';
import { ShareModal } from '@/components/library/share-modal';
import { PublicLibraryClient } from '@/components/library/public-library-client';
import { PublicBookClient } from '@/components/library/public-book-client';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');
const owner: PublicOwnerProfile = { id: 'user-123', username: 'jane', public_slug: 'jane-reader', full_name: 'Jane Reader', avatar_url: null, is_public: true };
const entry: LibraryEntryWithBook = {
  id: '11111111-1111-4111-8111-111111111111', work_id: '22222222-2222-4222-8222-222222222222',
  status: 'read', started_at: null, read_at: '2026-08-01', added_at: '2026-08-01T10:00:00Z', updated_at: '2026-08-01T10:00:00Z',
  share_token: '33333333-3333-4333-8333-333333333333', is_shared: true,
  book: { id: '44444444-4444-4444-8444-444444444444', title: 'The Left Hand of Darkness', subtitle: null, description: 'A diplomatic journey across a world called Gethen.', cover_url: 'https://example.test/cover.jpg', publication_year: 1969, language: 'en', publisher: 'Ace Books', primary_isbn: '9780441478125' },
  authors: [{ id: '55555555-5555-4555-8555-555555555555', name: 'Ursula K. Le Guin' }],
  editions: [{ id: '66666666-6666-4666-8666-666666666666', title: 'Debug Edition', subtitle: null, cover_url: null, publication_year: 1970, language: 'en', publisher: 'Hidden Publisher', primary_isbn: '9780000000000' }],
};

beforeEach(() => {
  mocks.profile.is_public = false;
  mocks.updateProfile.mockClear();
  mocks.push.mockClear();
  mocks.refresh.mockClear();
  mocks.clipboardWrite.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: mocks.clipboardWrite } });
});

afterEach(() => cleanup());

describe('V1.1A Batch 6 profile, sharing, and public surfaces', () => {
  it('1. renders the user-facing Profile hierarchy', async () => {
    render(<ProfilePage />);
    expect(await screen.findByRole('heading', { name: dict.profile.identityTitle })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: dict.profile.languageLabel })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: dict.profile.sharingTitle })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: dict.profile.accountSecurityTitle })).toBeInTheDocument();
    expect(screen.getByText('jane@example.com')).toBeInTheDocument();
  });

  it('2. keeps technical provider settings reachable but secondary', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { name: dict.profile.identityTitle });
    const advanced = screen.getByTestId('profile-advanced-section');
    expect(advanced).not.toHaveAttribute('open');
    fireEvent.click(within(advanced).getByText(dict.profile.advancedTitle));
    expect(within(advanced).getByRole('link', { name: new RegExp(dict.profile.providersTitle) })).toHaveAttribute('href', '/profile/providers');
  });

  it('3. makes full-library sharing an explicit saved choice', async () => {
    render(<ProfilePage />);
    await screen.findByRole('heading', { name: dict.profile.sharingTitle });
    fireEvent.click(screen.getByTestId('profile-visibility-public'));
    expect(screen.getByText(dict.profile.unsavedSharingNotice)).toBeInTheDocument();
    expect(mocks.updateProfile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('save-profile-button'));
    await waitFor(() => expect(mocks.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ is_public: true })));
  });

  it('4. shows and copies the saved public-library link with live feedback', async () => {
    mocks.profile.is_public = true;
    render(<ProfilePage />);
    const url = await screen.findByTestId('profile-public-url');
    fireEvent.click(screen.getByTestId('profile-copy-public-link'));
    await waitFor(() => expect(mocks.clipboardWrite).toHaveBeenCalledWith(url.textContent));
    expect(screen.getAllByText(dict.profile.linkCopied).length).toBeGreaterThan(0);
  });

  it('5. keeps a private book private until the explicit enable action', async () => {
    const enable = vi.fn().mockResolvedValue({ success: true });
    render(<ShareModal isOpen onClose={vi.fn()} title="The Left Hand of Darkness" text="by Ursula K. Le Guin" url="https://example.test/b/token" dict={dict} shareKind="book" isShared={false} onEnableSharing={enable} />);
    expect(screen.getByTestId('sharing-state')).toHaveAttribute('data-state', 'private');
    expect(screen.queryByTestId('copy-share-link-button')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('enable-sharing-button'));
    await waitFor(() => expect(enable).toHaveBeenCalledOnce());
    expect(screen.getByTestId('sharing-state')).toHaveAttribute('data-state', 'shared');
  });

  it('6. copies the exact unmasked URL and announces success', async () => {
    const url = 'https://example.test/b/33333333-3333-4333-8333-333333333333';
    render(<ShareModal isOpen onClose={vi.fn()} title="Shared book" text="" url={url} dict={dict} />);
    fireEvent.click(screen.getByTestId('copy-share-link-button'));
    await waitFor(() => expect(mocks.clipboardWrite).toHaveBeenCalledWith(url));
    expect(screen.getByTestId('copy-feedback')).toHaveTextContent(dict.share.linkCopiedToast);
  });

  it('7. requires confirmation before disabling an individual share', async () => {
    const disable = vi.fn().mockResolvedValue({ success: true });
    render(<ShareModal isOpen onClose={vi.fn()} title="Shared book" text="" url="https://example.test/b/token" dict={dict} isShared onDisableSharing={disable} />);
    fireEvent.click(screen.getByTestId('disable-sharing-button'));
    expect(disable).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-disable-sharing-button'));
    await waitFor(() => expect(disable).toHaveBeenCalledOnce());
    expect(screen.getByTestId('sharing-state')).toHaveAttribute('data-state', 'private');
  });

  it('8. exposes modal semantics, Escape close, and focus restoration', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>Open share</button><ShareModal isOpen={open} onClose={() => setOpen(false)} title="Shared book" text="" url="https://example.test/b/token" dict={dict} /></>;
    }
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open share' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: dict.share.shareBookTitle })).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('9. renders a cover-first public library without authenticated controls', () => {
    render(<PublicLibraryClient owner={owner} ownerName="Jane Reader" entries={[entry]} dict={dict} currentSort="added_at" currentSearch="" currentStatus={null} identifier="jane-reader" />);
    expect(screen.getByRole('heading', { name: 'Jane Reader’s Library' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: entry.book.title })).toBeInTheDocument();
    expect(screen.getByText('Ursula K. Le Guin')).toBeInTheDocument();
    expect(screen.queryByText(/Add Book|Edit|Delete|Select/)).not.toBeInTheDocument();
  });

  it('10. distinguishes an empty shared library without an Add Book action', () => {
    render(<PublicLibraryClient owner={owner} ownerName="Jane Reader" entries={[]} dict={dict} currentSort="added_at" currentSearch="" currentStatus={null} identifier="jane-reader" />);
    expect(screen.getByTestId('public-empty-state')).toHaveAttribute('data-empty-reason', 'no-shared-books');
    expect(screen.getByRole('heading', { name: dict.share.publicLibraryEmptyTitle })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: dict.library.addBookButton })).not.toBeInTheDocument();
  });

  it('11. distinguishes public search/filter no-results', () => {
    render(<PublicLibraryClient owner={owner} ownerName="Jane Reader" entries={[]} dict={dict} currentSort="added_at" currentSearch="missing" currentStatus={null} identifier="jane-reader" />);
    expect(screen.getByTestId('public-empty-state')).toHaveAttribute('data-empty-reason', 'no-results');
    expect(screen.getByRole('heading', { name: dict.share.publicLibraryNoResultsTitle })).toBeInTheDocument();
  });

  it('12. renders public book identity, metadata, and real description without private/debug controls', () => {
    render(<PublicBookClient entry={entry} owner={owner} dict={dict} />);
    expect(screen.getByTestId('public-book-cover')).toHaveAttribute('src', entry.book.cover_url);
    expect(screen.getByTestId('public-book-title')).toHaveTextContent(entry.book.title);
    expect(screen.getByTestId('public-book-author')).toHaveTextContent('Ursula K. Le Guin');
    expect(screen.getByTestId('core-metadata-card')).toHaveTextContent('9780441478125');
    expect(screen.getByTestId('public-book-description')).toHaveTextContent('Gethen');
    expect(screen.queryByText('Debug Edition')).not.toBeInTheDocument();
    expect(screen.queryByText(/Remove from Library|Reading Status|Find Missing Metadata|Edit/)).not.toBeInTheDocument();
  });

  it('12a. renders multiple canonical authors in the supplied Work order', () => {
    render(<PublicBookClient entry={{ ...entry, authors: [
      { id: 'author-1', name: 'Daniel Kahneman' },
      { id: 'author-2', name: 'Amos Tversky' },
    ] }} owner={owner} dict={dict} />);
    expect(screen.getByTestId('public-book-author')).toHaveTextContent('Daniel Kahneman, Amos Tversky');
  });

  it('12b. uses the unknown-author fallback only when the canonical Work has no authors', () => {
    render(<PublicBookClient entry={{ ...entry, authors: [] }} owner={owner} dict={dict} />);
    expect(screen.getByTestId('public-book-author')).toHaveTextContent(dict.share.unknownAuthor);
  });

  it('13. omits the public description section when no real description exists', () => {
    render(<PublicBookClient entry={{ ...entry, book: { ...entry.book, description: null } }} owner={owner} dict={dict} />);
    expect(screen.queryByTestId('public-book-description')).not.toBeInTheDocument();
  });

  it('14. keeps all new EN/TR profile and sharing keys in parity', () => {
    const en = getDictionary('en');
    const tr = getDictionary('tr');
    expect(Object.keys(en.profile)).toEqual(Object.keys(tr.profile));
    expect(Object.keys(en.share)).toEqual(Object.keys(tr.share));
    for (const value of [...Object.values(en.profile), ...Object.values(tr.profile), ...Object.values(en.share), ...Object.values(tr.share)]) expect(value.trim()).not.toBe('');
  });

  it('15. uses mobile-first public grids and scroll-safe dialog structure', () => {
    const { container } = render(<PublicLibraryClient owner={owner} ownerName="A Very Long Library Owner Name" entries={[entry]} dict={dict} currentSort="added_at" currentSearch="" currentStatus={null} identifier="jane-reader" />);
    expect(container.querySelector('[data-testid="public-book-grid"]')?.className).toContain('grid-cols-2');
    fireEvent.click(screen.getByTestId('share-public-library-button'));
    expect(screen.getByRole('dialog').className).toContain('max-h-[calc(100dvh-2rem)]');
  });
});
