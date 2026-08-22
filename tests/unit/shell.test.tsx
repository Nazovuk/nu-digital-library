import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../src/components/layout/header';
import { Footer } from '../../src/components/layout/footer';

const navigation = vi.hoisted(() => ({
  pathname: '/',
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: navigation.push,
    refresh: navigation.refresh,
  }),
  usePathname: () => navigation.pathname,
}));

describe('Application Shell Components', () => {
  beforeEach(() => {
    navigation.pathname = '/';
    navigation.push.mockReset();
    navigation.refresh.mockReset();
  });

  it('renders header branding without footer attribution', () => {
    render(<Header currentLocale="en" />);
    expect(screen.getByText('NU Digital Library')).toBeDefined();
    expect(screen.queryByText(/by Nazov Ventures/i)).toBeNull();
  });

  it('marks nested Library routes as the active navigation destination', () => {
    navigation.pathname = '/library/add';
    render(<Header currentLocale="en" userEmail="reader@example.com" />);

    expect(screen.getByTestId('library-nav-link').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('profile-nav-link').getAttribute('aria-current')).toBeNull();
  });

  it('gives compact header controls accessible names and 44px targets', () => {
    render(<Header currentLocale="en" userEmail="reader@example.com" />);

    const localeButton = screen.getByRole('button', { name: /language.*en/i });
    const signOutButton = screen.getByRole('button', { name: /sign out/i });
    expect(localeButton.className).toContain('h-11');
    expect(signOutButton.className).toContain('h-11');
  });

  it('renders footer with attribution line', () => {
    render(<Footer locale="en" />);
    expect(screen.getByText(/NU Digital Library · by Nazov Ventures/i)).toBeDefined();
  });
});
