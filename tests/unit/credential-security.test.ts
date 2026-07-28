// @vitest-environment node
/**
 * Credential Security & Dedicated Key Unit Test Suite — NU Digital Library
 * Verifies AES-256-GCM encryption, key versioning, key isolation, tampered payload rejection, and key masking.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  encryptProviderSecret,
  decryptProviderSecret,
  maskApiKey,
  getProviderEncryptionConfig,
} from '@/lib/security/encryption';

const TEST_KEY_32_HEX = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('Credential Security & AES-256-GCM Layer', () => {
  const originalEnv = process.env.PROVIDER_ENCRYPTION_KEY;
  const originalVersion = process.env.PROVIDER_ENCRYPTION_KEY_VERSION;

  beforeEach(() => {
    process.env.PROVIDER_ENCRYPTION_KEY = TEST_KEY_32_HEX;
    process.env.PROVIDER_ENCRYPTION_KEY_VERSION = 'v1';
  });

  afterEach(() => {
    process.env.PROVIDER_ENCRYPTION_KEY = originalEnv;
    process.env.PROVIDER_ENCRYPTION_KEY_VERSION = originalVersion;
  });

  it('fails closed when PROVIDER_ENCRYPTION_KEY is missing', () => {
    delete process.env.PROVIDER_ENCRYPTION_KEY;
    expect(() => getProviderEncryptionConfig()).toThrow(/PROVIDER_ENCRYPTION_KEY is missing/);
    expect(() => encryptProviderSecret('sk-test-key')).toThrow(/PROVIDER_ENCRYPTION_KEY is missing/);
  });

  it('fails closed when PROVIDER_ENCRYPTION_KEY is invalid length', () => {
    process.env.PROVIDER_ENCRYPTION_KEY = 'short_invalid_key';
    expect(() => getProviderEncryptionConfig()).toThrow(/must be exactly 32 bytes/);
  });

  it('performs clean AES-256-GCM encrypt and decrypt round trip', () => {
    const rawSecret = 'sk-proj-secret-api-key-999';
    const encrypted = encryptProviderSecret(rawSecret);

    expect(encrypted.encryptedHex).toBeDefined();
    expect(encrypted.ivHex).toBeDefined();
    expect(encrypted.tagHex).toBeDefined();
    expect(encrypted.keyVersion).toBe('v1');

    const decrypted = decryptProviderSecret(
      encrypted.encryptedHex,
      encrypted.ivHex,
      encrypted.tagHex,
      encrypted.keyVersion
    );
    expect(decrypted).toBe(rawSecret);
  });

  it('rejects tampered ciphertext during GCM auth tag verification', () => {
    const rawSecret = 'sk-proj-secret-api-key-999';
    const encrypted = encryptProviderSecret(rawSecret);

    // Tamper with one character of ciphertext
    const tamperedHex = encrypted.encryptedHex.slice(0, -2) + '00';

    expect(() =>
      decryptProviderSecret(tamperedHex, encrypted.ivHex, encrypted.tagHex, encrypted.keyVersion)
    ).toThrow();
  });

  it('safely masks API keys without exposing secrets', () => {
    expect(maskApiKey('sk-proj-abcdef1234567890xyz')).toBe('sk-proj-...0xyz');
    expect(maskApiKey('sk-1234567890abcdef')).toBe('sk-...cdef');
    expect(maskApiKey('AIzaSyD-12345678901234')).toBe('AIza...1234');
    expect(maskApiKey('')).toBe('••••••••');
  });
});
