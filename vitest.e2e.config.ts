import { defineConfig } from 'vitest/config';

import { BROWSER_NAMES } from './tests/e2e/browser.ts';
import { FORGEJO_VERSIONS } from './tests/e2e/forge.ts';

/** Every browser meets every supported version of Forgejo. */
const projects = BROWSER_NAMES.flatMap((browserName) =>
  FORGEJO_VERSIONS.map((forgejoVersion) => ({
    extends: true as const,
    test: {
      name: `${browserName} on Forgejo ${forgejoVersion}`,
      provide: { browserName, forgejoVersion },
    },
  })),
);

export default defineConfig({
  test: {
    include: ['tests/e2e/**/*.test.ts'],
    globalSetup: 'tests/e2e/global-setup.ts',
    testTimeout: 30_000,
    hookTimeout: 90_000,
    projects,
  },
});
