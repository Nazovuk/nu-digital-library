/**
 * Canonical Coordinate System & Helper Functions — NU Digital Library Bookshelf Scan
 * Enforces one canonical coordinate space for all region data:
 * - NormalizedBox: percentages/fractions 0..1 relative to upright source image
 * - SourceBox: exact pixel coordinates on upright source image
 * - DisplayBox: pixel coordinates on rendered mobile preview element
 * - ProcessingBox: pixel coordinates on offscreen processing canvas
 */

export interface NormalizedBox {
  x: number; // 0..1 fraction (or 0..100 percentage) of upright width
  y: number; // 0..1 fraction (or 0..100 percentage) of upright height
  width: number; // 0..1 fraction (or 0..100 percentage) of upright width
  height: number; // 0..1 fraction (or 0..100 percentage) of upright height
}

export interface PixelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

/**
 * Converts a normalized box to upright source image pixel coordinates with strict bounds clamping.
 * Gracefully handles both 0..1 fractions and 0..100 percentage scale values to prevent WebKit IndexSizeError/RangeError.
 */
export function normalizedToSourceBox(
  box: NormalizedBox,
  sourceDimensions: Dimensions
): PixelBox {
  if (!sourceDimensions || sourceDimensions.width <= 0 || sourceDimensions.height <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  // Handle both 0..1 fraction and 0..100 percentage boxes safely
  const normX = box.x > 1 ? box.x / 100 : box.x;
  const normY = box.y > 1 ? box.y / 100 : box.y;
  const normW = box.width > 1 ? box.width / 100 : box.width;
  const normH = box.height > 1 ? box.height / 100 : box.height;

  // Clamp normalized fractions strictly within [0, 0.999]
  const clampedX = Math.max(0, Math.min(0.999, Number.isFinite(normX) ? normX : 0));
  const clampedY = Math.max(0, Math.min(0.999, Number.isFinite(normY) ? normY : 0));
  const clampedW = Math.max(0.001, Math.min(1 - clampedX, Number.isFinite(normW) ? normW : 1));
  const clampedH = Math.max(0.001, Math.min(1 - clampedY, Number.isFinite(normH) ? normH : 1));

  const x = Math.max(0, Math.min(sourceDimensions.width - 1, Math.floor(clampedX * sourceDimensions.width)));
  const y = Math.max(0, Math.min(sourceDimensions.height - 1, Math.floor(clampedY * sourceDimensions.height)));

  const width = Math.max(1, Math.min(sourceDimensions.width - x, Math.floor(clampedW * sourceDimensions.width)));
  const height = Math.max(1, Math.min(sourceDimensions.height - y, Math.floor(clampedH * sourceDimensions.height)));

  return { x, y, width, height };
}

/**
 * Converts upright source image pixel coordinates to normalized box [0..1].
 */
export function sourceToNormalizedBox(
  box: PixelBox,
  sourceDimensions: Dimensions
): NormalizedBox {
  if (sourceDimensions.width <= 0 || sourceDimensions.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const x = Math.max(0, Math.min(1, box.x / sourceDimensions.width));
  const y = Math.max(0, Math.min(1, box.y / sourceDimensions.height));
  const width = Math.max(0, Math.min(1 - x, box.width / sourceDimensions.width));
  const height = Math.max(0, Math.min(1 - y, box.height / sourceDimensions.height));

  return { x, y, width, height };
}

/**
 * Converts an upright source image pixel box to mobile preview CSS display coordinates.
 */
export function sourceToDisplayBox(
  sourceBox: PixelBox,
  sourceDimensions: Dimensions,
  displayDimensions: Dimensions
): PixelBox {
  if (sourceDimensions.width <= 0 || sourceDimensions.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const scaleX = displayDimensions.width / sourceDimensions.width;
  const scaleY = displayDimensions.height / sourceDimensions.height;

  const x = Math.round(sourceBox.x * scaleX);
  const y = Math.round(sourceBox.y * scaleY);
  const width = Math.max(1, Math.round(sourceBox.width * scaleX));
  const height = Math.max(1, Math.round(sourceBox.height * scaleY));

  return { x, y, width, height };
}

/**
 * Converts mobile preview CSS display coordinates to upright source image pixel coordinates.
 */
export function displayToSourceBox(
  displayBox: PixelBox,
  sourceDimensions: Dimensions,
  displayDimensions: Dimensions
): PixelBox {
  if (displayDimensions.width <= 0 || displayDimensions.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const scaleX = sourceDimensions.width / displayDimensions.width;
  const scaleY = sourceDimensions.height / displayDimensions.height;

  const x = Math.max(0, Math.min(sourceDimensions.width - 1, Math.round(displayBox.x * scaleX)));
  const y = Math.max(0, Math.min(sourceDimensions.height - 1, Math.round(displayBox.y * scaleY)));
  const width = Math.max(1, Math.min(sourceDimensions.width - x, Math.round(displayBox.width * scaleX)));
  const height = Math.max(1, Math.min(sourceDimensions.height - y, Math.round(displayBox.height * scaleY)));

  return { x, y, width, height };
}

/**
 * Clamps normalized box values strictly within [0..1].
 */
export function clampNormalizedBox(box: NormalizedBox): NormalizedBox {
  const normX = box.x < 0 ? 0 : box.x > 1 ? 1 : box.x;
  const normY = box.y < 0 ? 0 : box.y > 1 ? 1 : box.y;
  const normW = box.width < 0 ? 0.01 : box.width > 1 ? 1 : box.width;
  const normH = box.height < 0 ? 0.01 : box.height > 1 ? 1 : box.height;

  const x = Math.max(0, Math.min(1, normX));
  const y = Math.max(0, Math.min(1, normY));
  const width = Math.max(0.01, Math.min(1 - x, normW));
  const height = Math.max(0.01, Math.min(1 - y, normH));

  return { x, y, width, height };
}

/**
 * Validates round-trip conversion precision between normalized and pixel coordinates.
 */
export function validateRoundTripPrecision(
  normalized: NormalizedBox,
  sourceDimensions: Dimensions
): { isWithinTolerance: boolean; precisionErrorPct: number } {
  const pixelBox = normalizedToSourceBox(normalized, sourceDimensions);
  const backToNorm = sourceToNormalizedBox(pixelBox, sourceDimensions);

  const diffX = Math.abs(normalized.x - backToNorm.x);
  const diffW = Math.abs(normalized.width - backToNorm.width);
  const errorPct = (diffX + diffW) * 100;

  return {
    isWithinTolerance: errorPct < 1.0,
    precisionErrorPct: parseFloat(errorPct.toFixed(3)),
  };
}
