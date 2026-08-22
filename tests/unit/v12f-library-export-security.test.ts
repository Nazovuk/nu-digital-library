// @vitest-environment node

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function source(path: string) {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

describe('V1.2F export privacy and mutation firewall', () => {
  it('keeps the export implementation owner-authenticated, read-only and service-role free', () => {
    const route = source('src/app/api/library/export/route.ts');
    const query = source('src/lib/queries/library-export.ts');
    const implementation = `${route}\n${query}`;

    expect(route).toContain('supabase.auth.getUser()');
    expect(query).toContain(".eq('user_id', userId)");
    expect(implementation).not.toMatch(/\.(?:insert|update|upsert|delete|rpc)\s*\(/);
    expect(implementation).not.toMatch(/service[_-]?role|SUPABASE_SERVICE_ROLE_KEY/i);
    expect(implementation).not.toMatch(/share_token|metadata_enrichment_evidence|raw_ocr/i);
  });

  it('does not add private annotations or export hooks to public library readers', () => {
    const publicQueries = source('src/lib/queries/library.ts');
    const publicLibraryRoute = source('src/app/u/[identifier]/page.tsx');
    const publicBookRoute = source('src/app/b/[shareToken]/page.tsx');
    const publicSurface = `${publicLibraryRoute}\n${publicBookRoute}`;

    expect(publicSurface).not.toMatch(/library-export|\/api\/library\/export|library_notes|library_quotes/);
    expect(publicQueries).not.toMatch(/select\([^)]*(?:library_notes|library_quotes)/);
  });

  it('places Your Data after sharing and before account security in Profile', () => {
    const profile = source('src/app/(app)/profile/page.tsx');
    const sharing = profile.indexOf('profile.sharingTitle');
    const ownerExport = profile.indexOf('<LibraryExportSection');
    const security = profile.indexOf('profile.accountSecurityTitle');
    expect(sharing).toBeGreaterThan(-1);
    expect(ownerExport).toBeGreaterThan(sharing);
    expect(security).toBeGreaterThan(ownerExport);
  });
});
