/**
 * Decoded Barcode & QR Code Interpretation Engine — NU Digital Library
 * Handles multi-format decoding (EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF, QR Code, Data Matrix, Codabar, PDF417, Aztec),
 * parses ISBNs, QR URLs, QR text, consumer GTINs, and filters out EAN-5 price supplements.
 */

import { normalizeIsbn, convertIsbn13To10 } from './isbn';

export type DecodedBookCode =
  | {
      kind: 'isbn';
      rawValue: string;
      isbn13: string;
      isbn10?: string | null;
      sourceFormat?: string;
      symbology?: string;
    }
  | {
      kind: 'amazon_url';
      rawValue: string;
      asin: string | null;
      isbn13: string | null;
      sourceFormat: 'qr_code' | string;
      symbology?: string;
    }
  | {
      kind: 'book_url';
      rawValue: string;
      isbn13: string | null;
      sourceFormat: 'qr_code' | string;
      symbology?: string;
    }
  | {
      kind: 'url';
      rawValue: string;
      url: string;
      extractedIsbn?: string | null;
      symbology?: string;
      sourceFormat?: string;
    }
  | {
      kind: 'text';
      rawValue: string;
      extractedIsbn?: string | null;
      symbology?: string;
      sourceFormat?: string;
    }
  | {
      kind: 'unsupported_gtin';
      rawValue: string;
      gtin: string;
      sourceFormat?: string;
      symbology?: string;
    }
  | {
      kind: 'unsupported_product_code';
      rawValue: string;
      symbology?: string;
      sourceFormat?: string;
    }
  | {
      kind: 'unknown';
      rawValue: string;
      sourceFormat?: string;
      symbology?: string;
    };

/**
 * Extracts ISBN-10 or ISBN-13 from text, query parameters, or URLs
 */
export function extractIsbnFromText(text: string): string | null {
  if (!text) return null;

  // 1. Direct ISBN normalization check
  const directNorm = normalizeIsbn(text);
  if (directNorm.isValid && directNorm.canonicalIsbn13) {
    return directNorm.canonicalIsbn13;
  }

  // 2. Regex search for 13-digit ISBN (978/979) in text/URL
  const isbn13Match = text.match(/\b(97[89][-\s]?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?\d)\b/g);
  if (isbn13Match) {
    for (const raw of isbn13Match) {
      const norm = normalizeIsbn(raw);
      if (norm.isValid && norm.canonicalIsbn13) {
        return norm.canonicalIsbn13;
      }
    }
  }

  // 3. Regex search for 10-digit ISBN in text/URL
  const isbn10Match = text.match(/\b(\d{9}[\dX])\b/gi);
  if (isbn10Match) {
    for (const raw of isbn10Match) {
      const norm = normalizeIsbn(raw);
      if (norm.isValid && norm.canonicalIsbn13) {
        return norm.canonicalIsbn13;
      }
    }
  }

  return null;
}

/**
 * Extracts ASIN from Amazon URLs (e.g. /dp/B08X123456 or /gp/product/0132350882)
 */
export function extractAmazonAsin(urlText: string): string | null {
  if (!urlText) return null;
  const asinMatch = urlText.match(/(?:dp|gp\/product|ASIN)\/([A-Z0-9]{10})/i);
  return asinMatch ? asinMatch[1].toUpperCase() : null;
}

/**
 * Main barcode / QR interpretation function.
 */
export function parseDecodedBarcode(rawValue: string, sourceFormat = 'EAN_13'): DecodedBookCode {
  if (!rawValue || !rawValue.trim()) {
    return { kind: 'unknown', rawValue: '', sourceFormat, symbology: sourceFormat };
  }

  const clean = rawValue.trim();

  // 1. Ignore standalone 5-digit EAN-5 price supplement barcodes (e.g. 90000, 51999)
  if (/^\d{5}$/.test(clean)) {
    return { kind: 'unknown', rawValue: clean, sourceFormat, symbology: sourceFormat };
  }

  // 2. Direct ISBN Check
  const directIsbn = normalizeIsbn(clean);
  if (directIsbn.isValid && directIsbn.canonicalIsbn13) {
    const isbn10 = convertIsbn13To10(directIsbn.canonicalIsbn13);
    return {
      kind: 'isbn',
      rawValue: clean,
      isbn13: directIsbn.canonicalIsbn13,
      isbn10,
      sourceFormat,
      symbology: sourceFormat,
    };
  }

  // 3. URL / QR Content Parsing
  const isUrl = /^https?:\/\//i.test(clean) || clean.includes('amazon.') || clean.includes('openlibrary.');

  if (isUrl) {
    if (clean.length > 2048) {
      return { kind: 'unknown', rawValue: clean.slice(0, 100) + '...', sourceFormat, symbology: sourceFormat };
    }

    const isAmazon = /amazon\.[a-z.]+/i.test(clean);
    const extractedIsbn = extractIsbnFromText(clean);
    const extractedAsin = extractAmazonAsin(clean);

    if (isAmazon) {
      return {
        kind: 'amazon_url',
        rawValue: clean,
        asin: extractedAsin,
        isbn13: extractedIsbn,
        sourceFormat: 'qr_code',
        symbology: sourceFormat,
      };
    }

    if (extractedIsbn) {
      return {
        kind: 'book_url',
        rawValue: clean,
        isbn13: extractedIsbn,
        sourceFormat: 'qr_code',
        symbology: sourceFormat,
      };
    }
  }

  // 4. Free-form Text / QR Content Parsing
  const extractedIsbnFromText = extractIsbnFromText(clean);
  if (extractedIsbnFromText) {
    return {
      kind: 'text',
      rawValue: clean,
      extractedIsbn: extractedIsbnFromText,
      sourceFormat,
      symbology: sourceFormat,
    };
  }

  // 5. Non-Book GTIN / UPC check (e.g. EAN-13/EAN-8 consumer products starting with non-book prefixes)
  if (/^\d{8,14}$/.test(clean)) {
    return {
      kind: 'unsupported_gtin',
      rawValue: clean,
      gtin: clean,
      sourceFormat,
      symbology: sourceFormat,
    };
  }

  return {
    kind: 'unknown',
    rawValue: clean,
    sourceFormat,
    symbology: sourceFormat,
  };
}
