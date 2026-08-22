import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AUTH_STATE_PATH } from './support/paths';

setup('authenticate dedicated read-only regression account', async ({ page }) => {
  const email = process.env.PROD_READONLY_EMAIL;
  const password = process.env.PROD_READONLY_PASSWORD;
  if (!email || !password) throw new Error('Required production regression secret is unavailable.');

  await fs.mkdir(path.dirname(AUTH_STATE_PATH), { recursive: true });
  await page.goto('/sign-in');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/library(?:\?|$)/);
  await expect(page.getByTestId('library-page').first()).toBeVisible();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});
