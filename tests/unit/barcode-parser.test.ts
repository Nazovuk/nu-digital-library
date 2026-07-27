import { describe, it, expect } from 'vitest';
import { parseDecodedBarcode, extractIsbnFromText, extractAmazonAsin } from '@/lib/services/books/barcode-parser';

describe('Barcode & QR Code Parser Engine', () => {
  it('parses real book ISBN 9798257358173 (Example A)', () => {
    const result = parseDecodedBarcode('9798257358173', 'EAN_13');
    expect(result.kind).toBe('isbn');
    if (result.kind === 'isbn') {
      expect(result.isbn13).toBe('9798257358173');
    }
  });

  it('parses real Yuval Noah Harari ISBN 9780099590088 and hyphenated 978-0-099-59008-8 (Example B)', () => {
    const res1 = parseDecodedBarcode('9780099590088', 'EAN_13');
    expect(res1.kind).toBe('isbn');
    if (res1.kind === 'isbn') {
      expect(res1.isbn13).toBe('9780099590088');
    }

    const res2 = parseDecodedBarcode('978-0-099-59008-8', 'EAN_13');
    expect(res2.kind).toBe('isbn');
    if (res2.kind === 'isbn') {
      expect(res2.isbn13).toBe('9780099590088');
    }
  });

  it('ignores standalone 5-digit EAN-5 price supplement barcodes (e.g. 90000)', () => {
    const res = parseDecodedBarcode('90000', 'EAN_5');
    expect(res.kind).toBe('unknown');
  });

  it('extracts ISBN from Amazon QR URLs', () => {
    const res = parseDecodedBarcode('https://www.amazon.com/dp/9780132350884', 'QR_CODE');
    expect(res.kind).toBe('amazon_url');
    if (res.kind === 'amazon_url') {
      expect(res.isbn13).toBe('9780132350884');
    }
  });

  it('extracts ASIN from Amazon URLs without ISBN', () => {
    const res = parseDecodedBarcode('https://www.amazon.com/dp/B08X123456', 'QR_CODE');
    expect(res.kind).toBe('amazon_url');
    if (res.kind === 'amazon_url') {
      expect(res.asin).toBe('B08X123456');
    }
  });

  it('classifies consumer non-book GTIN/EAN barcodes cleanly', () => {
    const res = parseDecodedBarcode('4006381333931', 'EAN_13');
    expect(res.kind).toBe('unsupported_gtin');
    if (res.kind === 'unsupported_gtin') {
      expect(res.gtin).toBe('4006381333931');
    }
  });
});
