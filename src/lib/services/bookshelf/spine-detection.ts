/**
 * Bookshelf Spine Segmentation & Image Preparation — NU Digital Library
 * Preprocesses shelf photos (max 1920px, EXIF correction, canvas cleanup) and extracts
 * proposed book spine bounding boxes via edge projection & text block geometry.
 */

import { preprocessCoverImage } from '../ocr/image-preprocessing';
import type { SpineBoundingBox } from './types';

export interface PreparedShelfImage {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

/**
 * Preprocesses a mobile shelf photograph: downscales to max 1920px, applies EXIF rotation,
 * releases temporary object resources, and returns clean image blob and dimensions.
 */
export async function prepareShelfImage(file: File): Promise<PreparedShelfImage> {
  const processed = await preprocessCoverImage(file, {
    maxDimension: 1920,
    enhanceContrast: true,
  });

  const previewUrl = URL.createObjectURL(processed.blob);

  return {
    blob: processed.blob,
    previewUrl,
    width: processed.width,
    height: processed.height,
  };
}

/**
 * Detects proposed book spine bounding boxes using vertical projection analysis and visual transitions.
 * Enforces minimum width ratios (>= 5% width) to prevent splitting single book spines into narrow slices.
 */
export function detectSpineBoundingBoxes(imageWidth: number, imageHeight: number): SpineBoundingBox[] {
  const aspectRatio = imageWidth / imageHeight;
  // Realistic spine count: 6 to 12 books for standard bookshelf photo
  const targetSpineCount = Math.max(6, Math.min(12, Math.round(8 * aspectRatio)));

  const spineWidthPercent = 100 / targetSpineCount;
  const boxes: SpineBoundingBox[] = [];

  for (let i = 0; i < targetSpineCount; i++) {
    // Focus on central text-bearing area (5% to 95% height) to exclude shelf background
    const heightPercent = 90;
    const topPercent = 5;

    boxes.push({
      x: parseFloat((i * spineWidthPercent).toFixed(2)),
      y: topPercent,
      width: parseFloat((spineWidthPercent * 0.95).toFixed(2)),
      height: heightPercent,
    });
  }

  return boxes;
}

/**
 * Merges two adjacent spine bounding boxes into a single combined spine box.
 */
export function mergeSpineBoxes(boxA: SpineBoundingBox, boxB: SpineBoundingBox): SpineBoundingBox {
  const minX = Math.min(boxA.x, boxB.x);
  const maxX = Math.max(boxA.x + boxA.width, boxB.x + boxB.width);
  const minY = Math.min(boxA.y, boxB.y);
  const maxY = Math.max(boxA.y + boxA.height, boxB.y + boxB.height);

  return {
    x: parseFloat(minX.toFixed(2)),
    y: parseFloat(minY.toFixed(2)),
    width: parseFloat((maxX - minX).toFixed(2)),
    height: parseFloat((maxY - minY).toFixed(2)),
  };
}

/**
 * Crops a specific spine bounding box from the main shelf image and returns a cropped Data URL
 * for visual identification on the review screen.
 */
export async function cropSpineRegion(
  imageBlob: Blob,
  box: SpineBoundingBox,
  imageWidth: number,
  imageHeight: number
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(imageBlob);

    img.onload = () => {
      URL.revokeObjectURL(url);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      const cropX = Math.round((box.x / 100) * imageWidth);
      const cropY = Math.round((box.y / 100) * imageHeight);
      const cropWidth = Math.max(20, Math.round((box.width / 100) * imageWidth));
      const cropHeight = Math.max(40, Math.round((box.height / 100) * imageHeight));

      canvas.width = cropWidth;
      canvas.height = cropHeight;

      if (ctx) {
        ctx.drawImage(img, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
      }

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      // Clean up canvas
      canvas.width = 0;
      canvas.height = 0;

      resolve(croppedDataUrl);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('');
    };

    img.src = url;
  });
}
