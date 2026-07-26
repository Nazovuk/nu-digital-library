import { test, expect } from '@playwright/test';

test.describe('Phase 2 Hotfix — Layout Hierarchy & Route Protection E2E Tests', () => {
  test('unauthenticated access to /library redirects to /sign-in', async ({ page }) => {
    await page.goto('/library');
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.locator('h1')).toContainText(/Welcome back/i);
  });

  test('unauthenticated access to /profile redirects to /sign-in', async ({ page }) => {
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.locator('h1')).toContainText(/Welcome back/i);
  });

  test('sign-in page renders exactly zero duplicate authenticated app headers', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.locator('h1')).toContainText(/Welcome back/i);
    // Public sign-in page should not render the authenticated application header
    await expect(page.locator('[data-testid="app-header"]')).toHaveCount(0);
  });

  test('sign-up page renders with password confirmation', async ({ page }) => {
    await page.goto('/sign-up');
    await expect(page.locator('h1')).toContainText(/Create your digital library/i);
    await expect(page.getByLabel(/Confirm password/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Create Account/i })).toBeVisible();
  });

  test('forgot-password page renders reset link button', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.locator('h1')).toContainText(/Reset your password/i);
    await expect(page.getByRole('button', { name: /Send Reset Link/i })).toBeVisible();
  });

  test('auth callback handles invalid/expired link safely without crashing', async ({ page }) => {
    await page.goto('/auth/callback?token_hash=invalid_test_hash&type=email');
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.locator('body')).toContainText(/invalid or has expired/i);
  });

  test('auth callback prevents open redirects to external hosts', async ({ page }) => {
    await page.goto('/auth/callback?code=invalid_code&next=https://evil.com');
    await expect(page).toHaveURL(/\/sign-in/);
    expect(page.url()).not.toContain('evil.com');
  });
});
