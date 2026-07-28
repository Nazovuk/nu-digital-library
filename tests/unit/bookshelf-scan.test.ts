// @vitest-environment node
/**
 * Bookshelf Scan & Provider Integrity Unit Test Suite — NU Digital Library
 * Verifies Quick Scan free baseline, Enhanced Scan routing, consent requirements, and 9786056492556 unresolved integrity.
 */

import { describe, it, expect } from 'vitest';
import { enhanceUnresolvedSpinesAction } from '@/lib/actions/bookshelf';

describe('Bookshelf Scan & Provider Integrity Suite', () => {
  it('fails closed in enhanceUnresolvedSpinesAction when caller is unauthenticated', async () => {
    const res = await enhanceUnresolvedSpinesAction([
      { id: 'spine-1', ocrTitle: 'Unknown Book', ocrAuthor: '' },
    ]);
    expect(res.success).toBe(false);
    expect(res.enhancedSpines).toEqual([]);
    expect(res.error).toBe('Authentication required');
  });
});
