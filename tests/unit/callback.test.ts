import { describe, it, expect } from 'vitest';
import { getSafeRedirectPath } from '../../src/app/auth/callback/route';

describe('Auth Callback Open Redirect & Redirect Sanitization', () => {
  it('allows safe relative redirect paths starting with /', () => {
    expect(getSafeRedirectPath('/library')).toBe('/library');
    expect(getSafeRedirectPath('/profile')).toBe('/profile');
    expect(getSafeRedirectPath('/book/123')).toBe('/book/123');
  });

  it('defaults to /library when next parameter is null or empty', () => {
    expect(getSafeRedirectPath(null)).toBe('/library');
    expect(getSafeRedirectPath('')).toBe('/library');
  });

  it('rejects external domain protocol-relative URLs (//evil.com)', () => {
    expect(getSafeRedirectPath('//evil.com')).toBe('/library');
    expect(getSafeRedirectPath('//phishing.org/login')).toBe('/library');
  });

  it('rejects external domain absolute URLs (https://evil.com)', () => {
    expect(getSafeRedirectPath('https://evil.com')).toBe('/library');
    expect(getSafeRedirectPath('http://malicious.net')).toBe('/library');
  });

  it('rejects backslash directory traversal tricks', () => {
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/library');
  });
});
