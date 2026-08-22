import type { ConsoleMessage, Page, Request, Response } from '@playwright/test';

const APP_ORIGIN = 'https://nu-digital-library.vercel.app';

function isAppDataUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.origin === APP_ORIGIN || url.hostname.endsWith('.supabase.co');
  } catch {
    return false;
  }
}

function safeMessage(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]')
    .replace(/[A-Za-z0-9_-]{48,}/g, '[redacted]')
    .slice(0, 240);
}

export function monitorRuntime(page: Page, failures: string[]): void {
  page.on('pageerror', (error) => failures.push(`pageerror: ${safeMessage(error.message)}`));
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error' && /uncaught|hydration|error boundary|failed to fetch|supabase/i.test(message.text())) {
      failures.push(`console: ${safeMessage(message.text())}`);
    }
  });
  page.on('requestfailed', (request: Request) => {
    if (isAppDataUrl(request.url()) && request.failure()?.errorText !== 'net::ERR_BLOCKED_BY_CLIENT') {
      failures.push(`requestfailed: ${request.method()} ${new URL(request.url()).pathname}`);
    }
  });
  page.on('response', (response: Response) => {
    if (!isAppDataUrl(response.url())) return;
    const status = response.status();
    const url = new URL(response.url());
    if (status >= 500 || (url.hostname.endsWith('.supabase.co') && status >= 400)) {
      failures.push(`http: ${status} ${url.pathname}`);
    }
  });
}
