import { describe, it, expect } from 'vitest';
import { validateCropInvariants, computeCropHash } from '@/lib/services/bookshelf/crop-validator';

describe('Crop Invariant Validation & SHA-256 Hash', () => {
  const sourceDimensions = { width: 1600, height: 1000 };

  it('computes deterministic crop SHA-256 hash', async () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const hash1 = await computeCropHash(dataUrl);
    const hash2 = await computeCropHash(dataUrl);

    expect(hash1).toBeTruthy();
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBeGreaterThanOrEqual(8);
  });

  it('validates a correct crop region successfully', () => {
    const normalized = { x: 0.1, y: 0.1, width: 0.2, height: 0.8 };
    const pixelBox = { x: 160, y: 100, width: 320, height: 800 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123');

    expect(res.isValid).toBe(true);
    expect(res.status).toBe('ok');
  });

  it('rejects crop regions with NaN coordinates', () => {
    const normalized = { x: NaN, y: 0.1, width: 0.2, height: 0.8 };
    const pixelBox = { x: 160, y: 100, width: 320, height: 800 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123');

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('crop_error');
    expect(res.error).toContain('NaN');
  });

  it('rejects crop regions below minimum pixel dimensions', () => {
    const normalized = { x: 0.1, y: 0.1, width: 0.002, height: 0.01 };
    const pixelBox = { x: 160, y: 100, width: 3, height: 10 }; // 3x10px is too small
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123');

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('crop_error');
    expect(res.error).toContain('minimum OCR threshold');
  });

  it('rejects crops missing evidence hash', () => {
    const normalized = { x: 0.1, y: 0.1, width: 0.2, height: 0.8 };
    const pixelBox = { x: 160, y: 100, width: 320, height: 800 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, '');

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('crop_error');
    expect(res.error).toContain('Missing crop SHA-256');
  });
});
