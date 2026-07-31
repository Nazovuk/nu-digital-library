/**
 * Canonical Coordinate System & Helper Functions — NU Digital Library Bookshelf Scan
 * Enforces one canonical coordinate space for all region data:
 * - NormalizedBox: percentages/fractions 0..1 relative to upright source image
 * - SourceBox: exact pixel coordinates on upright source image
 * - DisplayBox: pixel coordinates on rendered mobile preview element
 * - ProcessingBox: pixel coordinates on offscreen processing canvas
 */

export interface NormalizedBox {
  x: number; // 0..1 fraction of upright width
  y: number; // 0..1 fraction of upright height
  width: number; // 0..1 fraction of upright width
  height: number; // 0..1 fraction of upright height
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
 * Converts a normalized box [0..1] to upright source image pixel coordinates.
 */
export function normalizedToSourceBox(
  box: NormalizedBox,
  sourceDimensions: Dimensions
): PixelBox {
  const x = Math.max(0, Math.min(sourceDimensions.width, Math.round(box.x * sourceDimensions.width)));
  const y = Math.max(0, Math.min(sourceDimensions.height, Math.round(box.y * sourceDimensions.height)));
  const width = Math.max(1, Math.min(sourceDimensions.width - x, Math.round(box.width * sourceDimensions.width)));
  const height = Math.max(1, Math.min(sourceDimensions.height - y, Math.round(box.height * sourceDimensions.height)));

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

  const x = Math.max(0, Math.min(sourceDimensions.width, Math.round(displayBox.x * scaleX)));
  const y = Math.max(0, Math.min(sourceDimensions.height, Math.round(displayBox.y * scaleY)));
  const width = Math.max(1, Math.min(sourceDimensions.width - x, Math.round(displayBox.width * scaleX)));
  const height = Math.max(1, Math.min(sourceDimensions.height - y, Math.round(displayBox.height * scaleY)));

  return { x, y, width, height };
}

/**
 * Clamps a normalized box to strict [0..1] range, preventing negative or out-of-bounds regions.
 */
export function clampNormalizedBox(box: NormalizedBox): NormalizedBox {
  const x = Math.max(0, Math.min(1, isNaN(box.x) ? 0 : box.x));
  const y = Math.max(0, Math.min(1, isNaN(box.y) ? 0 : box.y));
  const width = Math.max(0.01, Math.min(1 - x, isNaN(box.width) ? 0.1 : box.width));
  const height = Math.max(0.01, Math.min(1 - y, isNaN(box.height) ? 0.1 : box.height));

  return { x, y, width, height };
}

/**
 * Performs a round-trip precision validation between Normalized -> Source -> Normalized coordinates.
 */
export function validateRoundTripPrecision(
  originalNormalized: NormalizedBox,
  sourceDimensions: Dimensions
): { precisionErrorPct: number; isWithinTolerance: boolean } {
  const sourceBox = normalizedToSourceBox(originalNormalized, sourceDimensions);
  const reNormalized = sourceToNormalizedBox(sourceBox, sourceDimensions);

  const errorX = Math.abs(originalNormalized.x - reNormalized.x);
  const errorY = Math.abs(originalNormalized.y - reNormalized.y);
  const errorW = Math.abs(originalNormalized.width - reNormalized.width);
  const errorH = Math.abs(originalNormalized.height - reNormalized.height);

  const maxError = Math.max(errorX, errorY, errorW, errorH);
  const precisionErrorPct = maxError * 100;

  // Tolerance is 1 pixel relative to source dimensions (e.g. 1/1600 = 0.06%)
  const maxPixelTolerance = 1.5 / Math.min(sourceDimensions.width, sourceDimensions.height);
  const isWithinTolerance = maxError <= maxPixelTolerance;

  return { precisionErrorPct, isWithinTolerance };
}
