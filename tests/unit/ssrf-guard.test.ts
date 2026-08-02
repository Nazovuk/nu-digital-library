// @vitest-environment node
/**
 * SSRF Guard & Custom Endpoint Security Test Suite — NU Digital Library
 * Verifies HTTPS enforcement, private IP range blocking, loopback rejection, and DNS pre-resolution checks.
 */

import { describe, it, expect, vi } from 'vitest';
import { validateEndpointUrl, isPrivateIPv4, isPrivateIPv6 } from '@/lib/security/ssrf-guard';
import dns from 'dns';

describe('SSRF Guard & Custom Endpoint Security', () => {
  it('correctly identifies private IPv4 and IPv6 network ranges', () => {
    expect(isPrivateIPv4('127.0.0.1')).toBe(true);
    expect(isPrivateIPv4('10.0.1.5')).toBe(true);
    expect(isPrivateIPv4('192.168.1.1')).toBe(true);
    expect(isPrivateIPv4('172.16.0.1')).toBe(true);
    expect(isPrivateIPv4('169.254.169.254')).toBe(true);
    expect(isPrivateIPv4('8.8.8.8')).toBe(false);
    expect(isPrivateIPv4('1.1.1.1')).toBe(false);

    expect(isPrivateIPv6('::1')).toBe(true);
    expect(isPrivateIPv6('fe80::1')).toBe(true);
    expect(isPrivateIPv6('2001:4860:4860::8888')).toBe(false);
  });

  it('rejects HTTP non-HTTPS endpoints', async () => {
    const res = await validateEndpointUrl('http://api.example.com/v1');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Only HTTPS custom endpoints are permitted');
  });

  it('rejects embedded URL user credentials', async () => {
    const res = await validateEndpointUrl('https://admin:secret@api.example.com');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Embedded URL user credentials');
  });

  it('rejects localhost and cloud metadata hostnames', async () => {
    const resLocal = await validateEndpointUrl('https://localhost:11434');
    expect(resLocal.allowed).toBe(false);
    expect(resLocal.reason).toContain('Localhost and cloud metadata endpoints are unreachable');

    const resMeta = await validateEndpointUrl('https://metadata.google.internal/computeMetadata/v1');
    expect(resMeta.allowed).toBe(false);
    expect(resMeta.reason).toContain('Localhost and cloud metadata endpoints are unreachable');
  });

  it('allows safe public HTTPS endpoints', async () => {
    vi.spyOn(dns.promises, 'lookup').mockResolvedValue([{ address: '104.18.7.192', family: 4 }] as unknown as dns.LookupAddress[]);
    const res = await validateEndpointUrl('https://api.openai.com/v1');
    expect(res.allowed).toBe(true);
    expect(res.resolvedIp).toBeDefined();
    vi.restoreAllMocks();
  });
});
