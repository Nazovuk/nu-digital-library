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
