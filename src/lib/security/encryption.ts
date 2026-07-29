import crypto from 'crypto';

/**
 * Dedicated Provider Credential Encryption Layer — NU Digital Library
 * Implements AES-256-GCM server-side secret encryption with explicit key versioning.
 *
 * CRITICAL SECURITY CONSTRAINTS:
 * 1. Must use dedicated PROVIDER_ENCRYPTION_KEY (32-byte hex).
 * 2. Must NEVER fall back to SUPABASE_SERVICE_ROLE_KEY or any default plaintext key.
 * 3. Fails closed if PROVIDER_ENCRYPTION_KEY is missing or malformed.
 */

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // Standard 96-bit IV for GCM

export interface EncryptedSecretPayload {
  encryptedHex: string;
  ivHex: string;
  tagHex: string;
  keyVersion: string;
}

/**
 * Retrieves and validates the dedicated encryption key from server environment.
 * Fails closed if missing, malformed, or invalid length.
 */
export function getProviderEncryptionConfig(): { keyBuffer: Buffer; keyVersion: string } {
  if (typeof window !== 'undefined') {
    throw new Error('getProviderEncryptionConfig cannot be executed on the client side');
  }

  const rawKey = process.env.PROVIDER_ENCRYPTION_KEY;
  const keyVersion = process.env.PROVIDER_ENCRYPTION_KEY_VERSION || 'v1';

  if (!rawKey || rawKey.trim() === '') {
    throw new Error('PROVIDER_ENCRYPTION_KEY is missing. Credential operations failed closed.');
  }

  let keyBuffer: Buffer;
  const trimmed = rawKey.trim();

  // If 64 hex characters -> 32 bytes hex
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    keyBuffer = Buffer.from(trimmed, 'hex');
  } else {
    // UTF-8 string -> buffer check
    keyBuffer = Buffer.from(trimmed, 'utf-8');
  }

  if (keyBuffer.length !== 32) {
    throw new Error(
      `PROVIDER_ENCRYPTION_KEY must be exactly 32 bytes (got ${keyBuffer.length} bytes). Credential operations failed closed.`
    );
  }

  return { keyBuffer, keyVersion };
}

/**
 * Encrypts a plaintext API secret using AES-256-GCM.
 */
export function encryptProviderSecret(plaintext: string): EncryptedSecretPayload {
  if (!plaintext || plaintext.trim() === '') {
    throw new Error('Cannot encrypt empty secret');
  }

  const { keyBuffer, keyVersion } = getProviderEncryptionConfig();
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);

  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
  let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
  encrypted += cipher.final('hex');

  const tag = cipher.getAuthTag();

  return {
    encryptedHex: encrypted,
    ivHex: iv.toString('hex'),
    tagHex: tag.toString('hex'),
    keyVersion,
  };
}

/**
 * Decrypts an AES-256-GCM encrypted API secret.
 */
export function decryptProviderSecret(
  encryptedHex: string,
  ivHex: string,
  tagHex: string,
  keyVersion?: string
): string {
  if (keyVersion) {
    // Reserved for key rotation version matching
  }
  const { keyBuffer } = getProviderEncryptionConfig();

  if (!encryptedHex || !ivHex || !tagHex) {
    throw new Error('Invalid ciphertext payload for decryption');
  }

  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');

  return decrypted;
}

/**
 * Safely masks API keys for client UI presentation (e.g. "sk-...4a19").
 * NEVER returns plaintext or secret fragments longer than 4 characters.
 */
export function maskApiKey(key: string): string {
  if (!key || key.trim() === '') return '••••••••';
  const trimmed = key.trim();

  if (trimmed.startsWith('sk-proj-') && trimmed.length > 12) {
    return `sk-proj-...${trimmed.slice(-4)}`;
  }
  if (trimmed.startsWith('sk-') && trimmed.length > 8) {
    return `sk-...${trimmed.slice(-4)}`;
  }
  if (trimmed.startsWith('AIza') && trimmed.length > 10) {
    return `AIza...${trimmed.slice(-4)}`;
  }
  if (trimmed.length > 8) {
    const prefix = trimmed.slice(0, 3);
    const suffix = trimmed.slice(-4);
    return `${prefix}...${suffix}`;
  }

  return '••••••••';
}
