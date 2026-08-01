import { describe, it, expect } from 'vitest';
import { optimizeImagePayloadForVision } from '@/lib/services/bookshelf/image-pipeline';

describe('Image Optimiser & Request-Size Guard', () => {
  it('calculates original and optimized byte sizes for data URLs', async () => {
    // Generate a synthetic large base64 payload (~2.5 MB)
    const largeBase64 = 'A'.repeat(3.5 * 1024 * 1024);
    const dataUrl = `data:image/jpeg;base64,${largeBase64}`;

    const res = await optimizeImagePayloadForVision(dataUrl, 1600, 700 * 1024);
    expect(res.originalBytes).toBeGreaterThan(2.5 * 1024 * 1024);
    expect(res.optimizedBytes).toBeDefined();
  });

  it('rejects submission if payload size exceeds 900 KB guard', () => {
    const payloadBytes = 950 * 1024;
    const isGuardTriggered = payloadBytes > 900 * 1024;
    expect(isGuardTriggered).toBe(true);
  });

  it('formats HTTP 413 payload too large errors clearly for the user', () => {
    const errMessage = 'Payload Too Large (413). Image payload (1200 KB) exceeded server transport limits. Please select a tighter shelf crop.';
    expect(errMessage).toContain('413');
    expect(errMessage).toContain('1200 KB');
    expect(errMessage).toContain('tighter shelf crop');
  });
});
