import { defineConfig } from 'wxt';

/** Forges that work without the user granting access first. */
const BUILT_IN_FORGES = ['https://codeberg.org/*'];

/** The local forges that the end-to-end tests run against. */
const TEST_FORGES = ['http://localhost/*'];

export default defineConfig({
  srcDir: 'src',
  modulesDir: 'modules',
  modules: ['@wxt-dev/module-solid'],
  imports: false,
  manifestVersion: 3,

  // Solid delegates events to `document` by default. The sidebar lives in a shadow root that
  // keeps its keyboard events away from the page, so delegated listeners would never fire.
  solid: {
    vite: {
      solid: { delegateEvents: false },
    },
  },

  manifest: ({ browser, mode }) => ({
    name: 'Forge File Tree',
    description:
      'A file tree sidebar for browsing repositories and reviewing pull requests on Forgejo forges.',
    permissions: ['activeTab', 'scripting', 'storage'],
    host_permissions: mode === 'e2e' ? [...BUILT_IN_FORGES, ...TEST_FORGES] : BUILT_IN_FORGES,
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: {
      default_title: 'Forge File Tree',
    },
    commands: {
      'toggle-sidebar': {
        suggested_key: { default: 'Alt+Shift+E' },
        description: 'Show or hide the file tree',
      },
      'focus-filter': {
        suggested_key: { default: 'Alt+Shift+F' },
        description: 'Filter files',
      },
    },
    web_accessible_resources: [
      {
        resources: ['file-icons/*.svg'],
        matches: ['https://*/*', 'http://*/*'],
        // Without a dynamic URL any website could detect the extension by probing for an icon.
        // Firefox already gives every installation its own random origin.
        ...(browser === 'firefox' ? {} : { use_dynamic_url: true }),
      },
    ],
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'forge-filetree@0x5a17ed.dev',
              strict_min_version: '140.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : { minimum_chrome_version: '130' }),
  }),

  zip: {
    includeSources: [
      'src',
      'assets',
      'modules',
      'public',
      'scripts',
      'tests',
      '*.config.ts',
      'eslint.config.mjs',
      'package.json',
      'package-lock.json',
      '.node-version',
      'tsconfig.json',
      'README.md',
      'LICENSE',
      'AUTHORS',
    ],
  },
});
