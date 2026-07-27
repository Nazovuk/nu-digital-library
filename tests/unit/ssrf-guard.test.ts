import { describe, it, expect } from 'vitest';
import {
  isPrivateOrReservedHost,
  isAllowedCoverUrl,
  verifyImageMagicBytes,
  normalizeCoverUrl,
  downloadCoverImageSafely,
} from '@/lib/services/books/ssrf-guard';

describe('SSRF Guard & Image Download Security', () => {
  it('detects and blocks localhost, private IPv4, private IPv6, and cloud metadata hosts', () => {
    expect(isPrivateOrReservedHost('localhost')).toBe(true);
    expect(isPrivateOrReservedHost('sub.localhost')).toBe(true);
    expect(isPrivateOrReservedHost('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedHost('127.0.0.254')).toBe(true);
    expect(isPrivateOrReservedHost('10.0.0.1')).toBe(true);
    expect(isPrivateOrReservedHost('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedHost('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedHost('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedHost('::1')).toBe(true);
    expect(isPrivateOrReservedHost('fc00::1')).toBe(true);
    expect(isPrivateOrReservedHost('fe80::1')).toBe(true);

    expect(isPrivateOrReservedHost('books.google.com')).toBe(false);
    expect(isPrivateOrReservedHost('covers.openlibrary.org')).toBe(false);
    expect(isPrivateOrReservedHost('lh3.googleusercontent.com')).toBe(false);
  });

  it('normalizes HTTP provider cover URLs to HTTPS when supported', () => {
    expect(normalizeCoverUrl('http://books.google.com/books/content?id=123')).toBe(
      'https://books.google.com/books/content?id=123'
    );
    expect(normalizeCoverUrl('http://covers.openlibrary.org/b/id/123-L.jpg')).toBe(
      'https://covers.openlibrary.org/b/id/123-L.jpg'
    );
    expect(normalizeCoverUrl('https://m.media-amazon.com/images/I/71.jpg')).toBe(
      'https://m.media-amazon.com/images/I/71.jpg'
    );
  });

  it('validates cover URLs against protocol, private hosts, and domain allowlist', () => {
    expect(isAllowedCoverUrl('http://127.0.0.1/secret.jpg').valid).toBe(false);
    expect(isAllowedCoverUrl('http://169.254.169.254/latest/meta-data').valid).toBe(false);
    expect(isAllowedCoverUrl('https://evil-hacker.com/fake-cover.png').valid).toBe(false);
    expect(isAllowedCoverUrl('ftp://books.google.com/cover.jpg').valid).toBe(false);

    expect(isAllowedCoverUrl('https://books.google.com/books/content?id=123').valid).toBe(true);
    expect(isAllowedCoverUrl('https://covers.openlibrary.org/b/id/98765-L.jpg').valid).toBe(true);
    expect(isAllowedCoverUrl('https://books.googleusercontent.com/cover').valid).toBe(true);
    expect(isAllowedCoverUrl('https://lh3.googleusercontent.com/cover').valid).toBe(true);
    expect(isAllowedCoverUrl('https://m.media-amazon.com/images/I/123.jpg').valid).toBe(true);
  });

  it('validates magic byte headers for JPEG, PNG, and WebP images', () => {
    const jpegBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(verifyImageMagicBytes(jpegBuffer)).toEqual({
      valid: true,
      mimeType: 'image/jpeg',
      ext: 'jpg',
    });

    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(verifyImageMagicBytes(pngBuffer)).toEqual({
      valid: true,
      mimeType: 'image/png',
      ext: 'png',
    });

    const webpBuffer = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    expect(verifyImageMagicBytes(webpBuffer)).toEqual({
      valid: true,
      mimeType: 'image/webp',
      ext: 'webp',
    });

    const htmlBuffer = Buffer.from('<html><body>Hacked</body></html>');
    expect(verifyImageMagicBytes(htmlBuffer).valid).toBe(false);
  });

  it('returns typed CoverDownloadResult on BLOCKED_HOST refusal', async () => {
    const res = await downloadCoverImageSafely('https://unauthorized-domain.com/image.jpg');
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.code).toBe('BLOCKED_HOST');
      expect(res.hostname).toBe('unauthorized-domain.com');
      expect(res.safeMessage).toMatch(/allowlist/i);
    }
  });
});
