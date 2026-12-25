import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import type { Software } from 'virtual:bundled-software';
import type { Plugin } from 'vite';
import { addViteConfig, defineWxtModule } from 'wxt/modules';

const MODULE_ID = 'virtual:bundled-software';
/** The leading zero byte tells other plugins to leave the module alone. */
const RESOLVED_MODULE_ID = `\0${MODULE_ID}`;

/** The packages whose code is part of the extension. A build fails when this list is wrong. */
const BUNDLED_PACKAGES = [
  '@1natsu/wait-element',
  '@webext-core/isolated-element',
  '@wxt-dev/browser',
  '@wxt-dev/storage',
  'defu',
  'lucide-solid',
  'many-keys-map',
  'solid-js',
  'superlock',
  'wxt',
];

/** Packages without a licence file, and a package from the same repository that has one. */
const LICENCE_SOURCES: Readonly<Record<string, string>> = { wxt: '@wxt-dev/browser' };

const ICON_PACKAGE = '@iconify-json/vscode-icons';

interface PackageManifest {
  readonly version: string;
  readonly license: string;
  readonly homepage?: string;
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, 'utf8')) as T;
}

async function readLicenceText(directory: string): Promise<string> {
  const name = (await readdir(directory)).find((file) => /^licen[cs]e(\.\w+)?$/i.test(file));
  if (!name) throw new Error(`find licence in "${directory}"`);
  return (await readFile(join(directory, name), 'utf8')).trim();
}

async function readPackage(packages: string, name: string): Promise<Software> {
  const manifest = await readJson<PackageManifest>(join(packages, name, 'package.json'));
  return {
    name,
    version: manifest.version,
    licence: manifest.license,
    licenceText: await readLicenceText(join(packages, LICENCE_SOURCES[name] ?? name)),
    link: manifest.homepage ?? `https://www.npmjs.com/package/${name}`,
  };
}

/** The icon package describes its own licence only. The icons themselves have a different one. */
async function readFileIcons(root: string, packages: string): Promise<Software> {
  const { version } = await readJson<{ version: string }>(
    join(packages, ICON_PACKAGE, 'info.json'),
  );
  return {
    name: 'vscode-icons',
    version,
    licence: 'CC-BY-SA-4.0',
    licenceText: (await readFile(join(root, 'assets/licences/vscode-icons.txt'), 'utf8')).trim(),
    link: 'https://github.com/vscode-icons/vscode-icons',
  };
}

async function readSoftware(root: string): Promise<Software[]> {
  const packages = resolve(root, 'node_modules');
  return Promise.all([
    ...BUNDLED_PACKAGES.map((name) => readPackage(packages, name)),
    readFileIcons(root, packages),
  ]);
}

const findPackageName = (moduleId: string): string | undefined =>
  /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(moduleId)?.[1];

/** Compares the list above with what the build has really used. */
function checkPackages(used: ReadonlySet<string>): void {
  const listed = new Set(BUNDLED_PACKAGES);
  const missing = [...used].filter((name) => !listed.has(name));
  const obsolete = [...listed].filter((name) => !used.has(name));
  if (missing.length === 0 && obsolete.length === 0) return;

  const details = [
    ...missing.map((name) => `add "${name}"`),
    ...obsolete.map((name) => `remove "${name}"`),
  ];
  throw new Error(`check BUNDLED_PACKAGES in modules/bundled-software.ts: ${details.join(', ')}`);
}

/** Provides the list of software to the code of the extension. */
export const provideSoftware = (root: string): Plugin => ({
  name: 'provide-software',
  resolveId: (id) => (id === MODULE_ID ? RESOLVED_MODULE_ID : undefined),
  load: async (id) =>
    id === RESOLVED_MODULE_ID
      ? `export default ${JSON.stringify(await readSoftware(root))};`
      : undefined,
});

/** Reports the name of every package that contributes code to the build. */
const collectPackages = (onPackage: (name: string) => void): Plugin => ({
  name: 'collect-packages',
  generateBundle(_, bundle) {
    Object.values(bundle)
      .flatMap((file) => (file.type === 'chunk' ? Object.entries(file.modules) : []))
      .filter(([, module]) => module.renderedLength > 0)
      .flatMap(([id]) => findPackageName(id) ?? [])
      .forEach(onPackage);
  },
});

/** Tells the extension which software it contains, including versions and licences. */
export default defineWxtModule({
  name: 'bundled-software',
  setup(wxt) {
    // WXT builds the background script, the content script and the pages one after the other.
    const usedPackages = new Set<string>();
    addViteConfig(wxt, () => ({
      plugins: [
        provideSoftware(wxt.config.root),
        collectPackages((name) => usedPackages.add(name)),
      ],
    }));

    wxt.hook('build:done', () => {
      // The development server adds tools that a release does not contain.
      if (wxt.config.command === 'build') checkPackages(usedPackages);
    });
  },
});
