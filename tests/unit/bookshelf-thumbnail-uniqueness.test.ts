// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { extractHighResCrop } from '@/lib/services/bookshelf/image-pipeline';
import type { SpineBoundingBox } from '@/lib/services/bookshelf/types';

describe('Bookshelf Per-Book Thumbnail Uniqueness Test Suite', () => {
  it('1. proves that distinct bounding boxes produce distinct crop hashes / data URLs', async () => {
    const dummyImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const sourceDimensions = { width: 1000, height: 1000 };

    const box1: SpineBoundingBox = { x: 10, y: 10, width: 15, height: 80 };
    const box2: SpineBoundingBox = { x: 30, y: 10, width: 15, height: 80 };
    const box3: SpineBoundingBox = { x: 50, y: 10, width: 15, height: 80 };

    const crop1 = await extractHighResCrop(dummyImage, sourceDimensions, box1);
    const crop2 = await extractHighResCrop(dummyImage, sourceDimensions, box2);
    const crop3 = await extractHighResCrop(dummyImage, sourceDimensions, box3);

    expect(crop1.cropHash).not.toBe(crop2.cropHash);
    expect(crop2.cropHash).not.toBe(crop3.cropHash);
    expect(crop1.cropHash).not.toBe(crop3.cropHash);

    expect(crop1.validation.isValid).toBe(true);
    expect(crop2.validation.isValid).toBe(true);
    expect(crop3.validation.isValid).toBe(true);
  });
});
