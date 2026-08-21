import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

const liveDatabaseSuites = [
  'tests/integration/audit_golgede_cover.test.ts',
  'tests/integration/db-contract.test.ts',
  'tests/integration/explicit-user-confirmation-token-guard.test.ts',
  'tests/integration/five_card_preflight_audit.test.ts',
  'tests/integration/identity_hints_lifecycle.test.ts',
  'tests/integration/insan-sonrasi-regression-fixture.test.ts',
  'tests/integration/one-work-schema.test.ts',
  'tests/integration/physical-8book-duplicate-test.test.ts',
  'tests/integration/production-smoke.test.ts',
  'tests/integration/rpc-schema-contract.test.ts',
];

const runLiveDatabaseSuites =
  process.env.RUN_LIVE_DB_READ_TESTS === 'true' ||
  process.env.RUN_LIVE_DB_WRITE_TESTS === 'true';
const runBrowserParitySuites = process.env.RUN_BROWSER_PARITY_TESTS === 'true';
const runExternalIntegrationSuites = process.env.RUN_EXTERNAL_INTEGRATION_TESTS === 'true';

const externalIntegrationSuites = [
  'tests/integration/bookshelf-photo-fixture.test.ts',
  'tests/integration/database-phase4.test.ts',
  'tests/integration/database-security.test.ts',
  'tests/integration/live-provider.test.ts',
  'tests/integration/phase4-final-hardening.test.ts',
  'tests/integration/phase4-recovery-search.test.ts',
];

const optInSuites = [
  ...(runLiveDatabaseSuites ? [] : liveDatabaseSuites),
  ...(runBrowserParitySuites ? [] : ['tests/integration/bookshelf-webkit-parity.test.ts']),
  ...(runExternalIntegrationSuites ? [] : externalIntegrationSuites),
];

if (!runLiveDatabaseSuites) {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: [],
    testTimeout: 120000,
    include: ['tests/unit/**/*.{test,spec}.{ts,tsx}', 'tests/integration/**/*.{test,spec}.{ts,tsx}'],
    exclude: optInSuites,
    env: runLiveDatabaseSuites ? {} : { SUPABASE_SERVICE_ROLE_KEY: '' },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
