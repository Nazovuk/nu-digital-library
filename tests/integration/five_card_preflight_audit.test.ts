// @vitest-environment node
import dotenv from 'dotenv';

const runLiveDbReads = process.env.RUN_LIVE_DB_READ_TESTS === 'true';

if (runLiveDbReads) {
  dotenv.config({ path: '.env.local' });
  dotenv.config({ path: '.env' });
}

import { describe, it, expect } from 'vitest';
import { createAdminClient } from '@/lib/supabase/admin';

const describeLiveDbReads = runLiveDbReads ? describe : describe.skip;

describeLiveDbReads('5-Card Production Preflight Read-Only Audit', () => {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    it.skip('skipping production preflight audit in CI without Supabase keys', () => {});
    return;
  }

  it('Evaluates all 5 shelf candidates against production user library', async () => {
    const supabase = createAdminClient();

    // Get Product Owner user ID
    const { data: profile } = await supabase.from('profiles').select('id').limit(1).single();
    expect(profile).not.toBeNull();
    const userId = profile!.id;

    const cards = [
      {
        index: 1,
        title: 'Gölgede Kalan İzler ve Gölgeleşen Bizler',
        author: 'Kemal Yamak',
        visibleText: 'Gölgede Kalan İzler ve Gölgeleşen Bizler Kemal Yamak',
        isbn: null,
      },
      {
        index: 2,
        title: 'Sivil Örümceğin Ağında',
        author: 'Mustafa Yıldırım',
        visibleText: 'Sivil Örümceğin Ağında Mustafa Yıldırım',
        isbn: null,
      },
      {
        index: 3,
        title: 'The Prisoner of Zenda',
        author: 'Anthony Hope',
        visibleText: 'The Prisoner of Zenda Anthony Hope',
        isbn: null,
      },
      {
        index: 4,
        title: '1984',
        author: 'George Orwell',
        visibleText: '1984 George Orwell',
        isbn: null,
      },
      {
        index: 5,
        title: "Tanrı Parçacığının Sırrı: Tanrısal Sistem",
        author: 'Özer Uçuran Çiller',
        visibleText: "God's Particle: The Secret of the Divine System Özer Uçuran Çiller",
        isbn: null,
      },
    ];

    const results = [];

    for (const card of cards) {
      const { data: pre, error } = await supabase.rpc('classify_library_candidate', {
        p_candidate: {
          userId,
          title: card.title,
          authorName: card.author,
          visibleText: card.visibleText,
          primaryIsbn: card.isbn,
        },
      });

      expect(error).toBeNull();
      results.push({
        index: card.index,
        title: card.title,
        author: card.author,
        preflight: pre,
      });
    }

    console.log('=== 5-CARD PRODUCTION PREFLIGHT RESULTS ===');
    console.log(JSON.stringify(results, null, 2));
  });
});
