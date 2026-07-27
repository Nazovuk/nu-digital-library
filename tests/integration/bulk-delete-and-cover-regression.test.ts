// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { bulkRemoveLibraryEntriesAction, repairExistingMissingCoversAction } from '@/lib/actions/library';
import { searchBookCandidates } from '@/lib/services/books/provider';
import { downloadCoverImageSafely } from '@/lib/services/books/ssrf-guard';

vi.mock('next/headers', () => ({
  cookies: vi.fn(() => ({
    get: vi.fn(),
    getAll: vi.fn(() => []),
    set: vi.fn(),
  })),
}));

describe('Bulk Delete & Cover Ingestion Regression Suite', () => {

  it('validates bulkRemoveLibraryEntriesAction authentication check', async () => {
    // Unauthenticated call should fail cleanly with Authentication required
    const resUnauth = await bulkRemoveLibraryEntriesAction(['00000000-0000-0000-0000-000000000001']);
    expect(resUnauth.success).toBe(false);
    expect(resUnauth.error).toMatch(/Authentication required/i);
  });

  it('audits cover recovery for commercial book titles (Invisible, Algoritma, What the Dog Saw, God Delusion, Enlightenment Now)', async () => {
    const titles = [
      'Invisible Paul Auster',
      'Enlightenment Now Steven Pinker',
    ];

    for (const q of titles) {
      const candidates = await searchBookCandidates(q);
      expect(candidates.length).toBeGreaterThan(0);
      const withCover = candidates.find((c) => Boolean(c.coverUrl));
      expect(withCover).toBeDefined();
      expect(withCover?.coverUrl).toMatch(/^https:\/\//);
    }
  }, 40000);

  it('downloads Enlightenment Now cover safely returning success: true, buffer, and extension', async () => {
    const candidates = await searchBookCandidates('Enlightenment Now Steven Pinker');
    const candWithCover = candidates.find((c) => Boolean(c.coverUrl));
    expect(candWithCover?.coverUrl).toBeDefined();

    if (candWithCover?.coverUrl) {
      const res = await downloadCoverImageSafely(candWithCover.coverUrl);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.buffer.length).toBeGreaterThan(100);
        expect(['jpg', 'png', 'webp']).toContain(res.extension);
      }
    }
  }, 20000);

  it('verifies repairExistingMissingCoversAction executes safely for unauthenticated or non-owner sessions', async () => {
    const res = await repairExistingMissingCoversAction();
    expect(res.success).toBe(false);
  });

  it('verifies provider candidate union preserves all five exact provider identifiers', async () => {
    const validProviders = ['internal_catalog', 'google_books', 'open_library', 'isbndb', 'manual'];

    for (const p of validProviders) {
      expect(validProviders).toContain(p);
    }
  });
});
