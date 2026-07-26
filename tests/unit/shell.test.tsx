import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Header } from '../../src/components/layout/header';
import { Footer } from '../../src/components/layout/footer';

describe('Application Shell Components', () => {
  it('renders header with branding title and attribution', () => {
    render(<Header currentLocale="en" />);
    expect(screen.getByText('NU Digital Library')).toBeDefined();
    expect(screen.getByText(/by Nazov Ventures/i)).toBeDefined();
  });

  it('renders footer with copyright notice', () => {
    render(<Footer locale="en" />);
    expect(screen.getByText(/All rights reserved/i)).toBeDefined();
  });
});
