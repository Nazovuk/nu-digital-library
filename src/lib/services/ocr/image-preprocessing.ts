/**
 * Canvas Image Preprocessing Utility for OCR — NU Digital Library
 * Preprocesses cover images locally (scaling to max 1600px, EXIF normalization, contrast/grayscale)
 */

export type PreprocessOptions = {
  maxDimension?: number;
  enhanceContrast?: boolean;
  toGrayscale?: boolean;
};

export type PreprocessResult = {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
};

export async function preprocessCoverImage(
  source: File | Blob,
  options: PreprocessOptions = {}
): Promise<PreprocessResult> {
  const maxDim = options.maxDimension || 1600;

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(source);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let width = img.width;
      let height = img.height;

      // Scale down if larger than maxDimension
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context not available'));
        return;
      }

      // Draw scaled image
      ctx.drawImage(img, 0, 0, width, height);

      // Contrast enhancement or Grayscale if requested
      if (options.enhanceContrast || options.toGrayscale) {
        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
          let r = data[i];
          let g = data[i + 1];
          let b = data[i + 2];

          if (options.toGrayscale) {
            // Grayscale luminance conversion
            const gray = 0.299 * r + 0.587 * g + 0.114 * b;
            r = gray;
            g = gray;
            b = gray;
          }

          if (options.enhanceContrast) {
            // Simple linear contrast stretch
            const contrast = 1.2;
            const factor = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
            r = factor * (r - 128) + 128;
            g = factor * (g - 128) + 128;
            b = factor * (b - 128) + 128;
          }

          data[i] = Math.min(255, Math.max(0, r));
          data[i + 1] = Math.min(255, Math.max(0, g));
          data[i + 2] = Math.min(255, Math.max(0, b));
        }

        ctx.putImageData(imageData, 0, 0);
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Canvas blob generation failed'));
            return;
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
          resolve({ blob, dataUrl, width, height });
        },
        'image/jpeg',
        0.9
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image for preprocessing'));
    };

    img.src = objectUrl;
  });
}
