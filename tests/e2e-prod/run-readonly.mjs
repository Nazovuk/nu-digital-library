import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

const authDir = path.join(process.cwd(), 'playwright', '.auth');
const safetySnapshot = path.join(process.cwd(), 'test-results', 'production-readonly-safety.json');
const required = ['PROD_READONLY_EMAIL', 'PROD_READONLY_PASSWORD'];

rmSync(authDir, { recursive: true, force: true });
rmSync(safetySnapshot, { force: true });

if (required.some((name) => !process.env[name])) {
  console.error('AUTHENTICATED PRODUCTION REGRESSION: SKIPPED — required secret unavailable');
  process.exit(2);
}

try {
  const result = spawnSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['playwright', 'test', '-c', 'playwright.prod-readonly.config.ts'],
    { stdio: 'inherit', env: { ...process.env, PRODUCTION_BASE_URL: 'https://nu-digital-library.vercel.app' } }
  );
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(authDir, { recursive: true, force: true });
  rmSync(safetySnapshot, { force: true });
}
