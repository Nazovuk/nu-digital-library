import type { Page, Route } from '@playwright/test';

const PRODUCTION_ORIGIN = 'https://nu-digital-library.vercel.app';
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface MutationAttempt {
  method: string;
  target: string;
}

export function sanitizeTarget(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return '[invalid-url]';
  }
}

export function isForbiddenProductionMutation(method: string, rawUrl: string): boolean {
  if (!WRITE_METHODS.has(method.toUpperCase())) return false;

  const url = new URL(rawUrl);
  if (url.origin === PRODUCTION_ORIGIN) return true;

  const isSupabase = url.hostname.endsWith('.supabase.co');
  if (!isSupabase) return false;

  const isRefresh = url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token';
  return !isRefresh;
}

export async function installMutationFirewall(page: Page, attempts: MutationAttempt[]): Promise<void> {
  await page.route('**/*', async (route: Route) => {
    const request = route.request();
    if (isForbiddenProductionMutation(request.method(), request.url())) {
      attempts.push({ method: request.method(), target: sanitizeTarget(request.url()) });
      await route.abort('blockedbyclient');
      return;
    }
    await route.continue();
  });
}
