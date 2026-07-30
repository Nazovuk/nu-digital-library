/**
 * Real Browser Multi-Orientation Tesseract.js Evaluation — NU Digital Library
 * Tests 0°, 90°, and 270° crop rotations in Playwright Chromium to evaluate rotated spine legibility.
 */

import { chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

async function main() {
  console.log('=== REAL BROWSER MULTI-ORIENTATION TESSERACT.JS WORKER EVALUATION ===\n');

  const fixturePath = path.resolve(process.cwd(), 'tests/fixtures/bookshelf-photo.jpg');
  if (!fs.existsSync(fixturePath)) {
    console.error(`CRITICAL FAILURE: Fixture file missing at ${fixturePath}`);
    process.exit(1);
  }

  const imageBuffer = fs.readFileSync(fixturePath);
  const base64DataUrl = `data:image/jpeg;base64,${imageBuffer.toString('base64')}`;
  const sha256 = crypto.createHash('sha256').update(imageBuffer).digest('hex');

  console.log(`Fixture Image Path : ${fixturePath}`);
  console.log(`File Size          : ${imageBuffer.length} bytes`);
  console.log(`SHA-256 Hash       : ${sha256}\n`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head><title>Multi-Orientation Tesseract Evaluation</title></head>
      <body>
        <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"></script>
      </body>
    </html>
  `);

  console.log('Running 0°, 90°, 270° Tesseract OCR evaluation in Playwright Chromium...');

  const evalResult = await page.evaluate(async (imgSrc) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = async () => {
        const width = img.width;
        const height = img.height;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve({ error: 'Canvas 2d context unavailable' });

        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, width, height);

        // Run production pixel-gradient segmentation
        const data = imageData.data;
        const colGradient = new Array(width).fill(0);
        const startY = Math.floor(height * 0.1);
        const endY = Math.floor(height * 0.9);

        for (let x = 1; x < width - 1; x++) {
          let gradSum = 0;
          let count = 0;
          for (let y = startY; y < endY; y += 2) {
            const idxL = (y * width + (x - 1)) * 4;
            const idxR = (y * width + (x + 1)) * 4;
            const diff = Math.abs(data[idxR] - data[idxL]) + Math.abs(data[idxR+1] - data[idxL+1]) + Math.abs(data[idxR+2] - data[idxL+2]);
            gradSum += diff;
            count++;
          }
          colGradient[x] = count > 0 ? gradSum / count : 0;
        }

        const smoothed = new Array(width).fill(0);
        for (let x = 3; x < width - 3; x++) {
          let sum = 0;
          for (let w = -3; w <= 3; w++) sum += colGradient[x + w];
          smoothed[x] = sum / 7;
        }

        const boundaries = [0];
        const minDist = Math.max(30, Math.floor(width * 0.04));
        for (let x = minDist; x < width - minDist; x++) {
          if (smoothed[x] > smoothed[x - 1] && smoothed[x] > smoothed[x + 1] && smoothed[x] > 35) {
            if (x - boundaries[boundaries.length - 1] >= minDist) boundaries.push(x);
          }
        }
        boundaries.push(width);

        const regions = [];
        for (let i = 0; i < boundaries.length - 1; i++) {
          const w = boundaries[i + 1] - boundaries[i];
          const wPct = (w / width) * 100;
          if (wPct >= 3.5) {
            regions.push({
              index: i + 1,
              xPx: boundaries[i],
              wPx: w,
              yPx: Math.floor(height * 0.04),
              hPx: Math.floor(height * 0.92),
            });
          }
        }

        const multiOrientationResults = [];

        try {
          const { createWorker } = (window as any).Tesseract || {};
          if (createWorker) {
            const worker = await createWorker('eng');

            for (const r of regions.slice(0, 8)) {
              const orientations = [0, 90, 270];
              const orientationRuns = [];

              for (const deg of orientations) {
                const startTime = performance.now();

                // Create rotated canvas crop
                const cropCanvas = document.createElement('canvas');
                const cropW = Math.max(300, r.wPx * 2);
                const cropH = Math.max(600, r.hPx * 2);

                if (deg === 90 || deg === 270) {
                  cropCanvas.width = cropH;
                  cropCanvas.height = cropW;
                } else {
                  cropCanvas.width = cropW;
                  cropCanvas.height = cropH;
                }

                const cropCtx = cropCanvas.getContext('2d');
                if (cropCtx) {
                  cropCtx.imageSmoothingEnabled = true;
                  cropCtx.imageSmoothingQuality = 'high';
                  cropCtx.translate(cropCanvas.width / 2, cropCanvas.height / 2);
                  cropCtx.rotate((deg * Math.PI) / 180);
                  cropCtx.drawImage(img, r.xPx, r.yPx, r.wPx, r.hPx, -cropW / 2, -cropH / 2, cropW, cropH);
                }

                const cropDataUrl = cropCanvas.toDataURL('image/jpeg', 0.92);
                const ret = await worker.recognize(cropDataUrl);
                const elapsed = Math.round(performance.now() - startTime);

                orientationRuns.push({
                  degree: deg,
                  rawText: ret.data.text ? ret.data.text.trim() : '',
                  confidence: Math.round(ret.data.confidence || 0),
                  elapsedMs: elapsed,
                  wordConfidences: (ret.data.words || []).map((w: any) => ({ word: w.text, confidence: Math.round(w.confidence) })),
                });
              }

              // Pick best orientation based on confidence
              const bestRun = [...orientationRuns].sort((a, b) => b.confidence - a.confidence)[0];

              multiOrientationResults.push({
                regionIndex: r.index,
                boxPx: { x: r.xPx, y: r.yPx, width: r.wPx, height: r.hPx },
                selectedOrientation: bestRun.degree,
                rawText: bestRun.rawText,
                confidence: bestRun.confidence,
                orientations: orientationRuns,
              });
            }

            await worker.terminate();
          }
        } catch (err: any) {
          return resolve({ error: err.message });
        }

        return resolve({ regionsCount: regions.length, results: multiOrientationResults });
      };

      img.src = imgSrc;
    });
  }, base64DataUrl);

  await browser.close();

  const artifactsDir = path.resolve(process.cwd(), 'artifacts');
  fs.mkdirSync(artifactsDir, { recursive: true });

  const reportPath = path.join(artifactsDir, 'browser-ocr-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(evalResult, null, 2));

  console.log(`Exported Multi-Orientation Browser OCR Report: ${reportPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
