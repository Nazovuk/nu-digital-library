export const LIBRARY_EXPORT_MARKER = 'nu-digital-library-export' as const;
export const LIBRARY_EXPORT_VERSION = 1 as const;

const FORBIDDEN_URL_SECRET = /(?:token|signature|credential|secret|password|session|jwt|api[_-]?key|access[_-]?key|expires|x-amz-|x-goog-)/i;
const IPV4_HOST = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isPortablePrivateOrReservedHost(hostname: string): boolean {
  const lower = hostname.toLocaleLowerCase('und').trim().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost'
    || lower.endsWith('.localhost')
    || lower.endsWith('.local')
    || lower === 'metadata.google.internal'
    || lower === 'instance-data'
  ) return true;

  const ipv4 = IPV4_HOST.exec(lower)?.slice(1).map(Number);
  if (ipv4 && ipv4.every((part) => part >= 0 && part <= 255)) {
    if (ipv4[0] === 127 || ipv4[0] === 10 || ipv4[0] === 0) return true;
    if (ipv4[0] === 172 && ipv4[1] >= 16 && ipv4[1] <= 31) return true;
    if (ipv4[0] === 192 && ipv4[1] === 168) return true;
    if (ipv4[0] === 169 && ipv4[1] === 254) return true;
  }

  if (lower.includes(':')) {
    if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(lower)) return true;
  }
  return false;
}

export function safePortableCoverUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || isPortablePrivateOrReservedHost(url.hostname)) return null;
    if (/\/storage\/v1\/object\/sign\//i.test(url.pathname)) return null;
    if ([...url.searchParams.keys()].some((key) => FORBIDDEN_URL_SECRET.test(key))) return null;
    if (FORBIDDEN_URL_SECRET.test(url.hash)) return null;
    if (/placeholder|no[_-]?cover/i.test(url.href)) return null;
    return url.href;
  } catch {
    return null;
  }
}
