import { test as base, expect } from '@playwright/test';
import { installMutationFirewall, type MutationAttempt } from '../support/mutation-firewall';
import { monitorRuntime } from '../support/runtime-monitor';

export const test = base.extend<{ readonlySafety: void }>({
  readonlySafety: [
    async ({ page }, use) => {
      const mutations: MutationAttempt[] = [];
      const runtimeFailures: string[] = [];
      await installMutationFirewall(page, mutations);
      monitorRuntime(page, runtimeFailures);

      await use();

      const errorBoundary = page.locator(
        '[data-testid="app-error-boundary"], [data-testid="root-error-boundary"]'
      );
      if (await errorBoundary.count()) runtimeFailures.push('application error boundary rendered');

      expect(mutations, `Blocked production mutation attempts: ${JSON.stringify(mutations)}`).toEqual([]);
      expect(runtimeFailures, `Runtime failures: ${JSON.stringify(runtimeFailures)}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
