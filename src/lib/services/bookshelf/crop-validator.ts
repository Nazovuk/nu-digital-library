/**
 * Crop Invariants & Diagnostic Hash Validator — NU Digital Library
 * Validates crop parameters before sending image blobs to WebAssembly Tesseract OCR.
 * Prevents invalid, negative, NaN, or pixelated thumbnail crops from causing unreadable garbage output.
 */

import type { NormalizedBox, PixelBox, Dimensions } from './coordinates';

export interface CropValidationResult {
  isValid: boolean;
  status: 'ok' | 'crop_error';
  error?: string;
  cropHash?: string;
}

/**
 * Computes SHA-256 hash of a Data URL or raw pixel buffer.
 */
export async function computeCropHash(input: string | Uint8ClampedArray | ArrayBuffer): Promise<string> {
  let buffer: ArrayBuffer;

  if (typeof input === 'string') {
    // Extract base64 or string bytes
    const base64Data = input.includes(',') ? input.split(',')[1] : input;
    if (typeof atob === 'function') {
      const binary = atob(base64Data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      buffer = bytes.buffer;
    } else {
      buffer = Buffer.from(base64Data, 'base64').buffer;
    }
  } else if (input instanceof Uint8ClampedArray) {
    buffer = input.buffer as ArrayBuffer;
  } else {
    buffer = input;
  }

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    // Fallback simple hash for non-crypto environments
    let hash = 0;
    const view = new Uint8Array(buffer);
    for (let i = 0; i < Math.min(1000, view.length); i++) {
      hash = (hash << 5) - hash + view[i];
      hash |= 0;
    }
    return `hash-${Math.abs(hash).toString(16)}-${view.length}`;
  }
}

/**
 * Asserts strict crop invariants before submitting to OCR.
 */
export function validateCropInvariants(
  normalizedBox: NormalizedBox,
  sourceDimensions: Dimensions,
  cropPixelBox: PixelBox,
  cropHash?: string
): CropValidationResult {
  // 1. Check for NaN or Infinity
  if (
    isNaN(normalizedBox.x) ||
    isNaN(normalizedBox.y) ||
    isNaN(normalizedBox.width) ||
    isNaN(normalizedBox.height) ||
    !isFinite(cropPixelBox.x) ||
    !isFinite(cropPixelBox.y) ||
    !isFinite(cropPixelBox.width) ||
    !isFinite(cropPixelBox.height)
  ) {
    return {
      isValid: false,
      status: 'crop_error',
      error: 'NaN or infinite coordinate value detected in region bounding box',
    };
  }

  // 2. Check source dimensions
  if (sourceDimensions.width <= 0 || sourceDimensions.height <= 0) {
    return {
      isValid: false,
      status: 'crop_error',
      error: `Invalid source image dimensions: ${sourceDimensions.width}x${sourceDimensions.height}`,
    };
  }

  // 3. Check bounds [0..sourceDimensions]
  if (
    cropPixelBox.x < 0 ||
    cropPixelBox.y < 0 ||
    cropPixelBox.x >= sourceDimensions.width ||
    cropPixelBox.y >= sourceDimensions.height
  ) {
    return {
      isValid: false,
      status: 'crop_error',
      error: `Crop origin (${cropPixelBox.x}, ${cropPixelBox.y}) lies outside source bounds (${sourceDimensions.width}x${sourceDimensions.height})`,
    };
  }

  // 4. Check minimum pixel width and height
  const MIN_CROP_WIDTH_PX = 10;
  const MIN_CROP_HEIGHT_PX = 40;

  if (cropPixelBox.width < MIN_CROP_WIDTH_PX || cropPixelBox.height < MIN_CROP_HEIGHT_PX) {
    return {
      isValid: false,
      status: 'crop_error',
      error: `Crop dimensions (${cropPixelBox.width}x${cropPixelBox.height}px) below minimum OCR threshold (${MIN_CROP_WIDTH_PX}x${MIN_CROP_HEIGHT_PX}px)`,
    };
  }

  // 5. Check hash existence
  if (!cropHash || cropHash.length === 0) {
    return {
      isValid: false,
      status: 'crop_error',
      error: 'Missing crop SHA-256 evidence hash',
    };
  }

  return {
    isValid: true,
    status: 'ok',
    cropHash,
  };
}
