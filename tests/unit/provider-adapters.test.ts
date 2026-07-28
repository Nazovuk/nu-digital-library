/**
 * Provider Registry & Adapters Unit Test Suite — NU Digital Library
 * Verifies provider descriptors, capability discovery, model selection, and health checks.
 */

import { describe, it, expect } from 'vitest';
import {
  getAllProviderDescriptors,
  getProviderDescriptor,
  getProviderAdapter,
  getProvidersForCapability,
  isModelAvailableForCapability,
  FREE_BUILTIN_PROVIDERS,
} from '@/lib/providers/registry';

describe('Provider Registry & Adapter Architecture', () => {
  it('registers all free built-in and user-connected provider descriptors', () => {
    const descriptors = getAllProviderDescriptors();
    expect(descriptors.length).toBeGreaterThanOrEqual(8);

    const ids = descriptors.map((d) => d.id);
    expect(ids).toContain('internal_catalog');
    expect(ids).toContain('open_library');
    expect(ids).toContain('browser_barcode');
    expect(ids).toContain('zxing');
    expect(ids).toContain('canvas_ocr');
    expect(ids).toContain('openai');
    expect(ids).toContain('gemini');
    expect(ids).toContain('anthropic');
    expect(ids).toContain('custom_openai');
  });

  it('filters providers by capability correctly', () => {
    const visionProviders = getProvidersForCapability('vision.bookshelf');
    expect(visionProviders.length).toBeGreaterThan(0);
    const visionIds = visionProviders.map((p) => p.id);
    expect(visionIds).toContain('openai');
    expect(visionIds).toContain('gemini');
    expect(visionIds).toContain('anthropic');
    expect(visionIds).toContain('canvas_ocr');
  });

  it('validates model availability for capability at runtime', () => {
    expect(isModelAvailableForCapability('openai', 'gpt-4o-mini', 'vision.bookshelf')).toBe(true);
    expect(isModelAvailableForCapability('gemini', 'gemini-1.5-flash', 'vision.bookshelf')).toBe(true);
  });

  it('executes health check on adapters safely', async () => {
    const openai = getProviderAdapter('openai');
    expect(openai).toBeDefined();

    const healthUnauth = await openai!.healthCheck('');
    expect(healthUnauth.ok).toBe(false);
    expect(healthUnauth.message).toContain('API key is required');
  });
});
