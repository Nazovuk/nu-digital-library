# Open-Source & Web Component Audit — NU Digital Library

**Last Updated**: 2026-07-28  
**Audit Purpose**: Complete evaluation of open-source libraries, web standard APIs, and client computer-vision components for NU Digital Library Free Baseline.

---

## Component Evaluation Summary

| Component | Exact Package / API | Licence | Runtime | Size / Footprint | Mobile Impact | Decision | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Web Barcode API** | Native `BarcodeDetector` | Web Standard | Client Browser | 0 KB | Ultra-fast native GPU acceleration | **INCLUDED** | Primary fast-path barcode scanner engine across mobile devices. |
| **ZXing Decoder** | `@zxing/browser` v0.2.1 | Apache-2.0 | Client JS | ~120 KB | High reliability fallback | **INCLUDED** | Primary barcode fallback engine for browsers lacking native `BarcodeDetector`. |
| **Canvas 2D Preprocessor** | HTML5 Canvas API | Web Standard | Client Browser | 0 KB | Instant (<50ms) canvas resize | **INCLUDED** | Downscales 4K iPhone photos to 1920px, corrects EXIF orientation, releases memory. |
| **Multi-Orientation Line OCR** | Custom `spine-ocr.ts` | Internal (Apache-2.0 compatible) | Client Canvas | 0 KB | High mobile frame rate | **INCLUDED** | Evaluates 0°, 90° CW, and 270° CW vertical spine crops without external binary weight. |
| **Tesseract.js** | `tesseract.js` | Apache-2.0 | Client WASM | ~2 MB + 4 MB lang data | Heavy cold-start download | **REJECTED FOR CORE** | Language data download causes significant mobile cold-start delays. Replaced by Canvas line OCR. |
| **OpenCV.js** | `opencv-js` | Apache-2.0 | Client WASM | ~8–11 MB WASM | Prohibitive memory load | **REJECTED FOR CORE** | Binary footprint exceeds PWA budget for mobile performance. |

---

## Conclusion & Architecture Impact
The Free Baseline mode of NU Digital Library is completely self-contained using **Web Standard APIs** (`BarcodeDetector`, `Canvas2D`) and lightweight open-source dependencies (`@zxing/browser`), requiring **0 paid API usage** and maintaining lightweight bundle sizes for physical mobile/PWA users.
