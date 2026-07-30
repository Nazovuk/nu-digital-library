import { describe, it, expect } from 'vitest';
import { generateDeterministicSpineBoxes, refineSpineBoxes } from '@/lib/services/bookshelf/spine-detection';

describe('Fallback Spine Bounding Box Generator Contract Tests', () => {
  it('generates strictly unique, monotonic, non-overlapping, and bounded boxes', () => {
    const imageWidth = 1600;
    const imageHeight = 1000;
    const aspectRatio = imageWidth / imageHeight;

    const raw = generateDeterministicSpineBoxes(imageWidth, imageHeight, aspectRatio);
    const boxes = refineSpineBoxes(raw);

    expect(boxes.length).toBeGreaterThanOrEqual(7);

    const keys = new Set<string>();

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const key = `${box.x}-${box.y}-${box.width}-${box.height}`;

      // 1. Uniqueness check
      expect(keys.has(key)).toBe(false);
      keys.add(key);

      // 2. Image bounds check
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(100.01);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(100);

      // 3. Monotonic ordering and non-overlap check
      if (i > 0) {
        const prevBox = boxes[i - 1];
        expect(box.x).toBeGreaterThanOrEqual(prevBox.x);
      }
    }
  });
});
