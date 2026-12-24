import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const TEST_EMAIL = process.env.E2E_TEST_USER_EMAIL || process.env.TEST_USER_EMAIL || 'nazov1907@gmail.com';
const TEST_PASSWORD = process.env.E2E_TEST_USER_PASSWORD || process.env.TEST_USER_PASSWORD;

async function run() {
  console.log('====================================================');
  console.log('LIVE PRODUCTION UI FORENSIC REPRODUCTION SUITE');
  console.log('Target: https://nu-digital-library.vercel.app');
  console.log('Account:', TEST_EMAIL);
  console.log('====================================================');

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: TEST_EMAIL,
    password: TEST_PASSWORD!,
  });

  if (authError || !authData.session) {
    throw new Error(`Auth failed: ${authError?.message}`);
  }

  const session = authData.session;
  console.log('Authenticated User ID:', session.user.id);
  console.log('User Email:', session.user.email);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  // Inject Supabase session cookies
  const projectRef = SUPABASE_URL.replace('https://', '').split('.')[0];
  const cookieName = `sb-${projectRef}-auth-token`;
  const tokenString = JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    user: session.user,
    expires_at: session.expires_at,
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

  // Capture all network responses
  const networkLogs: { url: string; status: number; text?: string }[] = [];
  page.on('response', async (res) => {
    const url = res.url();
    if (url.includes('/library') || url.includes('/api/')) {
      try {
        const text = await res.text();
        networkLogs.push({ url, status: res.status(), text: text.slice(0, 500) });
      } catch (e) {
        networkLogs.push({ url, status: res.status() });
      }
    }
  });

  // 1. Initial Clean Navigation to /library
  console.log('\n--- STEP 1: Navigating to clean https://nu-digital-library.vercel.app/library ---');
  await page.goto('https://nu-digital-library.vercel.app/library', { waitUntil: 'networkidle' });
  console.log('Final Page URL:', page.url());

  // Capture BEFORE interaction screenshot
  await page.screenshot({ path: 'scratch/forensic_before_interaction.png', fullPage: true });

  // Inspect Badges
  const badgesText = await page.$$eval('[data-testid^="filter-"]', (els) =>
    els.map((el) => el.textContent?.trim())
  );
  console.log('Filter Badges found:', badgesText);

  // Inspect Empty State
  const emptyStateEl = await page.$('[data-testid="empty-state"]');
  const emptyStateText = emptyStateEl ? await emptyStateEl.textContent() : null;
  console.log('Empty state element present:', !!emptyStateEl, 'Text:', emptyStateText?.trim());

  // Inspect Book Cards in DOM
  const cardElements = await page.$$('[data-testid^="book-card-"]');
  console.log('Rendered BookCard count in DOM:', cardElements.length);

  // Dump Titles of rendered cards
  const titles = await page.$$eval('[data-testid^="book-card-"] h3', (els) =>
    els.map((el) => el.textContent?.trim())
  );
  console.log(`Rendered Book Titles (${titles.length}):`, titles);

  // Check RSC Payload content
  const rscContainsInsan = networkLogs.some((n) => n.text?.includes('İnsan Sonrası'));
  console.log('RSC Network Logs captured:', networkLogs.length);
  console.log('RSC Payload contains "İnsan Sonrası":', rscContainsInsan);

  // Inspect Search Input
  const searchInput = await page.$('input[placeholder*="Search"], input[placeholder*="ara"], input[name="q"]');
  if (searchInput) {
    const inputValue = await searchInput.inputValue();
    console.log('Search input actual DOM value:', JSON.stringify(inputValue));
  }

  // 2. Test status filters
  console.log('\n--- STEP 2: Testing status filters ---');
  for (const status of ['want_to_read', 'read', 'reading', 'to_buy']) {
    await page.goto(`https://nu-digital-library.vercel.app/library?status=${status}`, { waitUntil: 'networkidle' });
    const count = (await page.$$('[data-testid^="book-card-"]')).length;
    console.log(`Status "${status}" -> URL: ${page.url()} -> Rendered Cards: ${count}`);
  }

  // 3. Test search query "insan"
  console.log('\n--- STEP 3: Testing search "insan" ---');
  await page.goto('https://nu-digital-library.vercel.app/library?q=insan', { waitUntil: 'networkidle' });
  const searchCards = (await page.$$('[data-testid^="book-card-"]')).length;
  const searchTitles = await page.$$eval('[data-testid^="book-card-"] h3', (els) => els.map((e) => e.textContent?.trim()));
  console.log('Search "insan" -> Rendered Cards:', searchCards, 'Titles:', searchTitles);

  await page.screenshot({ path: 'scratch/forensic_after_interaction.png', fullPage: true });

  await browser.close();
}

run().catch((e) => {
  console.error('Forensics script failed:', e);
  process.exit(1);
});
