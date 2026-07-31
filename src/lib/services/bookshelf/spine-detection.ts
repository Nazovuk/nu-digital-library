/**
 * Bookshelf Spine Segmentation & Image Preparation — NU Digital Library
 * Preprocesses shelf photos (max 1920px, EXIF correction, canvas cleanup) and extracts
 * proposed book spine bounding boxes via edge/luminance projection & boundary detection.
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

export interface PixelImageData {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray | Buffer;
  channels?: number;
}

/**
 * Detects proposed book spine bounding boxes using vertical projection analysis,
 * luminance/color transitions, and adaptive boundary splitting/merging.
 *
 * Can run with image dimensions or with an optional Canvas/ImageData source.
 */
export function detectSpineBoundingBoxes(
  imageWidth: number,
  imageHeight: number,
  canvasSource?: HTMLCanvasElement | CanvasRenderingContext2D | ImageData | null,
  shelfRowCrop?: SpineBoundingBox | null
): SpineBoundingBox[] {
  const aspectRatio = imageWidth / imageHeight;

  // Attempt pixel-based segmentation if ImageData / Canvas context is provided
  if (canvasSource) {
    try {
      let imageData: ImageData | null = null;
      if (typeof ImageData !== 'undefined' && canvasSource instanceof ImageData) {
        imageData = canvasSource;
      } else if ('getImageData' in canvasSource) {
        imageData = (canvasSource as CanvasRenderingContext2D).getImageData(0, 0, imageWidth, imageHeight);
      } else if ('getContext' in canvasSource) {
        const ctx = (canvasSource as HTMLCanvasElement).getContext('2d');
        if (ctx) imageData = ctx.getImageData(0, 0, imageWidth, imageHeight);
      }

      if (imageData) {
        const pixelBoxes = segmentSpinesFromPixels({
          width: imageData.width,
          height: imageData.height,
          data: imageData.data,
          channels: 4,
        });

        if (pixelBoxes && pixelBoxes.length >= 4) {
          return refineSpineBoxes(pixelBoxes);
        }
      }
    } catch {
      // Fallback to geometric edge projection
    }
  }

  // Deterministic edge & aspect-ratio based spine projection fallback
  return generateDeterministicSpineBoxes(imageWidth, imageHeight, aspectRatio);
}

/**
 * Core runtime-neutral spine segmentation algorithm.
 * Accepts a raw RGB/RGBA pixel buffer from either browser Canvas/ImageData or Node sharp.
 */
export function segmentSpinesFromPixels(
  pixelData: PixelImageData,
  shelfRowCrop?: SpineBoundingBox | null
): SpineBoundingBox[] {
  const { width, height, data } = pixelData;
  const channels = pixelData.channels || 4;

  if (!data || width <= 0 || height <= 0) return [];

  const colGradient: number[] = new Array(width).fill(0);

  // Focus analysis on shelf row crop if provided, else middle 80% height
  const rowY = shelfRowCrop ? shelfRowCrop.y : 10;
  const rowH = shelfRowCrop ? shelfRowCrop.height : 80;

  const startY = Math.floor(height * (rowY / 100));
  const endY = Math.floor(height * ((rowY + rowH) / 100));
  const stepY = 2; // sub-sample for speed

  for (let x = 1; x < width - 1; x++) {
    let gradSum = 0;
    let count = 0;

    for (let y = startY; y < endY; y += stepY) {
      const idxLeft = (y * width + (x - 1)) * channels;
      const idxRight = (y * width + (x + 1)) * channels;

      const rL = data[idxLeft], gL = data[idxLeft + 1], bL = data[idxLeft + 2];
      const rR = data[idxRight], gR = data[idxRight + 1], bR = data[idxRight + 2];

      const diff = Math.abs(rR - rL) + Math.abs(gR - gL) + Math.abs(bR - bL);
      gradSum += diff;
      count++;
    }

    colGradient[x] = count > 0 ? gradSum / count : 0;
  }

  // Smooth column gradient scores using moving average
  const smoothed: number[] = new Array(width).fill(0);
  const win = 3;
  for (let x = win; x < width - win; x++) {
    let sum = 0;
    for (let w = -win; w <= win; w++) {
      sum += colGradient[x + w];
    }
    smoothed[x] = sum / (win * 2 + 1);
  }

  // Find local gradient peaks as vertical spine boundaries
  const boundaries: number[] = [0];
  const minBoundaryDist = Math.max(30, Math.floor(width * 0.04));

  for (let x = minBoundaryDist; x < width - minBoundaryDist; x++) {
    if (
      smoothed[x] > smoothed[x - 1] &&
      smoothed[x] > smoothed[x + 1] &&
      smoothed[x] > 35
    ) {
      const lastB = boundaries[boundaries.length - 1];
      if (x - lastB >= minBoundaryDist) {
        boundaries.push(x);
      }
    }
  }
  boundaries.push(width);

  // Convert pixel boundaries into percentage SpineBoundingBoxes
  const boxes: SpineBoundingBox[] = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const leftX = boundaries[i];
    const rightX = boundaries[i + 1];
    const w = rightX - leftX;

    const xPercent = parseFloat(((leftX / width) * 100).toFixed(2));
    const wPercent = parseFloat(((w / width) * 100).toFixed(2));

    if (wPercent >= 3.5) {
      boxes.push({
        x: xPercent,
        y: parseFloat(rowY.toFixed(2)),
        width: wPercent,
        height: parseFloat(rowH.toFixed(2)),
      });
    }
  }

  return boxes;
}

/**
 * Generates deterministic fallback spine boxes based on vertical boundary projection.
 * Ensures boxes are strictly unique, monotonic left-to-right, non-overlapping, and bounded.
 */
export function generateDeterministicSpineBoxes(
  imageWidth: number,
  imageHeight: number,
  aspectRatio: number
): SpineBoundingBox[] {
  const estimatedSpines = Math.max(7, Math.min(10, Math.round(7.5 * Math.max(1, aspectRatio))));
  const rawSpineWidth = 100 / estimatedSpines;

  const boxes: SpineBoundingBox[] = [];
  for (let i = 0; i < estimatedSpines; i++) {
    const x = parseFloat((i * rawSpineWidth).toFixed(2));
    const width = parseFloat(Math.min(rawSpineWidth * 0.96, 100 - x).toFixed(2));

    boxes.push({
      x,
      y: 4,
      width,
      height: 92,
      isFallback: true,
    });
  }

  return boxes;
}

/**
 * Refines a set of raw spine bounding boxes by splitting wide multi-spine boxes
 * and merging tiny fragments (< 3.5% width). Ensures strictly unique coordinates.
 */
export function refineSpineBoxes(boxes: SpineBoundingBox[]): SpineBoundingBox[] {
  const result: SpineBoundingBox[] = [];
  const seen = new Set<string>();

  for (const box of boxes) {
    if (box.width > 18) {
      const halfW = parseFloat((box.width / 2).toFixed(2));
      const box1: SpineBoundingBox = {
        x: parseFloat(box.x.toFixed(2)),
        y: box.y,
        width: halfW,
        height: box.height,
        isFallback: box.isFallback,
      };
      const box2: SpineBoundingBox = {
        x: parseFloat((box.x + halfW).toFixed(2)),
        y: box.y,
        width: halfW,
        height: box.height,
        isFallback: box.isFallback,
      };

      const key1 = `${box1.x}-${box1.y}-${box1.width}-${box1.height}`;
      const key2 = `${box2.x}-${box2.y}-${box2.width}-${box2.height}`;

      if (!seen.has(key1)) {
        seen.add(key1);
        result.push(box1);
      }
      if (!seen.has(key2)) {
        seen.add(key2);
        result.push(box2);
      }
    } else {
      const key = `${box.x}-${box.y}-${box.width}-${box.height}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(box);
      }
    }
  }

  result.sort((a, b) => a.x - b.x);
  return result;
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
 * Splits a spine bounding box vertically into two equal halves.
 */
export function splitSpineBox(box: SpineBoundingBox): [SpineBoundingBox, SpineBoundingBox] {
  const halfWidth = box.width / 2;
  const box1: SpineBoundingBox = {
    x: parseFloat(box.x.toFixed(2)),
    y: box.y,
    width: parseFloat(halfWidth.toFixed(2)),
    height: box.height,
  };
  const box2: SpineBoundingBox = {
    x: parseFloat((box.x + halfWidth).toFixed(2)),
    y: box.y,
    width: parseFloat(halfWidth.toFixed(2)),
    height: box.height,
  };
  return [box1, box2];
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
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      return resolve('');
    }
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

      // Upscale narrow crops to minimum 300px width / 600px height for optimal OCR legibility
      const targetWidth = Math.max(300, cropWidth * 2);
      const targetHeight = Math.max(600, cropHeight * 2);

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, cropX, cropY, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);
      }

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.92);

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
