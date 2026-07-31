import { describe, it, expect } from 'vitest';
import {
  normalizedToSourceBox,
  sourceToNormalizedBox,
  sourceToDisplayBox,
  displayToSourceBox,
  clampNormalizedBox,
  validateRoundTripPrecision,
} from '@/lib/services/bookshelf/coordinates';

describe('Canonical Coordinate System Helpers', () => {
  const sourceDimensions = { width: 1600, height: 1000 };
  const displayDimensions = { width: 400, height: 250 };

  it('converts normalized box to source pixel box accurately', () => {
    const normalized = { x: 0.1, y: 0.2, width: 0.5, height: 0.7 };
    const source = normalizedToSourceBox(normalized, sourceDimensions);

    expect(source.x).toBe(160);
    expect(source.y).toBe(200);
    expect(source.width).toBe(800);
    expect(source.height).toBe(700);
  });

  it('converts source pixel box to normalized box accurately', () => {
    const source = { x: 160, y: 200, width: 800, height: 700 };
    const normalized = sourceToNormalizedBox(source, sourceDimensions);

    expect(normalized.x).toBeCloseTo(0.1);
    expect(normalized.y).toBeCloseTo(0.2);
    expect(normalized.width).toBeCloseTo(0.5);
    expect(normalized.height).toBeCloseTo(0.7);
  });

  it('converts source box to display CSS box accurately', () => {
    const source = { x: 160, y: 200, width: 800, height: 700 };
    const display = sourceToDisplayBox(source, sourceDimensions, displayDimensions);

    expect(display.x).toBe(40);
    expect(display.y).toBe(50);
    expect(display.width).toBe(200);
    expect(display.height).toBe(175);
  });

  it('converts display CSS box to source box accurately', () => {
    const display = { x: 40, y: 50, width: 200, height: 175 };
    const source = displayToSourceBox(display, sourceDimensions, displayDimensions);

    expect(source.x).toBe(160);
    expect(source.y).toBe(200);
    expect(source.width).toBe(800);
    expect(source.height).toBe(700);
  });

  it('clamps invalid/out-of-bounds normalized boxes', () => {
    const invalid = { x: -0.5, y: 1.5, width: 2.0, height: -0.2 };
    const clamped = clampNormalizedBox(invalid);

    expect(clamped.x).toBe(0);
    expect(clamped.y).toBe(1);
    expect(clamped.width).toBe(1.0);
    expect(clamped.height).toBeGreaterThanOrEqual(0.01);
  });

  it('verifies round-trip precision within pixel tolerance', () => {
    const originalNormalized = { x: 0.1234, y: 0.5678, width: 0.2345, height: 0.4321 };
    const result = validateRoundTripPrecision(originalNormalized, sourceDimensions);

    expect(result.isWithinTolerance).toBe(true);
    expect(result.precisionErrorPct).toBeLessThan(0.1); // Under 0.1%
  });
});
