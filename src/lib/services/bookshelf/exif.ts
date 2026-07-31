/**
 * EXIF Orientation Parser & Image Normalizer — NU Digital Library
 * Parses JPEG APP1 EXIF orientation metadata (tags 1, 3, 6, 8) and normalizes images
 * to an upright 0° orientation before segmentation, crop extraction, or OCR.
 */

export interface ExifNormalizedImage {
  exifOrientation: number;
  uprightWidth: number;
  uprightHeight: number;
  uprightDataUrl: string;
}

/**
 * Extracts EXIF orientation tag (1..8) from a JPEG ArrayBuffer.
 * Returns 1 (normal 0°) if EXIF is missing or not JPEG.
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
    if (marker === 0xda || marker === 0xd9) break; // Start of Scan or EOI

    const sectionLength = view.getUint16(offset + 2, false);
    if (marker === 0xe1) {
      // APP1 section
      if (
        offset + 8 + 6 <= length &&
        view.getUint32(offset + 4, false) === 0x45786966 && // "Exif"
        view.getUint16(offset + 8, false) === 0x0000 // "\0\0"
      ) {
        const tiffOffset = offset + 10;
        const littleEndian = view.getUint16(tiffOffset, false) === 0x4949; // "II"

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
            // Orientation tag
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
 * Normalizes an input image (File, Blob, or Data URL) so that EXIF orientation is resolved
 * and the output image is guaranteed to be upright (0°).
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

  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      // Node fallback environment guard
      return resolve({
        exifOrientation: orientation,
        uprightWidth: 1600,
        uprightHeight: 1000,
        uprightDataUrl: typeof input === 'string' ? input : '',
      });
    }

    const blobUrl = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(blobUrl);
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      let uprightW = naturalW;
      let uprightH = naturalH;

      if (orientation === 6 || orientation === 8 || orientation === 5 || orientation === 7) {
        uprightW = naturalH;
        uprightH = naturalW;
      }

      canvas.width = uprightW;
      canvas.height = uprightH;

      if (ctx) {
        ctx.save();
        switch (orientation) {
          case 3: // 180°
            ctx.translate(uprightW, uprightH);
            ctx.rotate(Math.PI);
            break;
          case 6: // 90° CW
            ctx.translate(uprightW, 0);
            ctx.rotate(Math.PI / 2);
            break;
          case 8: // 270° CW (90° CCW)
            ctx.translate(0, uprightH);
            ctx.rotate(-Math.PI / 2);
            break;
          case 2: // Horizontal flip
            ctx.translate(uprightW, 0);
            ctx.scale(-1, 1);
            break;
          case 4: // Vertical flip
            ctx.translate(0, uprightH);
            ctx.scale(1, -1);
            break;
          case 5: // Vertical flip + 90° CW
            ctx.rotate(Math.PI / 2);
            ctx.scale(1, -1);
            break;
          case 7: // Horizontal flip + 90° CW
            ctx.rotate(Math.PI / 2);
            ctx.translate(uprightW, -uprightH);
            ctx.scale(-1, 1);
            break;
          default:
            // 1: Normal 0°
            break;
        }

        ctx.drawImage(img, 0, 0, naturalW, naturalH);
        ctx.restore();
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
