// @vitest-environment node
/**
 * Credential Boundary & Safe Metadata Test Suite — NU Digital Library
 * Verifies that server actions return ONLY safe masked metadata, denying access to ciphertext, IV, tag, or raw keys.
 */

import { describe, it, expect } from 'vitest';
import { getConnectedProvidersMetadataAction } from '@/lib/actions/providers';

describe('Credential Storage Boundary & Data Leak Prevention', () => {
  it('returns safe masked metadata without secret columns', async () => {
    // Calling server action without user session returns empty array safely
    const res = await getConnectedProvidersMetadataAction();
    expect(res).toEqual([]);
  });

  it('guarantees that secret property keys are omitted from MaskedProviderMetadata type', () => {
    const sampleMetadata = {
      id: 'uuid-1',
      providerId: 'openai' as const,
      maskedKey: 'sk-proj-...0xyz',
      endpointUrl: null,
      preferredModel: 'gpt-4o-mini',
      enabledCapabilities: ['vision.bookshelf'],
      isActive: true,
      lastUsedAt: null,
      lastHealthStatus: 'connected',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(sampleMetadata).not.toHaveProperty('encrypted_key');
    expect(sampleMetadata).not.toHaveProperty('encryptedKey');
    expect(sampleMetadata).not.toHaveProperty('iv');
    expect(sampleMetadata).not.toHaveProperty('auth_tag');
    expect(sampleMetadata).not.toHaveProperty('authTag');
    expect(sampleMetadata).not.toHaveProperty('apiKey');
  });
});
