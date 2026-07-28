# Open-Source & Web Component Audit — NU Digital Library

**Last Updated**: 2026-07-28  
**Audit Purpose**: Precise technical evaluation of open-source libraries, web standard APIs, and client computer-vision components for NU Digital Library Free Baseline.

---

## 1. Pipeline Stage Classification

| Pipeline Stage | Implementation Source | Mechanism | Runtime | Bundle Footprint | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Barcode Decoding (Native)** | Web Standard `BarcodeDetector` API | Native browser GPU-accelerated 1D/2D EAN-13 decoder | Client Browser | 0 KB | **INCLUDED** (Primary fast path) |
| **2. Barcode Decoding (Fallback)** | `@zxing/browser` v0.2.1 (`Apache-2.0`) | Client-side JavaScript 1D EAN-13 pattern matching | Client Browser | 53.4 KB (gzipped) | **INCLUDED** (Primary fallback) |
| **3. Image Preprocessing** | HTML5 Canvas 2D API (`spine-detection.ts`) | Image downscaling (max 1920px), EXIF orientation correction | Client Browser | 0 KB | **INCLUDED** |
| **4. Spine Region Segmentation** | Vertical Edge Projection (`spine-detection.ts`) | Sobel/Sobel-like gradient projection and bounding box clustering | Client Browser | 0 KB | **INCLUDED** |
| **5. Line/Region Extraction & Local OCR** | Multi-Angle Crop Extraction (`spine-ocr.ts`) | 0°, 90° CW, 270° CW orientation rotation & canvas line extraction | Client Browser | 0 KB | **INCLUDED** |
| **6. Full Text Recognition Engine** | `tesseract.js` (`Apache-2.0`) | WebAssembly Tesseract OCR engine + trained data files | Client WASM | ~2 MB WASM + ~4 MB traineddata | **REJECTED FOR CORE** (Heavy mobile cold-start download) |
| **7. Advanced Computer Vision** | OpenCV.js (`Apache-2.0`) | WebAssembly OpenCV build for complex matrix transformations | Client WASM | ~8.5 MB WASM | **REJECTED FOR CORE** (Excessive binary footprint) |
| **8. Candidate Metadata Scoring** | `candidate-matching.ts` | Author/title fuzzy similarity, diacritic normalization, exact ISBN match | Client/Server | Included in app bundle | **INCLUDED** |

---

## 2. Package Licence & Footprint Audit

- **`@zxing/browser`**: Version `0.2.1`, Licence: `Apache-2.0`. Verified via package metadata.
- **`@zxing/library`**: Version `0.21.3`, Licence: `Apache-2.0`. Verified via package metadata.
- **`zod`**: Version `3.23.8`, Licence: `MIT`.
- **`@supabase/supabase-js`**: Version `2.49.1`, Licence: `MIT`.
- **`lucide-react`**: Version `0.475.0`, Licence: `ISC`.

---

## 3. Conclusion & Compliance
The Free Baseline mode of NU Digital Library is completely self-contained using **Web Standard APIs** (`BarcodeDetector`, `Canvas2D`), custom client-side edge segmentation, and lightweight open-source dependencies (`@zxing/browser`), requiring **0 paid API usage** and preserving light bundle sizes for physical mobile/PWA devices.
