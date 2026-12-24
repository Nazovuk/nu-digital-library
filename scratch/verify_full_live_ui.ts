import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const TEST_EMAIL = process.env.E2E_TEST_USER_EMAIL || process.env.TEST_USER_EMAIL || 'nazov1907@gmail.com';
const TEST_PASSWORD = process.env.E2E_TEST_USER_PASSWORD || process.env.TEST_USER_PASSWORD;

async function main() {
  console.log('=== REAL PRODUCTION LIVE BROWSER VERIFICATION ===');
  console.log('Target:', 'https://nu-digital-library.vercel.app/library');
  console.log('User:', TEST_EMAIL);

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD!,
  });

  if (authErr || !auth.session) {
    throw new Error(`Auth error: ${authErr?.message}`);
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });

  const projectRef = SUPABASE_URL.replace('https://', '').split('.')[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const tokenString = JSON.stringify({
    access_token: auth.session.access_token,
    refresh_token: auth.session.refresh_token,
    user: auth.session.user,
    expires_at: auth.session.expires_at,
  });

  await context.addCookies([
    {
      name: cookieName,
      value: encodeURIComponent(tokenString),
      domain: 'nu-digital-library.vercel.app',
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'Lax',
    },
  ]);

  const page = await context.newPage();

  // 1. ALL BOOKS VIEW
  console.log('1. Navigating to clean /library...');
  await page.goto('https://nu-digital-library.vercel.app/library', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/screenshot_1_all_books.png', fullPage: true });

  const allCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const allBadge = await page.$eval('[data-testid="filter-all"]', (el) => el.textContent?.trim());
  console.log(`All Books -> Badge: "${allBadge}", Visible Cards: ${allCards}`);

  // 2. WANT TO READ VIEW
  console.log('2. Clicking Want to Read...');
  await page.click('[data-testid="filter-want_to_read"]');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/screenshot_2_want_to_read.png', fullPage: true });
  const wantCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const wantBadge = await page.$eval('[data-testid="filter-want_to_read"]', (el) => el.textContent?.trim());
  console.log(`Want to Read -> Badge: "${wantBadge}", Visible Cards: ${wantCards}`);

  // 3. READ VIEW
  console.log('3. Clicking Read...');
  await page.click('[data-testid="filter-read"]');
  await page.waitForTimeout(1000);
  const readCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const readBadge = await page.$eval('[data-testid="filter-read"]', (el) => el.textContent?.trim());
  console.log(`Read -> Badge: "${readBadge}", Visible Cards: ${readCards}`);

  // 4. READING VIEW
  console.log('4. Clicking Reading...');
  await page.click('[data-testid="filter-reading"]');
  await page.waitForTimeout(1000);
  const readingCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const readingBadge = await page.$eval('[data-testid="filter-reading"]', (el) => el.textContent?.trim());
  console.log(`Reading -> Badge: "${readingBadge}", Visible Cards: ${readingCards}`);

  // 5. TO BUY VIEW
  console.log('5. Clicking To Buy...');
  await page.click('[data-testid="filter-to_buy"]');
  await page.waitForTimeout(1000);
  const toBuyCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const toBuyBadge = await page.$eval('[data-testid="filter-to_buy"]', (el) => el.textContent?.trim());
  console.log(`To Buy -> Badge: "${toBuyBadge}", Visible Cards: ${toBuyCards}`);

  // 6. SEARCH "insan"
  console.log('6. Searching "insan"...');
  await page.click('[data-testid="filter-all"]');
  await page.waitForTimeout(500);
  const searchInput = await page.$('[data-testid="search-input"]');
  await searchInput?.fill('insan');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/screenshot_3_search_insan.png', fullPage: true });
  const searchCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  const searchTitle = await page.$eval('[data-testid^="book-card-"] h3', (el) => el.textContent?.trim());
  console.log(`Search "insan" -> Visible Cards: ${searchCards}, Title: "${searchTitle}"`);

  // 7. CLEAR SEARCH
  console.log('7. Clearing search...');
  await searchInput?.fill('');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/screenshot_4_cleared_search.png', fullPage: true });
  const clearedCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
  console.log(`Cleared Search -> Visible Cards: ${clearedCards}`);

  // 8. SORTS
  console.log('8. Testing Sort Options...');
  for (const sort of ['added_at', 'title', 'publication_year', 'author']) {
    await page.goto(`https://nu-digital-library.vercel.app/library?sort=${sort}`, { waitUntil: 'networkidle' });
    const sCards = await page.$$eval('[data-testid^="book-card-"]', (els) => els.length);
    console.log(`Sort "${sort}" -> Visible Cards: ${sCards}`);
  }

  await browser.close();
  console.log('=== ALL BROWSER CHECKS COMPLETED SUCCESSFULLY ===');
}

main().catch((e) => {
  console.error('Test failed:', e);
  process.exit(1);
});
