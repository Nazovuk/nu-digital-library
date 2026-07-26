import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Header } from '../../src/components/layout/header';
import { Footer } from '../../src/components/layout/footer';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
}));

describe('Application Shell Components', () => {
  it('renders header with branding title only', () => {
    render(<Header currentLocale="en" />);
    expect(screen.getByText('NU Digital Library')).toBeDefined();
    expect(screen.queryByText(/by Nazov Ventures/i)).toBeNull();
  });

  it('renders footer with attribution line', () => {
    render(<Footer locale="en" />);
    expect(screen.getByText(/NU Digital Library · by Nazov Ventures/i)).toBeDefined();
  });
});
