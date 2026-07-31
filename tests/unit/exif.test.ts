import { describe, it, expect } from 'vitest';
import { parseExifOrientation } from '@/lib/services/bookshelf/exif';

describe('EXIF Orientation Parser', () => {
  it('returns 1 for non-JPEG buffers', () => {
    const buffer = new Uint8Array([0x00, 0x01, 0x02, 0x03]).buffer;
    expect(parseExifOrientation(buffer)).toBe(1);
  });

  it('parses standard JPEG header without EXIF as orientation 1', () => {
    const buffer = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]).buffer;
    expect(parseExifOrientation(buffer)).toBe(1);
  });

  it('correctly parses EXIF APP1 section with Orientation tag 6 (iPhone portrait)', () => {
    // Construct minimal valid JPEG APP1 EXIF buffer with Orientation = 6
    const bytes = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, // APP1 marker
      0x00, 0x1e, // length = 30
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
      0x49, 0x49, // Little-endian "II"
      0x2a, 0x00, // 42
      0x08, 0x00, 0x00, 0x00, // IFD0 offset = 8
      0x01, 0x00, // 1 entry
      0x12, 0x01, // Tag 0x0112 (Orientation)
      0x03, 0x00, // Type Short
      0x01, 0x00, 0x00, 0x00, // Count = 1
      0x06, 0x00, 0x00, 0x00, // Value = 6
    ]);

    expect(parseExifOrientation(bytes.buffer)).toBe(6);
  });

  it('correctly parses EXIF APP1 section with Orientation tag 8 (iPhone upside-down portrait)', () => {
    const bytes = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe1,
      0x00, 0x1e,
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
      0x49, 0x49,
      0x2a, 0x00,
      0x08, 0x00, 0x00, 0x00,
      0x01, 0x00,
      0x12, 0x01,
      0x03, 0x00,
      0x01, 0x00, 0x00, 0x00,
      0x08, 0x00, 0x00, 0x00, // Value = 8
    ]);

    expect(parseExifOrientation(bytes.buffer)).toBe(8);
  });
});
