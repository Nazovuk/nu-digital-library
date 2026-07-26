import { test, expect } from '@playwright/test';

test.describe('Phase 2 — Authentication & Route Protection E2E Tests', () => {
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

  test('sign-in page renders with branding and input fields', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(page.locator('h1')).toContainText(/Welcome back/i);
    await expect(page.getByLabel(/Email address/i)).toBeVisible();
    await expect(page.getByLabel(/Password/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign In/i })).toBeVisible();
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
});
