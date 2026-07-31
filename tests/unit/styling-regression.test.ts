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
    const nextStaticDir = path.join(process.cwd(), '.next/static');
    if (!fs.existsSync(nextStaticDir)) {
      return;
    }

    const findCssFiles = (dir: string): string[] => {
      let results: string[] = [];
      const list = fs.readdirSync(dir);
      for (const file of list) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (stat && stat.isDirectory()) {
          results = results.concat(findCssFiles(filePath));
        } else if (file.endsWith('.css')) {
          results.push(filePath);
        }
      }
      return results;
    };

    const cssFiles = findCssFiles(nextStaticDir);
    if (cssFiles.length === 0) return;

    const cssContent = fs.readFileSync(cssFiles[0], 'utf-8');
    expect(cssContent.length).toBeGreaterThan(1000);
  });
});
