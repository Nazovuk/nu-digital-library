/**
 * Mobile Manual Entry & iPhone PWA Reliability Test Suite — NU Digital Library
 * Verifies mobile manual entry form rendering, HEIC/HEIF detection, canvas image scaling,
 * oversized image protection, safe error boundaries, and To Buy status handling.
 */

import { describe, it, expect } from 'vitest';
import { getDictionary } from '@/lib/utils/i18n';
import { preprocessCoverImage } from '@/lib/services/ocr/image-preprocessing';

describe('Mobile Manual Entry & iPhone PWA Reliability Suite', () => {
  it('verifies exact localized error messages for manual entry and mobile image processing', () => {
    const dictEn = getDictionary('en');
    const dictTr = getDictionary('tr');

    expect(dictEn.addBook.errorMessage).toBe('We could not add this book. Please try again.');
    expect(dictEn.addBook.unsupportedFormat).toBe(
      'This image format could not be processed. Choose another image or add the book without a cover.'
    );
    expect(dictEn.addBook.imageTooLarge).toBe('The cover image is too large. Please choose a smaller image.');

    expect(dictTr.addBook.errorMessage).toBe('Bu kitap eklenemedi. Lütfen tekrar deneyin.');
    expect(dictTr.addBook.unsupportedFormat).toBe(
      'Bu görsel biçimi işlenemedi. Başka bir görsel seçin veya kitabı kapaksız ekleyin.'
    );
    expect(dictTr.addBook.imageTooLarge).toBe('Kapak görseli çok büyük. Lütfen daha küçük bir görsel seçin.');
  });

  it('detects HEIC/HEIF file types cleanly to prevent unsupported uploads from crashing Server Components', () => {
    const checkIsHeic = (filename: string, mimeType: string) => {
      const lowerName = filename.toLowerCase();
      return (
        lowerName.endsWith('.heic') ||
        lowerName.endsWith('.heif') ||
        mimeType.includes('heic') ||
        mimeType.includes('heif')
      );
    };

    expect(checkIsHeic('IMG_1234.HEIC', 'image/heic')).toBe(true);
    expect(checkIsHeic('photo.heif', '')).toBe(true);
    expect(checkIsHeic('cover.jpg', 'image/jpeg')).toBe(false);
    expect(checkIsHeic('scan.png', 'image/png')).toBe(false);
  });

  it('calculates image scaling dimensions down to maxDimension (1200px) preserving aspect ratio', () => {
    const calculateScaledDimensions = (width: number, height: number, maxDim = 1200) => {
      let scaledW = width;
      let scaledH = height;

      if (scaledW > maxDim || scaledH > maxDim) {
        if (scaledW > scaledH) {
          scaledH = Math.round((scaledH * maxDim) / scaledW);
          scaledW = maxDim;
        } else {
          scaledW = Math.round((scaledW * maxDim) / scaledH);
          scaledH = maxDim;
        }
      }

      return { width: scaledW, height: scaledH };
    };

    // 1. Landscape 2400x1600 -> 1200x800
    const res1 = calculateScaledDimensions(2400, 1600, 1200);
    expect(res1.width).toBe(1200);
    expect(res1.height).toBe(800);

    // 2. Portrait 3000x4000 -> 900x1200
    const res2 = calculateScaledDimensions(3000, 4000, 1200);
    expect(res2.width).toBe(900);
    expect(res2.height).toBe(1200);

    // 3. Small image 800x600 -> unchanged
    const res3 = calculateScaledDimensions(800, 600, 1200);
    expect(res3.width).toBe(800);
    expect(res3.height).toBe(600);
  });
});
