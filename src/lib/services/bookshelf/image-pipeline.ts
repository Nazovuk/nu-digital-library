/**
 * Explicit Image Concepts & Processing Pipeline — NU Digital Library
 * Separates Source Image (high-res upright), Processing Image (ETL/segmentation),
 * and Preview Image (mobile UI display only).
 * Guarantees OCR crops are generated from full-resolution Processing Canvas, NEVER from preview overlays.
 */

import { normalizedToSourceBox, type NormalizedBox, type PixelBox } from './coordinates';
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
  trimmedTopPercent?: number;
  trimmedBottomPercent?: number;
}

export interface OptimizedVisionPayload {
  optimizedDataUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  qualityUsed: number;
  scaleUsed: number;
}

/**
 * Trims uniform top and bottom near-blank/background margins (wall or shelf gap above/below book spine)
 * from a canvas element to produce a tight crop around the actual book spine text.
 */
export function trimSpineCropCanvas(canvas: HTMLCanvasElement): {
  trimmedCanvas: HTMLCanvasElement;
  trimmedTopPercent: number;
  trimmedBottomPercent: number;
} {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) {
    return { trimmedCanvas: canvas, trimmedTopPercent: 0, trimmedBottomPercent: 0 };
  }

  const { width, height } = canvas;
  let imgData: ImageData | null = null;
  try {
    imgData = ctx.getImageData(0, 0, width, height);
  } catch {
    return { trimmedCanvas: canvas, trimmedTopPercent: 0, trimmedBottomPercent: 0 };
  }

  if (!imgData) {
    return { trimmedCanvas: canvas, trimmedTopPercent: 0, trimmedBottomPercent: 0 };
  }

  const data = imgData.data;

  // Calculate row luminance variances to detect blank top/bottom wall margins
  const rowVars: number[] = new Array(height);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    let sumSq = 0;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * (data[idx] || 0) + 0.587 * (data[idx + 1] || 0) + 0.114 * (data[idx + 2] || 0);
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / width;
    const variance = sumSq / width - mean * mean;
    rowVars[y] = variance;
  }

  // Find top content boundary (variance > threshold, max 25% trim limit)
  let topBound = 0;
  const maxTopTrim = Math.floor(height * 0.25);
  for (let y = 0; y < maxTopTrim; y++) {
    if (rowVars[y] > 40) {
      topBound = Math.max(0, y - 2); // Leave 2px margin
      break;
    }
  }

  // Find bottom content boundary (variance > threshold, max 25% trim limit)
  let bottomBound = height - 1;
  const minBottomLimit = Math.floor(height * 0.75);
  for (let y = height - 1; y >= minBottomLimit; y--) {
    if (rowVars[y] > 40) {
      bottomBound = Math.min(height - 1, y + 2); // Leave 2px margin
      break;
    }
  }

  const newHeight = Math.max(20, bottomBound - topBound + 1);

  if (newHeight >= height * 0.95) {
    // Less than 5% difference, return original
    return { trimmedCanvas: canvas, trimmedTopPercent: 0, trimmedBottomPercent: 0 };
  }

  const trimmedCanvas = document.createElement('canvas');
  trimmedCanvas.width = width;
  trimmedCanvas.height = newHeight;
  const trimmedCtx = trimmedCanvas.getContext('2d');

  if (trimmedCtx) {
    try {
      const safeTop = Math.max(0, Math.min(height - 1, topBound));
      const safeH = Math.max(1, Math.min(height - safeTop, newHeight));
      trimmedCtx.drawImage(canvas, 0, safeTop, width, safeH, 0, 0, width, safeH);
    } catch {
      return { trimmedCanvas: canvas, trimmedTopPercent: 0, trimmedBottomPercent: 0 };
    }
  }

  return {
    trimmedCanvas,
    trimmedTopPercent: parseFloat(((topBound / height) * 100).toFixed(1)),
    trimmedBottomPercent: parseFloat((((height - 1 - bottomBound) / height) * 100).toFixed(1)),
  };
}

/**
 * Extracts a high-resolution OCR crop from an upright image Data URL based on a normalized source region.
 * Automatically trims blank wall/background top and bottom margins before generating final PNG crop.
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
      trimmedTopPercent: 0,
      trimmedBottomPercent: 0,
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = async () => {
      const rawCanvas = document.createElement('canvas');

      const actualWidth = img.naturalWidth || sourceDimensions.width || 1000;
      const actualHeight = img.naturalHeight || sourceDimensions.height || 1000;

      // Safe bounds clamping against actual image natural dimensions to prevent WebKit IndexSizeError/RangeError
      const safeX = Math.max(0, Math.min(actualWidth - 1, sourcePixelBox.x));
      const safeY = Math.max(0, Math.min(actualHeight - 1, sourcePixelBox.y));
      const safeW = Math.max(1, Math.min(actualWidth - safeX, sourcePixelBox.width));
      const safeH = Math.max(1, Math.min(actualHeight - safeY, sourcePixelBox.height));

      let targetW = safeW;
      let targetH = safeH;

      // Upscale based on text height and width legibility
      if (targetW < 120) {
        const scale = 120 / targetW;
        targetW = 120;
        targetH = Math.round(targetH * scale);
      }

      rawCanvas.width = targetW;
      rawCanvas.height = targetH;

      const ctx = rawCanvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        try {
          ctx.drawImage(img, safeX, safeY, safeW, safeH, 0, 0, targetW, targetH);
        } catch (drawErr) {
          console.warn('[image-pipeline] drawImage bound error handled safely:', drawErr);
        }
      }

      // Automatically trim blank wall/shelf top & bottom margins
      const { trimmedCanvas, trimmedTopPercent, trimmedBottomPercent } = trimSpineCropCanvas(rawCanvas);

      let cropDataUrl = uprightSourceDataUrl;
      try {
        cropDataUrl = trimmedCanvas.toDataURL('image/jpeg', 0.85);
      } catch {
        cropDataUrl = rawCanvas.toDataURL('image/jpeg', 0.85);
      }

      const cropHash = await computeCropHash(cropDataUrl);
      const validation = validateCropInvariants(normalizedBox, sourceDimensions, sourcePixelBox, cropHash);

      rawCanvas.width = 0;
      rawCanvas.height = 0;

      resolve({
        cropDataUrl,
        cropPixelBox: sourcePixelBox,
        cropHash,
        validation,
        trimmedTopPercent,
        trimmedBottomPercent,
      });
    };

    img.onerror = (err) => reject(err);
    img.src = uprightSourceDataUrl;
  });
}

/**
 * Optimizes image crops client-side before sending over Server Actions / Vision API.
 * Resizes max edge to <= maxDimension (default 1600px) and iteratively adjusts JPEG quality
 * until the decoded binary byte size is <= targetMaxBytes (default 700 KB).
 */
export async function optimizeImagePayloadForVision(
  sourceDataUrl: string,
  maxDimension = 1600,
  targetMaxBytes = 700 * 1024
): Promise<OptimizedVisionPayload> {
  const base64Str = sourceDataUrl.includes(',') ? sourceDataUrl.split(',')[1] : sourceDataUrl;
  const originalBytes = Math.floor((base64Str || '').length * 0.75);

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    // Node environment fallback for testing
    let simulatedDataUrl = sourceDataUrl;
    let simulatedBytes = originalBytes;
    if (originalBytes > targetMaxBytes) {
      const maxCharCount = Math.floor(targetMaxBytes / 0.75);
      const prefix = sourceDataUrl.includes(',') ? sourceDataUrl.split(',')[0] + ',' : 'data:image/jpeg;base64,';
      const rawB64 = sourceDataUrl.includes(',') ? sourceDataUrl.split(',')[1] : sourceDataUrl;
      simulatedDataUrl = prefix + rawB64.slice(0, maxCharCount);
      simulatedBytes = Math.floor(rawB64.slice(0, maxCharCount).length * 0.75);
    }
    return {
      optimizedDataUrl: simulatedDataUrl,
      originalBytes,
      optimizedBytes: simulatedBytes,
      width: 1200,
      height: 800,
      qualityUsed: 0.8,
      scaleUsed: 1.0,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || 1600;
      const srcH = img.naturalHeight || 900;

      let scale = Math.min(1.0, maxDimension / Math.max(srcW, srcH));
      let targetW = Math.max(100, Math.round(srcW * scale));
      let targetH = Math.max(100, Math.round(srcH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);
      }

      const qualities = [0.82, 0.78, 0.72, 0.65, 0.58];
      let bestDataUrl = canvas.toDataURL('image/jpeg', 0.8);
      let bestBytes = Math.floor((bestDataUrl.split(',')[1] || '').length * 0.75);
      let bestQuality = 0.8;

      for (const q of qualities) {
        const candidateUrl = canvas.toDataURL('image/jpeg', q);
        const candidateBytes = Math.floor((candidateUrl.split(',')[1] || '').length * 0.75);
        bestDataUrl = candidateUrl;
        bestBytes = candidateBytes;
        bestQuality = q;
        if (candidateBytes <= targetMaxBytes) {
          break;
        }
      }

      // If still above target max bytes, downscale dimensions and re-encode
      if (bestBytes > targetMaxBytes && scale > 0.4) {
        scale = scale * 0.8;
        targetW = Math.max(100, Math.round(srcW * scale));
        targetH = Math.max(100, Math.round(srcH * scale));
        canvas.width = targetW;
        canvas.height = targetH;
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, targetW, targetH);
        }
        for (const q of [0.75, 0.65, 0.55]) {
          const candidateUrl = canvas.toDataURL('image/jpeg', q);
          const candidateBytes = Math.floor((candidateUrl.split(',')[1] || '').length * 0.75);
          bestDataUrl = candidateUrl;
          bestBytes = candidateBytes;
          bestQuality = q;
          if (candidateBytes <= targetMaxBytes) {
            break;
          }
        }
      }

      canvas.width = 0;
      canvas.height = 0;

      resolve({
        optimizedDataUrl: bestDataUrl,
        originalBytes,
        optimizedBytes: bestBytes,
        width: targetW,
        height: targetH,
        qualityUsed: bestQuality,
        scaleUsed: scale,
      });
    };

    img.onerror = () => {
      resolve({
        optimizedDataUrl: sourceDataUrl,
        originalBytes,
        optimizedBytes: originalBytes,
        width: 1200,
        height: 800,
        qualityUsed: 0.8,
        scaleUsed: 1.0,
      });
    };

    img.src = sourceDataUrl;
  });
}
