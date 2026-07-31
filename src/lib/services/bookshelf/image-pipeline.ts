/**
 * Explicit Image Concepts & Processing Pipeline — NU Digital Library
 * Separates Source Image (high-res upright), Processing Image (ETL/segmentation),
 * and Preview Image (mobile UI display only).
 * Guarantees OCR crops are generated from full-resolution Processing Canvas, NEVER from preview overlays.
 */

import { normalizedToSourceBox, type NormalizedBox, type Dimensions, type PixelBox } from './coordinates';
import { computeCropHash, validateCropInvariants, type CropValidationResult } from './crop-validator';

export interface SourceImageDimensions {
  width: number;
  height: number;
}

export interface ProcessingImageDimensions {
  width: number;
  height: number;
  scaleFactor: number; // processing / source ratio
}

export interface PreviewDimensions {
  cssWidth: number;
  cssHeight: number;
  devicePixelRatio: number;
}

export interface HighResCropResult {
  cropDataUrl: string;
  cropPixelBox: PixelBox;
  cropHash: string;
  validation: CropValidationResult;
}

/**
 * Extracts a high-resolution OCR crop from an upright image Data URL based on a normalized source region.
 */
export async function extractHighResCrop(
  uprightSourceDataUrl: string,
  sourceDimensions: SourceImageDimensions,
  normalizedBox: NormalizedBox
): Promise<HighResCropResult> {
  const sourcePixelBox = normalizedToSourceBox(normalizedBox, sourceDimensions);

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    // Node environment fallback
    const cropHash = await computeCropHash(uprightSourceDataUrl + JSON.stringify(sourcePixelBox));
    const validation = validateCropInvariants(normalizedBox, sourceDimensions, sourcePixelBox, cropHash);

    return {
      cropDataUrl: uprightSourceDataUrl,
      cropPixelBox: sourcePixelBox,
      cropHash,
      validation,
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement('canvas');

      // Ensure minimum width of 120px for OCR legibility by controlled scaling if needed
      let targetW = sourcePixelBox.width;
      let targetH = sourcePixelBox.height;

      if (targetW < 120) {
        const scale = 120 / targetW;
        targetW = 120;
        targetH = Math.round(targetH * scale);
      }

      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          img,
          sourcePixelBox.x,
          sourcePixelBox.y,
          sourcePixelBox.width,
          sourcePixelBox.height,
          0,
          0,
          targetW,
          targetH
        );
      }

      // Use PNG to prevent JPEG re-compression artifacts on text
      const cropDataUrl = canvas.toDataURL('image/png');
      const cropHash = await computeCropHash(cropDataUrl);
      const validation = validateCropInvariants(normalizedBox, sourceDimensions, sourcePixelBox, cropHash);

      canvas.width = 0;
      canvas.height = 0;

      resolve({
        cropDataUrl,
        cropPixelBox: sourcePixelBox,
        cropHash,
        validation,
      });
    };

    img.onerror = (err) => reject(err);
    img.src = uprightSourceDataUrl;
  });
}
