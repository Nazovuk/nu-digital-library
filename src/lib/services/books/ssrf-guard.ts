/**
 * SSRF Prevention & Image Download Security Guard — NU Digital Library
 * Enforces strict domain allow-listing, IP range checks (blocking loopback, private IPv4/IPv6, cloud metadata),
 * redirect re-validation, bounded stream chunking, and magic byte verification.
 */

import net from 'net';

const ALLOWED_DOMAINS = [
  'books.google.com',
  'books.googleusercontent.com',
  'covers.openlibrary.org',
  'openlibrary.org',
  'images.openlibrary.org',
  'isbndb.com',
  'images.isbndb.com',
  'm.media-amazon.com',
  'images-na.ssl-images-amazon.com',
  'images.amazon.com',
];

/**
 * Check if a hostname or IP is a private/internal network target
 */
export function isPrivateOrReservedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();

  // Named localhost targets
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
 * Validates whether a target URL is allowed for server-side downloading.
 */
export function isAllowedCoverUrl(targetUrl: string): { valid: boolean; reason?: string; url?: URL } {
  try {
    const parsed = new URL(targetUrl);

    // Only HTTPS and HTTP allowed
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: `Unsupported protocol: ${parsed.protocol}` };
    }

    const hostname = parsed.hostname.toLowerCase();

    // Check private/internal host
    if (isPrivateOrReservedHost(hostname)) {
      return { valid: false, reason: `Blocked SSRF target host: ${hostname}` };
    }

    // Check domain allowlist
    const isDomainAllowed = ALLOWED_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    );

    if (!isDomainAllowed) {
      return { valid: false, reason: `Domain ${hostname} is not in the cover allowlist` };
    }

    return { valid: true, url: parsed };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { valid: false, reason: `Invalid URL format: ${msg}` };
  }
}

/**
 * Verifies image magic numbers (header bytes) for JPEG, PNG, and WebP
 */
export function verifyImageMagicBytes(buffer: Buffer): { valid: boolean; mimeType?: string; ext?: string } {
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
 * - Timeout handling (5000ms)
 * - Magic byte validation
 */
export async function downloadCoverImageSafely(
  targetUrl: string,
  maxSizeBytes = 5 * 1024 * 1024
): Promise<{ buffer: Buffer; mimeType: string; ext: string } | null> {
  let currentUrl = targetUrl;
  let redirectCount = 0;
  const MAX_REDIRECTS = 3;

  while (redirectCount <= MAX_REDIRECTS) {
    const urlCheck = isAllowedCoverUrl(currentUrl);
    if (!urlCheck.valid || !urlCheck.url) {
      console.warn(`[SSRFGuard] Refused to fetch URL: ${currentUrl}. Reason: ${urlCheck.reason}`);
      return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual', // Intercept redirects to re-validate target
        signal: controller.signal,
        headers: {
          'User-Agent': 'NU-Digital-Library/1.0',
          Accept: 'image/jpeg,image/png,image/webp',
        },
      });
      clearTimeout(timeoutId);

      // Handle Redirects safely
      if ([301, 302, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) {
          console.warn('[SSRFGuard] Redirect returned without Location header');
          return null;
        }
        const resolvedRedirect = new URL(location, currentUrl).toString();
        currentUrl = resolvedRedirect;
        redirectCount++;
        continue;
      }

      if (!response.ok) {
        console.warn(`[SSRFGuard] Image download returned status ${response.status}`);
        return null;
      }

      // Check Content-Length header if present
      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader) {
        const contentLength = parseInt(contentLengthHeader, 10);
        if (contentLength > maxSizeBytes) {
          console.warn(`[SSRFGuard] Content-Length ${contentLength} exceeds limit ${maxSizeBytes}`);
          return null;
        }
      }

      // Stream body and enforce max size limit chunk-by-chunk
      if (!response.body) {
        return null;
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
            console.warn(`[SSRFGuard] Download aborted: Streamed size ${totalBytes} exceeded max ${maxSizeBytes}`);
            return null;
          }
          chunks.push(value);
        }
      }

      const fullBuffer = Buffer.concat(chunks);
      const magic = verifyImageMagicBytes(fullBuffer);

      if (!magic.valid || !magic.mimeType || !magic.ext) {
        console.warn('[SSRFGuard] Downloaded buffer failed magic byte image validation');
        return null;
      }

      return {
        buffer: fullBuffer,
        mimeType: magic.mimeType,
        ext: magic.ext,
      };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[SSRFGuard] Network exception fetching ${currentUrl}:`, msg);
      return null;
    }
  }

  console.warn('[SSRFGuard] Too many redirects during cover download');
  return null;
}
