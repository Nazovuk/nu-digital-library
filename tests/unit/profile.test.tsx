import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ProfilePage from '../../src/app/(app)/profile/page';
import { Header } from '../../src/components/layout/header';
import { getDictionary } from '@/lib/utils/i18n';

const dict = getDictionary('en');

const routerMock = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  usePathname: () => '/profile',
}));

vi.mock('@/lib/actions/locale', () => ({
  setUserLocaleAction: vi.fn().mockResolvedValue({ success: true }),
  updateLocaleAction: vi.fn().mockResolvedValue({ success: true }),
}));

// Mock Supabase browser client
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: 'user-123', email: 'test@example.com' } },
      }),
      signOut: vi.fn().mockResolvedValue({}),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              full_name: 'Jane Reader',
              avatar_url: '',
              preferred_language: 'en',
              is_public: false,
            },
            error: null,
          }),
        }),
      }),
      update: () => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
    }),
    storage: {
      from: () => ({
        upload: vi.fn().mockResolvedValue({ error: null }),
        getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'https://example.com/avatar.jpg' } }),
      }),
    },
  }),
}));

describe('Profile Page & Locale Settings', () => {
  it('renders profile settings with display name and language options', async () => {
    render(<ProfilePage />);

    const heading = await screen.findByRole('heading', { name: /Profile & Settings/i });
    expect(heading).toBeDefined();

    expect(screen.getByLabelText(/Display Name/i)).toBeDefined();
    expect(screen.getByText(/English/i)).toBeDefined();
    expect(screen.getByText(/Türkçe/i)).toBeDefined();
  });

  it('places Library Health in Profile Settings without embedding its dashboard or querying health data', async () => {
    render(<ProfilePage />);

    await screen.findByRole('heading', { name: /Profile & Settings/i });
    const healthSection = screen.getByTestId('profile-health-section');
    expect(healthSection.textContent).toContain(dict.profile.libraryHealthTitle);
    expect(healthSection.textContent).toContain(dict.profile.libraryHealthDescription);
    expect(screen.getByTestId('profile-library-health-link').getAttribute('href')).toBe('/library/health');
    expect(screen.queryByTestId('library-health-dashboard')).toBeNull();
  });

  it('allows toggling library visibility between Private and Public', async () => {
    render(<ProfilePage />);

    await screen.findByRole('heading', { name: /Profile & Settings/i });

    const publicBtn = screen.getByTestId('profile-visibility-public');
    await act(async () => {
      fireEvent.click(publicBtn);
    });

    await waitFor(() => expect(publicBtn.getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByText(/Save changes to apply this sharing setting/i)).toBeDefined();
  });

  it('handles locale switching in Header component', async () => {
    const handleLocaleChange = vi.fn();
    render(<Header currentLocale="en" userEmail="user@example.com" onLocaleChange={handleLocaleChange} />);

    const langBtn = screen.getByRole('button', { name: /Toggle language/i });
    await act(async () => {
      fireEvent.click(langBtn);
    });

    expect(handleLocaleChange).toHaveBeenCalledWith('tr');
  });
});
