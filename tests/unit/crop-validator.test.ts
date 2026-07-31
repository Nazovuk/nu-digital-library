import { describe, it, expect } from 'vitest';
import { validateCropInvariants, computeCropHash } from '@/lib/services/bookshelf/crop-validator';

describe('Crop Invariant & Content Validation', () => {
  const sourceDimensions = { width: 1600, height: 1000 };
  const shelfRowCrop = { x: 0, y: 15, width: 100, height: 70 };

  it('computes deterministic crop SHA-256 hash', async () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const hash1 = await computeCropHash(dataUrl);
    const hash2 = await computeCropHash(dataUrl);

    expect(hash1).toBeTruthy();
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBeGreaterThanOrEqual(8);
  });

  it('validates a correct crop region within shelf row successfully', () => {
    const normalized = { x: 0.1, y: 0.2, width: 0.1, height: 0.6 };
    const pixelBox = { x: 160, y: 200, width: 160, height: 600 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123', shelfRowCrop);

    expect(res.isValid).toBe(true);
    expect(res.status).toBe('ok');
  });

  it('rejects crop regions extending outside confirmed shelf row bounds', () => {
    const normalized = { x: 0.1, y: 0.02, width: 0.1, height: 0.5 }; // y=2% is outside row y=15%
    const pixelBox = { x: 160, y: 20, width: 160, height: 500 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123', shelfRowCrop);

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('invalid_crop');
    expect(res.error).toContain('outside confirmed bookshelf row');
  });

  it('rejects un-cropped full-height vertical strips', () => {
    const normalized = { x: 0.1, y: 0.0, width: 0.1, height: 0.98 };
    const pixelBox = { x: 160, y: 0, width: 160, height: 980 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123', shelfRowCrop);

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('invalid_crop');
    expect(res.error).toContain('un-cropped full-height vertical strip');
  });

  it('rejects horizontal aspect ratio regions (not vertical book spines)', () => {
    const normalized = { x: 0.1, y: 0.2, width: 0.5, height: 0.1 };
    const pixelBox = { x: 160, y: 200, width: 800, height: 100 }; // 800x100px aspect = 0.125
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123', shelfRowCrop);

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('invalid_crop');
    expect(res.error).toContain('Plausibility error');
  });

  it('rejects crop regions with NaN coordinates', () => {
    const normalized = { x: NaN, y: 0.2, width: 0.1, height: 0.6 };
    const pixelBox = { x: 160, y: 200, width: 160, height: 600 };
    const res = validateCropInvariants(normalized, sourceDimensions, pixelBox, 'valid-hash-123');

    expect(res.isValid).toBe(false);
    expect(res.status).toBe('crop_error');
    expect(res.error).toContain('NaN');
  });
});
