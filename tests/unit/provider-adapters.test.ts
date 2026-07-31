/**
 * Provider Registry & Adapters Unit Test Suite — NU Digital Library
 * Verifies provider descriptors, capability discovery, model selection, and health checks.
 */

import { describe, it, expect } from 'vitest';
import {
  getAllProviderDescriptors,
  getProviderAdapter,
  getProvidersForCapability,
  isModelAvailableForCapability,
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
    expect(isModelAvailableForCapability('gemini', 'gemini-3.6-flash', 'vision.bookshelf')).toBe(true);
  });

  it('uses durable registry-driven descriptions for BYOP vision providers', () => {
    const descriptors = getAllProviderDescriptors();
    const byopVisionIds = ['openai', 'gemini', 'anthropic'];

    for (const id of byopVisionIds) {
      const provider = descriptors.find((d) => d.id === id);
      expect(provider).toBeDefined();
      expect(provider!.description).toBe('Uses your configured vision-capable model');
      // Ensure no hardcoded model marketing names in main description
      expect(provider!.description).not.toContain('GPT-4o');
      expect(provider!.description).not.toContain('Gemini 1.5');
      expect(provider!.description).not.toContain('Claude 3.5');
    }
  });

  it('separates Local Spine Image Processing and Local OCR in free built-in registry', () => {
    const descriptors = getAllProviderDescriptors();
    const prep = descriptors.find((d) => d.id === 'canvas_ocr');
    const ocr = descriptors.find((d) => d.id === 'tesseract_ocr');

    expect(prep).toBeDefined();
    expect(prep!.name).toBe('Local Spine Image Processing');
    expect(prep!.description).toContain('No character recognition is performed');

    expect(ocr).toBeDefined();
    expect(ocr!.name).toBe('Local OCR — Turkish & English');
    expect(ocr!.description).toContain('Tesseract.js');
  });

  it('executes health check on adapters safely', async () => {
    const openai = getProviderAdapter('openai');
    expect(openai).toBeDefined();

    const healthUnauth = await openai!.healthCheck('');
    expect(healthUnauth.ok).toBe(false);
    expect(healthUnauth.message).toContain('API key is required');
  });
});
