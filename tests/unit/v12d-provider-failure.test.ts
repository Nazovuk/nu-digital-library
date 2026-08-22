// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupByIsbnGoogleBooks } from '@/lib/services/books/google-books';
import { lookupByIsbnOpenLibrary } from '@/lib/services/books/open-library';
import { ProviderUnavailableError } from '@/lib/services/books/provider-status';

describe('V1.2D provider failure semantics', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns Google Books 429 into a typed unavailable result for enrichment', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })));
    await expect(lookupByIsbnGoogleBooks('9780132350884', { throwOnUnavailable: true }))
      .rejects.toBeInstanceOf(ProviderUnavailableError);
  });

  it('keeps existing ingestion behavior graceful when strict status is not requested', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })));
    await expect(lookupByIsbnGoogleBooks('9780132350884')).resolves.toEqual([]);
  });

  it('does not retry Open Library aggressively and reports total outage', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(lookupByIsbnOpenLibrary('9780132350884', { throwOnUnavailable: true }))
      .rejects.toBeInstanceOf(ProviderUnavailableError);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('accepts safe partial Open Library evidence when one endpoint fails', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes('/api/books')) {
        return new Response(JSON.stringify({
          'ISBN:9780132350884': {
            title: 'Clean Code',
            authors: [{ name: 'Robert C. Martin' }],
            publish_date: '2008',
            publishers: [{ name: 'Prentice Hall' }],
            subjects: [{ name: 'Technology' }],
            url: 'https://openlibrary.org/books/OL1M/Clean_Code',
          },
        }), { status: 200 });
      }
      return new Response('{}', { status: 503 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await lookupByIsbnOpenLibrary('9780132350884', { throwOnUnavailable: true });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ title: 'Clean Code', subjects: ['Technology'] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
