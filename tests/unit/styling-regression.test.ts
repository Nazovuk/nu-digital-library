import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Production CSS Styling & Design System Regression Guard', () => {
  it('verifies src/app/globals.css contains top-level @import "tailwindcss"', () => {
    const globalsPath = path.join(process.cwd(), 'src/app/globals.css');
    const content = fs.readFileSync(globalsPath, 'utf-8');

    expect(content).toMatch(/@import\s+["']tailwindcss["'];/);
  });

  it('verifies postcss.config.mjs activates @tailwindcss/postcss plugin', () => {
    const postcssPath = path.join(process.cwd(), 'postcss.config.mjs');
    const content = fs.readFileSync(postcssPath, 'utf-8');

    expect(content).toContain('@tailwindcss/postcss');
  });

  it('verifies RootLayout in src/app/layout.tsx imports ./globals.css', () => {
    const layoutPath = path.join(process.cwd(), 'src/app/layout.tsx');
    const content = fs.readFileSync(layoutPath, 'utf-8');

    expect(content).toMatch(/import\s+['"]\.\/globals\.css['"]/);
  });

  it('verifies compiled CSS bundle in .next contains processed Tailwind utilities when built', () => {
    const nextStaticChunks = path.join(process.cwd(), '.next/static/chunks');
    if (!fs.existsSync(nextStaticChunks)) {
      // Build directory not present in dry test runs
      return;
    }

    const files = fs.readdirSync(nextStaticChunks);
    const cssFiles = files.filter((f) => f.endsWith('.css'));
    expect(cssFiles.length).toBeGreaterThan(0);

    const cssContent = fs.readFileSync(path.join(nextStaticChunks, cssFiles[0]), 'utf-8');
    // Ensure compiled CSS is not just empty custom resets but includes full Tailwind rule sets
    expect(cssContent.length).toBeGreaterThan(10000); // 55KB compiled Tailwind stylesheet
    expect(cssContent).toContain('bg-slate-950');
    expect(cssContent).toContain('flex');
  });
});
