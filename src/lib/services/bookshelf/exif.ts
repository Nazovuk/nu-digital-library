/**
 * EXIF Orientation Parser & Single Canonical Image Normalizer — NU Digital Library
 * Resolves EXIF orientation natively using createImageBitmap or single-pass canvas
 * so modern browsers (Safari / WebKit / Chromium) never double-rotate images.
 */

export interface ExifNormalizedImage {
  exifOrientation: number;
  uprightWidth: number;
  uprightHeight: number;
  uprightDataUrl: string;
}

/**
 * Extracts EXIF orientation tag (1..8) from a JPEG ArrayBuffer for audit logging.
 */
export function parseExifOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 2 || view.getUint16(0, false) !== 0xffd8) {
    return 1; // Not a JPEG
  }

  let offset = 2;
  const length = view.byteLength;

  while (offset < length) {
    if (view.getUint8(offset) !== 0xff) return 1;

    const marker = view.getUint8(offset + 1);
    if (marker === 0xda || marker === 0xd9) break;

    const sectionLength = view.getUint16(offset + 2, false);
    if (marker === 0xe1) {
      if (
        offset + 8 + 6 <= length &&
        view.getUint32(offset + 4, false) === 0x45786966 && // "Exif"
        view.getUint16(offset + 8, false) === 0x0000
      ) {
        const tiffOffset = offset + 10;
        const littleEndian = view.getUint16(tiffOffset, false) === 0x4949;

        const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);
        if (firstIfdOffset < 8) return 1;

        let dirOffset = tiffOffset + firstIfdOffset;
        if (dirOffset + 2 > length) return 1;

        const entries = view.getUint16(dirOffset, littleEndian);
        dirOffset += 2;

        for (let i = 0; i < entries; i++) {
          if (dirOffset + 12 > length) break;
          const tag = view.getUint16(dirOffset, littleEndian);
          if (tag === 0x0112) {
            const orientation = view.getUint16(dirOffset + 8, littleEndian);
            if (orientation >= 1 && orientation <= 8) {
              return orientation;
            }
          }
          dirOffset += 12;
        }
      }
    }
    offset += 2 + sectionLength;
  }

  return 1;
}

/**
 * Normalizes an input image (File, Blob, or Data URL) into a single canonical upright bitmap.
 * Uses createImageBitmap({ imageOrientation: 'from-image' }) when available to avoid double-rotation on Safari/WebKit.
 */
export async function normalizeImageExif(
  input: Blob | File | string
): Promise<ExifNormalizedImage> {
  let blob: Blob;
  if (typeof input === 'string') {
    const res = await fetch(input);
    blob = await res.blob();
  } else {
    blob = input;
  }

  const arrayBuffer = await blob.arrayBuffer();
  const orientation = parseExifOrientation(arrayBuffer);

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    // Node environment fallback
    return {
      exifOrientation: orientation,
      uprightWidth: 1200,
      uprightHeight: 1600,
      uprightDataUrl: typeof input === 'string' ? input : '',
    };
  }

  // 1. Try createImageBitmap with imageOrientation: 'from-image' (Modern WebKit & Chromium standard)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const uprightDataUrl = canvas.toDataURL('image/jpeg', 0.92);

        bitmap.close();
        canvas.width = 0;
        canvas.height = 0;

        return {
          exifOrientation: orientation,
          uprightWidth: bitmap.width,
          uprightHeight: bitmap.height,
          uprightDataUrl,
        };
      }
    } catch {
      // Fallback to Image element if createImageBitmap options fail
    }
  }

  // 2. Fallback using Image element with auto-orientation detection
  return new Promise((resolve, reject) => {
    const blobUrl = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(blobUrl);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      // Check if browser already auto-oriented the Image
      const isAlreadyUpright =
        orientation === 6 || orientation === 8
          ? img.naturalWidth < img.naturalHeight
          : true;

      let uprightW = img.naturalWidth;
      let uprightH = img.naturalHeight;

      if (!isAlreadyUpright && (orientation === 6 || orientation === 8)) {
        uprightW = img.naturalHeight;
        uprightH = img.naturalWidth;
      }

      canvas.width = uprightW;
      canvas.height = uprightH;

      if (ctx) {
        if (!isAlreadyUpright) {
          ctx.save();
          if (orientation === 6) {
            ctx.translate(uprightW, 0);
            ctx.rotate(Math.PI / 2);
          } else if (orientation === 8) {
            ctx.translate(0, uprightH);
            ctx.rotate(-Math.PI / 2);
          } else if (orientation === 3) {
            ctx.translate(uprightW, uprightH);
            ctx.rotate(Math.PI);
          }
          ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight);
          ctx.restore();
        } else {
          ctx.drawImage(img, 0, 0, uprightW, uprightH);
        }
      }

      const uprightDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;

      resolve({
        exifOrientation: orientation,
        uprightWidth: uprightW,
        uprightHeight: uprightH,
        uprightDataUrl,
      });
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(blobUrl);
      reject(err);
    };

    img.src = blobUrl;
  });
}

/**
 * Manually rotates a canonical image Data URL 90° CW or 90° CCW, returning new Data URL and swapped dimensions.
 */
export async function rotateCanonicalImage(
  dataUrl: string,
  direction: 'cw' | 'ccw'
): Promise<{ uprightDataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;

      const canvas = document.createElement('canvas');
      // Swapped dimensions for 90° rotation
      canvas.width = srcH;
      canvas.height = srcW;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        if (direction === 'cw') {
          ctx.translate(srcH, 0);
          ctx.rotate(Math.PI / 2);
        } else {
          ctx.translate(0, srcW);
          ctx.rotate(-Math.PI / 2);
        }
        ctx.drawImage(img, 0, 0, srcW, srcH);
        ctx.restore();
      }

      const rotatedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;

      resolve({
        uprightDataUrl: rotatedDataUrl,
        width: srcH,
        height: srcW,
      });
    };

    img.onerror = reject;
    img.src = dataUrl;
  });
}
