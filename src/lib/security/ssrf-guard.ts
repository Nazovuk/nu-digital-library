/**
 * Hardened Server-Side Request Forgery (SSRF) Guard — NU Digital Library
 * Protects custom endpoints and image URL requests against SSRF attacks.
 */

const BLOCKED_IPV4_RANGES = [
  { start: '0.0.0.0', end: '0.255.255.255' },
  { start: '10.0.0.0', end: '10.255.255.255' },
  { start: '100.64.0.0', end: '100.127.255.255' },
  { start: '127.0.0.0', end: '127.255.255.255' },
  { start: '169.254.0.0', end: '169.254.255.255' },
  { start: '172.16.0.0', end: '172.31.255.255' },
  { start: '192.0.0.0', end: '192.0.0.255' },
  { start: '192.168.0.0', end: '192.168.255.255' },
  { start: '198.18.0.0', end: '198.19.255.255' },
  { start: '224.0.0.0', end: '239.255.255.255' },
  { start: '240.0.0.0', end: '255.255.255.255' },
];

function ipToLong(ip: string): number {
  return ip
    .split('.')
    .reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
}

export function isPrivateIPv4(ip: string): boolean {
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(ip)) return false;
  const ipLong = ipToLong(ip);

  for (const range of BLOCKED_IPV4_RANGES) {
    const startLong = ipToLong(range.start);
    const endLong = ipToLong(range.end);
    if (ipLong >= startLong && ipLong <= endLong) {
      return true;
    }
  }
  return false;
}

export function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('ff')) return true;

  // IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1)
  if (normalized.startsWith('::ffff:')) {
    const ipv4Part = normalized.substring(7);
    if (isPrivateIPv4(ipv4Part)) return true;
  }
  return false;
}

export interface SSRFValidationResult {
  allowed: boolean;
  reason?: string;
  resolvedIp?: string;
}

/**
 * Validates an external custom endpoint URL against SSRF safety rules.
 */
export async function validateEndpointUrl(urlStr: string): Promise<SSRFValidationResult> {
  if (!urlStr || urlStr.trim() === '') {
    return { allowed: false, reason: 'URL string is empty' };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { allowed: false, reason: 'Invalid URL format' };
  }

  // 1. Enforce HTTPS by default
  if (parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: 'Only HTTPS custom endpoints are permitted for cloud deployments.',
    };
  }

  // 2. Reject URL credentials (username:password@host)
  if (parsed.username || parsed.password) {
    return { allowed: false, reason: 'Embedded URL user credentials are not allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase();

  // 3. Reject forbidden hostnames
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === 'metadata.google.internal' ||
    hostname === 'instance-data'
  ) {
    return {
      allowed: false,
      reason:
        'Localhost and cloud metadata endpoints are unreachable from Vercel deployments. Direct local models (Ollama/LM Studio) require a public tunnel or desktop server setup.',
    };
  }

  // If running in browser environment, skip Node DNS resolution
  if (typeof window !== 'undefined') {
    return { allowed: true };
  }

  // 4. Pre-resolve DNS dynamically on Node server
  try {
    const dns = await import('dns/promises');
    const addresses = await dns.lookup(hostname, { all: true });
    if (!addresses || addresses.length === 0) {
      return { allowed: false, reason: 'DNS resolution returned no addresses.' };
    }

    for (const addr of addresses) {
      if (addr.family === 4 && isPrivateIPv4(addr.address)) {
        return {
          allowed: false,
          reason: `Resolved IP (${addr.address}) belongs to a private/restricted network range.`,
          resolvedIp: addr.address,
        };
      }
      if (addr.family === 6 && isPrivateIPv6(addr.address)) {
        return {
          allowed: false,
          reason: `Resolved IPv6 (${addr.address}) belongs to a private/loopback network range.`,
          resolvedIp: addr.address,
        };
      }
    }

    return { allowed: true, resolvedIp: addresses[0].address };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { allowed: false, reason: `DNS lookup failed for ${hostname}: ${msg}` };
  }
}

/**
 * Safely fetches a URL with SSRF protection, redirect revalidation, 10s timeout, and 5MB size limit.
 */
export async function safeFetchWithSsrfGuard(
  initialUrl: string,
  options: RequestInit = {},
  maxRedirects = 3,
  maxSizeBytes = 5 * 1024 * 1024
): Promise<Response> {
  let currentUrl = initialUrl;
  let redirects = 0;

  while (redirects <= maxRedirects) {
    const validation = await validateEndpointUrl(currentUrl);
    if (!validation.allowed) {
      throw new Error(`SSRF blocked request to ${currentUrl}: ${validation.reason}`);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(currentUrl, {
        ...options,
        redirect: 'manual',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Handle redirects manually to re-validate each target URL against SSRF
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing Location header');
        }
        currentUrl = new URL(location, currentUrl).toString();
        redirects++;
        continue;
      }

      // Enforce max size limit via Content-Length header check
      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength, 10) > maxSizeBytes) {
        throw new Error(`Response size exceeds limit of ${maxSizeBytes} bytes`);
      }

      return response;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  throw new Error(`Exceeded maximum redirect limit of ${maxRedirects}`);
}
