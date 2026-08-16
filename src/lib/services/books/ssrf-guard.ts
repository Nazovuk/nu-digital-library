/**
 * SSRF Prevention & Image Download Security Guard — NU Digital Library
 * Enforces strict domain allow-listing, IP range checks (blocking loopback, private IPv4/IPv6, cloud metadata),
 * redirect re-validation, bounded stream chunking, magic byte verification, and typed diagnostic failure codes.
 */

import net from 'net';

/**
 * Approved provider image domain allowlist.
 * Explicitly trusted metadata provider hosts and their official CDN edge endpoints.
 */
const ALLOWED_DOMAINS = [
  'books.google.com',
  'books.googleusercontent.com',
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'covers.openlibrary.org',
  'openlibrary.org',
  'archive.org',
  'isbndb.com',
  'images.isbndb.com',
  'm.media-amazon.com',
  'images-na.ssl-images-amazon.com',
  'images.amazon.com',
  'media.amazon.com',
];

export type CoverDownloadErrorCode =
  | 'INVALID_URL'
  | 'BLOCKED_HOST'
  | 'REDIRECT_BLOCKED'
  | 'TOO_MANY_REDIRECTS'
  | 'HTTP_ERROR'
  | 'TIMEOUT'
  | 'EMPTY_BODY'
  | 'OVERSIZED'
  | 'UNSUPPORTED_IMAGE'
  | 'NETWORK_ERROR';

export type CoverDownloadResult =
  | {
      success: true;
      buffer: Buffer;
      mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
      extension: 'jpg' | 'png' | 'webp';
      finalUrl: string;
      byteLength: number;
    }
  | {
      success: false;
      code: CoverDownloadErrorCode;
      safeMessage: string;
      hostname?: string;
      httpStatus?: number;
    };

/**
 * Check if a hostname or IP is a private/internal network target
 */
export function isPrivateOrReservedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();

  // Named localhost & cloud metadata targets
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower === 'metadata.google.internal' ||
    lower === 'instance-data'
  ) {
    return true;
  }

  // IPv4 IP check
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    // 127.0.0.0/8 (Loopback)
    if (parts[0] === 127) return true;
    // 10.0.0.0/8 (Private)
    if (parts[0] === 10) return true;
    // 172.16.0.0/12 (Private)
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    // 192.168.0.0/16 (Private)
    if (parts[0] === 192 && parts[1] === 168) return true;
    // 169.254.0.0/16 (Link-local / Cloud Instance Metadata 169.254.169.254)
    if (parts[0] === 169 && parts[1] === 254) return true;
    // 0.0.0.0/8
    if (parts[0] === 0) return true;
  }

  // IPv6 IP check
  if (net.isIPv6(lower)) {
    // ::1 (Loopback)
    if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') return true;
    // fc00::/7 (Unique Local)
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    // fe80::/10 (Link Local)
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true;
  }

  return false;
}

/**
 * Normalizes HTTP provider cover URLs to HTTPS when supported.
 */
export function normalizeCoverUrl(targetUrl: string): string {
  let urlStr = targetUrl.trim();

  // Normalize bogus images.openlibrary.org domain to canonical covers.openlibrary.org
  urlStr = urlStr.replace(/^https?:\/\/images\.openlibrary\.org\//i, 'https://covers.openlibrary.org/');

  if (urlStr.startsWith('http://')) {
    const lower = urlStr.toLowerCase();
    const isAllowlistedProvider = ALLOWED_DOMAINS.some((d) => lower.includes(d));
    if (isAllowlistedProvider) {
      urlStr = 'https://' + urlStr.slice(7);
    }
  }
  return urlStr;
}

/**
 * Validates whether a target URL is allowed for server-side downloading.
 */
export function isAllowedCoverUrl(targetUrl: string): { valid: boolean; reason?: string; url?: URL; code?: CoverDownloadErrorCode } {
  try {
    const normalized = normalizeCoverUrl(targetUrl);
    const parsed = new URL(normalized);

    // Only HTTPS and HTTP allowed
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, code: 'INVALID_URL', reason: `Unsupported protocol: ${parsed.protocol}`, url: parsed };
    }

    const hostname = parsed.hostname.toLowerCase();

    // Check private/internal host
    if (isPrivateOrReservedHost(hostname)) {
      return { valid: false, code: 'BLOCKED_HOST', reason: `Blocked SSRF target host: ${hostname}`, url: parsed };
    }

    // Check domain allowlist
    const isDomainAllowed = ALLOWED_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );

    if (!isDomainAllowed) {
      return { valid: false, code: 'BLOCKED_HOST', reason: `Domain ${hostname} is not in the cover allowlist`, url: parsed };
    }

    return { valid: true, url: parsed };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { valid: false, code: 'INVALID_URL', reason: `Invalid URL format: ${msg}` };
  }
}

/**
 * Verifies image magic numbers (header bytes) for JPEG, PNG, and WebP
 */
export function verifyImageMagicBytes(buffer: Buffer): { valid: boolean; mimeType?: 'image/jpeg' | 'image/png' | 'image/webp'; ext?: 'jpg' | 'png' | 'webp' } {
  if (!buffer || buffer.length < 12) {
    return { valid: false };
  }

  // JPEG magic bytes: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, mimeType: 'image/png', ext: 'png' };
  }

  // WebP magic bytes: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, mimeType: 'image/webp', ext: 'webp' };
  }

  return { valid: false };
}

/**
 * Safely fetches and downloads an image from an allowed external provider URL with:
 * - Redirect re-validation (no redirects to unauthorized or private targets)
 * - Maximum byte length bounding (max 5MB, aborted chunk streaming)
 * - Bounded timeout handling (15,000ms)
 * - Realistic browser headers to prevent provider request rejection
 * - Magic byte image signature verification
 */
export async function downloadCoverImageSafely(
  targetUrl: string,
  maxSizeBytes = 5 * 1024 * 1024
): Promise<CoverDownloadResult> {
  let currentUrl = normalizeCoverUrl(targetUrl);
  let redirectCount = 0;
  const MAX_REDIRECTS = 5;

  while (redirectCount <= MAX_REDIRECTS) {
    const urlCheck = isAllowedCoverUrl(currentUrl);
    if (!urlCheck.valid || !urlCheck.url) {
      const hostname = urlCheck.url ? urlCheck.url.hostname : undefined;
      return {
        success: false,
        code: urlCheck.code || 'BLOCKED_HOST',
        safeMessage: urlCheck.reason || 'Invalid or unauthorized cover URL host',
        hostname,
      };
    }

    const hostname = urlCheck.url.hostname;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual', // Intercept redirects to re-validate target
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 NU-Digital-Library/1.0',
          'Accept': 'image/avif,image/webp,image/apng,image/jpeg,image/png,image/*,*/*;q=0.8',
        },
      });
      clearTimeout(timeoutId);

      // Handle Redirects safely
      if ([301, 302, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) {
          return {
            success: false,
            code: 'REDIRECT_BLOCKED',
            safeMessage: 'Provider redirect returned without location header',
            hostname,
            httpStatus: response.status,
          };
        }
        const resolvedRedirect = new URL(location, currentUrl).toString();
        currentUrl = normalizeCoverUrl(resolvedRedirect);
        redirectCount++;
        continue;
      }

      if (!response.ok) {
        return {
          success: false,
          code: 'HTTP_ERROR',
          safeMessage: `Provider server returned HTTP status ${response.status}`,
          hostname,
          httpStatus: response.status,
        };
      }

      // Check Content-Length header if present
      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader) {
        const contentLength = parseInt(contentLengthHeader, 10);
        if (!isNaN(contentLength) && contentLength > maxSizeBytes) {
          return {
            success: false,
            code: 'OVERSIZED',
            safeMessage: `Provider cover image size (${contentLength} bytes) exceeds limit (${maxSizeBytes} bytes)`,
            hostname,
          };
        }
      }

      // Stream body and enforce max size limit chunk-by-chunk
      if (!response.body) {
        return {
          success: false,
          code: 'EMPTY_BODY',
          safeMessage: 'Provider response body was empty',
          hostname,
        };
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        if (value) {
          totalBytes += value.length;
          if (totalBytes > maxSizeBytes) {
            reader.cancel();
            return {
              success: false,
              code: 'OVERSIZED',
              safeMessage: `Provider cover stream (${totalBytes} bytes) exceeded size limit`,
              hostname,
            };
          }
          chunks.push(value);
        }
      }

      if (totalBytes === 0) {
        return {
          success: false,
          code: 'EMPTY_BODY',
          safeMessage: 'Provider returned 0 bytes of image data',
          hostname,
        };
      }

      const fullBuffer = Buffer.concat(chunks);
      const magic = verifyImageMagicBytes(fullBuffer);

      if (!magic.valid || !magic.mimeType || !magic.ext) {
        return {
          success: false,
          code: 'UNSUPPORTED_IMAGE',
          safeMessage: 'Downloaded cover failed magic byte image signature verification',
          hostname,
        };
      }

      return {
        success: true,
        buffer: fullBuffer,
        mimeType: magic.mimeType,
        extension: magic.ext,
        finalUrl: currentUrl,
        byteLength: totalBytes,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const msg = err instanceof Error ? err.message : String(err);

      if (isTimeout) {
        return {
          success: false,
          code: 'TIMEOUT',
          safeMessage: 'Provider image download timed out (exceeded 15s)',
          hostname,
        };
      }

      return {
        success: false,
        code: 'NETWORK_ERROR',
        safeMessage: `Network error downloading cover image: ${msg}`,
        hostname,
      };
    }
  }

  return {
    success: false,
    code: 'TOO_MANY_REDIRECTS',
    safeMessage: 'Provider cover download exceeded maximum redirect limit (5 redirects)',
  };
}
