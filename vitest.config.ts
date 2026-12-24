import solid from 'vite-plugin-solid';
import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

import { provideSoftware } from './modules/bundled-software.ts';

export default defineConfig({
  // WXT applies the plugins of its modules to builds only.
  plugins: [WxtVitest(), solid(), provideSoftware(import.meta.dirname)],
  // Outside of a browser, Solid resolves to its server build, which does not react to changes.
  resolve: { conditions: ['browser', 'development'] },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    server: { deps: { inline: [/solid-js/] } },
  },
});
