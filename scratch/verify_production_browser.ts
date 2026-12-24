import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const TEST_EMAIL = process.env.E2E_TEST_USER_EMAIL || process.env.TEST_USER_EMAIL || 'nazov1907@gmail.com';
const TEST_PASSWORD = process.env.E2E_TEST_USER_PASSWORD || process.env.TEST_USER_PASSWORD;

async function run() {
  console.log('=== REAL AUTHENTICATED PRODUCTION BROWSER VERIFICATION ===');
  console.log('Target URL: https://nu-digital-library.vercel.app/library');
  console.log('Authenticating user:', TEST_EMAIL);

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  let session = null;

  if (TEST_PASSWORD) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });
    if (error) {
      console.error('Password sign in error:', error.message);
    } else {
      session = data.session;
    }
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });

  // Inject session cookies/local storage if session acquired
  if (session) {
    const projectRef = SUPABASE_URL.replace('https://', '').split('.')[0];
    const cookieName = `sb-${projectRef}-auth-token`;
    const authData = JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user: session.user,
      expires_at: session.expires_at,
    });

    await context.addCookies([
      {
        name: cookieName,
        value: encodeURIComponent(authData),
        domain: 'nu-digital-library.vercel.app',
        path: '/',
        httpOnly: false,
        secure: true,
        sameSite: 'Lax',
      },
    ]);
  }

  const page = await context.newPage();

  // If no direct password, use sign-in form
  if (!session && TEST_PASSWORD) {
    await page.goto('https://nu-digital-library.vercel.app/sign-in', { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', TEST_EMAIL);
    await page.fill('input[type="password"]', TEST_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/library', { timeout: 15000 });
  } else {
    await page.goto('https://nu-digital-library.vercel.app/library', { waitUntil: 'networkidle' });
  }

  // If redirected to sign-in, log error
  if (page.url().includes('sign-in')) {
    console.log('Needs sign in. Current URL:', page.url());
  }

  // 1. ALL BOOKS VIEW
  console.log('\n1. Testing All Books view...');
  await page.waitForSelector('[data-testid="library-page"]', { timeout: 10000 });
  
  const allCards = await page.$$('[data-testid^="book-card-"]');
  const emptyStateText = await page.$('text=No books match your search');
  console.log('All Books rendered cards count:', allCards.length);
  console.log('Empty state present:', emptyStateText !== null);

  // 2. WANT TO READ VIEW
  console.log('\n2. Testing Want to Read view...');
  await page.click('button:has-text("Want to Read"), a:has-text("Want to Read"), [data-testid="filter-want_to_read"]');
  await page.waitForTimeout(1000);
  const wantToReadCards = await page.$$('[data-testid^="book-card-"]');
  console.log('Want to Read rendered cards count:', wantToReadCards.length);

  // 3. READ VIEW
  console.log('\n3. Testing Read view...');
  await page.click('button:has-text("Read"), a:has-text("Read"), [data-testid="filter-read"]');
  await page.waitForTimeout(1000);
  const readCards = await page.$$('[data-testid^="book-card-"]');
  console.log('Read rendered cards count:', readCards.length);

  // 4. READING VIEW
  console.log('\n4. Testing Reading view...');
  await page.click('button:has-text("Reading"), a:has-text("Reading"), [data-testid="filter-reading"]');
  await page.waitForTimeout(1000);
  const readingCards = await page.$$('[data-testid^="book-card-"]');
  console.log('Reading rendered cards count:', readingCards.length);

  // 5. TO BUY VIEW
  console.log('\n5. Testing To Buy view...');
  await page.click('button:has-text("To Buy"), a:has-text("To Buy"), [data-testid="filter-to_buy"]');
  await page.waitForTimeout(1000);
  const toBuyCards = await page.$$('[data-testid^="book-card-"]');
  console.log('To Buy rendered cards count:', toBuyCards.length);

  // 6. SEARCH "insan"
  console.log('\n6. Testing Search "insan"...');
  await page.click('button:has-text("All Books"), a:has-text("All Books"), [data-testid="filter-all"]');
  await page.waitForTimeout(500);
  const searchInput = await page.$('input[placeholder*="Search"], input[type="search"], input[name="q"]');
  if (searchInput) {
    await searchInput.fill('insan');
    await page.waitForTimeout(1000);
    const searchCards = await page.$$('[data-testid^="book-card-"]');
    const firstTitle = await page.textContent('[data-testid^="book-card-"] h3');
    console.log('Search "insan" rendered cards count:', searchCards.length, 'First title:', firstTitle);

    // 7. CLEAR SEARCH
    console.log('\n7. Testing Clear Search...');
    await searchInput.fill('');
    await page.waitForTimeout(1000);
    const clearedCards = await page.$$('[data-testid^="book-card-"]');
    console.log('Cleared search rendered cards count:', clearedCards.length);
  }

  // 8. ALL FOUR SORTS
  console.log('\n8. Testing Sort Options...');
  const sorts = ['added_at', 'title', 'publication_year', 'author'];
  for (const s of sorts) {
    await page.goto(`https://nu-digital-library.vercel.app/library?sort=${s}`, { waitUntil: 'networkidle' });
    const sortCards = await page.$$('[data-testid^="book-card-"]');
    console.log(`Sort "${s}" rendered cards count:`, sortCards.length);
  }

  await page.screenshot({ path: 'scratch/production_library_restored.png', fullPage: true });
  console.log('\nSaved full page screenshot to scratch/production_library_restored.png');

  await browser.close();
}

run().catch((err) => {
  console.error('Verification error:', err);
  process.exit(1);
});
