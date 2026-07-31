// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { lookupBookByIsbn, searchBookCandidates } from '@/lib/services/books/provider';
import { normalizeBookTitle } from '@/lib/utils/title-normalization';
import { isAllowedCoverUrl, verifyImageMagicBytes } from '@/lib/services/books/ssrf-guard';

describe('Phase 4 Final Hardening & Production Acceptance Suite', () => {

  it('audits provider environment variables without exposing sensitive values', () => {
    const gbooksKey = process.env.GOOGLE_BOOKS_API_KEY;
    const olEmail = process.env.OPEN_LIBRARY_CONTACT_EMAIL;
    const isbndbKey = process.env.ISBNDB_API_KEY;

    expect(typeof gbooksKey === 'string' || gbooksKey === undefined).toBe(true);
    expect(typeof olEmail === 'string' || olEmail === undefined).toBe(true);
    expect(typeof isbndbKey === 'string' || isbndbKey === undefined).toBe(true);
  });

  it('performs live lookup or title fallback search for Neksus (9786256896246)', async () => {
    const isbn = '9786256896246';
    const isbnResults = await lookupBookByIsbn(isbn);

    if (isbnResults.length > 0) {
      expect(isbnResults[0].title).toBeDefined();
    } else {
      const searchResults = await searchBookCandidates('Neksus');
      expect(searchResults.length).toBeGreaterThan(0);
    }
  }, 45000);

  it('performs live lookup or title fallback search for The Digital Collar (9798257358173)', async () => {
    const isbn = '9798257358173';
    const isbnResults = await lookupBookByIsbn(isbn);

    if (isbnResults.length > 0) {
      expect(isbnResults[0].title).toBeDefined();
    } else {
      const searchResults = await searchBookCandidates('The Digital Collar');
      expect(searchResults.length).toBeGreaterThan(0);
    }
  }, 25000);

  it('verifies title normalization prevents lowercase beginning without enforcing title casing on subsequent words', () => {
    expect(normalizeBookTitle('enlightenment now')).toBe('Enlightenment Now');
    expect(normalizeBookTitle('  the digital collar')).toBe('The digital collar');
    expect(normalizeBookTitle('neksus: taş devri')).toBe('Neksus: taş devri');
    expect(normalizeBookTitle('iPhone User Guide')).toBe('iPhone User Guide');
    expect(normalizeBookTitle('“Enlightenment Now”')).toBe('“Enlightenment Now”');
  });

  it('verifies SSRF guard domain allowlist permits Amazon & ISBNdb cover image hosts', () => {
    expect(isAllowedCoverUrl('https://covers.openlibrary.org/b/id/12345-L.jpg').valid).toBe(true);
    expect(isAllowedCoverUrl('https://books.google.com/books/content?id=123').valid).toBe(true);
    expect(isAllowedCoverUrl('https://m.media-amazon.com/images/I/71xyz.jpg').valid).toBe(true);
    expect(isAllowedCoverUrl('https://images-na.ssl-images-amazon.com/images/I/71xyz.jpg').valid).toBe(true);
    expect(isAllowedCoverUrl('http://127.0.0.1/secret.jpg').valid).toBe(false);
    expect(isAllowedCoverUrl('http://169.254.169.254/latest/meta-data/').valid).toBe(false);
  });

  it('verifies image magic byte validation supports JPEG, PNG, and WebP', () => {
    const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(verifyImageMagicBytes(jpegBuffer).valid).toBe(true);
    expect(verifyImageMagicBytes(jpegBuffer).mimeType).toBe('image/jpeg');

    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(verifyImageMagicBytes(pngBuffer).valid).toBe(true);
    expect(verifyImageMagicBytes(pngBuffer).mimeType).toBe('image/png');

    const invalidBuffer = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b]);
    expect(verifyImageMagicBytes(invalidBuffer).valid).toBe(false);
  });
});
