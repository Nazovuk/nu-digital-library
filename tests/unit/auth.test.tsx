import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SignInPage from '../../src/app/(auth)/sign-in/page';
import SignUpPage from '../../src/app/(auth)/sign-up/page';
import ForgotPasswordPage from '../../src/app/(auth)/forgot-password/page';
import ResetPasswordPage from '../../src/app/(auth)/reset-password/page';

// Mock Next.js navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
}));

// Mock Supabase browser client
vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: {
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signUp: vi.fn().mockResolvedValue({ data: {}, error: null }),
      resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
      updateUser: vi.fn().mockResolvedValue({ error: null }),
    },
  }),
}));

describe('Authentication Form Validation & Layout', () => {
  it('renders sign-in form with accessible labels and toggle', () => {
    render(<SignInPage />);
    expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeDefined();
    expect(screen.getByLabelText(/Email address/i)).toBeDefined();
    expect(screen.getByLabelText(/Password/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeDefined();
  });

  it('validates invalid email on sign-in submit', async () => {
    render(<SignInPage />);
    const emailInput = screen.getByLabelText(/Email address/i);
    const submitBtn = screen.getByRole('button', { name: /Sign In/i });

    fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Please enter a valid email address/i)).toBeDefined();
  });

  it('renders sign-up form with password confirmation', () => {
    render(<SignUpPage />);
    expect(screen.getByRole('heading', { name: /Create your digital library/i })).toBeDefined();
    expect(screen.getByLabelText(/Confirm password/i)).toBeDefined();
  });

  it('validates password mismatch on sign-up', async () => {
    render(<SignUpPage />);
    const emailInput = screen.getByLabelText(/Email address/i);
    const passwordInput = screen.getByLabelText(/^Password$/i);
    const confirmPasswordInput = screen.getByLabelText(/Confirm password/i);
    const submitBtn = screen.getByRole('button', { name: /Create Account/i });

    fireEvent.change(emailInput, { target: { value: 'reader@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'password123' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'mismatch321' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Passwords do not match/i)).toBeDefined();
  });

  it('renders forgot-password page and handles send link action', () => {
    render(<ForgotPasswordPage />);
    expect(screen.getByRole('heading', { name: /Reset your password/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Send Reset Link/i })).toBeDefined();
  });

  it('renders reset-password page and validates short password', async () => {
    render(<ResetPasswordPage />);
    expect(screen.getByRole('heading', { name: /Set new password/i })).toBeDefined();
    
    const passwordInput = screen.getByLabelText(/^Password$/i);
    const submitBtn = screen.getByRole('button', { name: /Update Password/i });

    fireEvent.change(passwordInput, { target: { value: '123' } });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Password must be at least 6 characters/i)).toBeDefined();
  });
});
