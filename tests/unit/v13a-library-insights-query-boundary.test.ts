// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const querySource = readFileSync('src/lib/queries/library-insights.ts', 'utf8');
const routeSource = readFileSync('src/app/(app)/library/insights/page.tsx', 'utf8');

describe('V1.3A Insights read-only query boundary', () => {
  it('uses a dedicated Insights query module', () => {
    expect(querySource).toContain('export async function getLibraryInsights');
  });

  it('scopes the primary query to the authenticated owner id', () => {
    expect(querySource).toContain("from('user_library_entries')");
    expect(querySource).toContain(".eq('user_id', userId)");
  });

  it('selects only the minimal entry fields needed for Insights', () => {
    expect(querySource).toContain("select('id, work_id, status, added_at, rating')");
    expect(querySource).not.toContain('share_token');
    expect(querySource).not.toContain('preferred_edition');
  });

  it('does not load private Notes or Quotes bodies', () => {
    expect(querySource).not.toContain('library_notes');
    expect(querySource).not.toContain('library_quotes');
    expect(querySource).not.toContain('quote_text');
    expect(querySource).not.toContain('body');
  });

  it('does not load sharing, evidence or session metadata', () => {
    expect(querySource).not.toContain('is_shared');
    expect(querySource).not.toContain('retrievedAt');
    expect(querySource).not.toContain('auth.getSession');
  });

  it('loads category and genre links in bounded bulk queries', () => {
    expect(querySource).toContain("from('user_library_entry_categories')");
    expect(querySource).toContain(".in('entry_id', entryIds)");
    expect(querySource).toContain("from('work_genres')");
    expect(querySource).toContain(".in('work_id', workIds)");
  });

  it('does not write, mutate, call providers, or use a service role', () => {
    expect(querySource).not.toMatch(/\.insert\(|\.update\(|\.upsert\(|\.delete\(/);
    expect(querySource).not.toContain('service_role');
    expect(querySource).not.toContain('provider');
  });

  it('guards the route with server-side getUser and redirects unauthenticated users', () => {
    expect(routeSource).toContain('supabase.auth.getUser()');
    expect(routeSource).toContain("redirect('/sign-in')");
    expect(routeSource).toContain('getLibraryInsights(user.id)');
  });
});
