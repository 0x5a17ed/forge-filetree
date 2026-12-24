/**
 * Regenerates `src/file-icons/theme.json` from the vscode-icons project.
 *
 * The release tag has to match the version of the `@iconify-json/vscode-icons` package, which
 * supplies the images. Names without a matching image are skipped with a warning.
 *
 * Usage: node scripts/update-file-icon-theme.mjs path/to/vsicons-icon-theme-zed.json
 *
 * The input file is part of the `.vsix` archive of a vscode-icons release, which is an ordinary
 * ZIP file. It sits in the `extension/dist/src` directory. The Zed flavour is used because it maps
 * every file suffix explicitly. The VS Code flavour relies on the editor to detect languages.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

import iconSet from '@iconify-json/vscode-icons/icons.json' with { type: 'json' };

const OUTPUT_URL = new URL('../src/file-icons/theme.json', import.meta.url);

/** Corrections for entries that make sense in an editor but not in a file listing. */
const OVERRIDES = {
  fileNames: { makefile: 'file-type-gnu', gnumakefile: 'file-type-gnu' },
  suffixes: { css: 'file-type-css' },
};

/** Converts `./icons/file_type_go.svg` to the name that the Iconify package uses. */
const toIconName = (path) => basename(path, '.svg').replaceAll('_', '-').toLowerCase();

const sortByKey = (record) =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));

const mapToRecord = (source, convertValue) =>
  sortByKey(
    Object.fromEntries(
      Object.entries(source).map(([key, value]) => [key.toLowerCase(), convertValue(value)]),
    ),
  );

/** Drops names whose icon is missing, either from the theme itself or from the icon package. */
function dropMissingIcons(source, icons) {
  const isAvailable = ([name, key]) => {
    const path = icons[key]?.path;
    if (path && toIconName(path) in iconSet.icons) return true;
    console.warn(`skip ${name}: missing icon ${key}`);
    return false;
  };
  return Object.fromEntries(Object.entries(source).filter(isAvailable));
}

function findTheme(document, appearance) {
  const theme = document.themes.find((candidate) => candidate.appearance === appearance);
  if (!theme) throw new Error(`find ${appearance} theme`);
  return theme;
}

/** Lists the icons that need a different drawing on a light background. */
function collectLightVariants(dark, light) {
  const variants = {};
  const compare = (darkPath, lightPath) => {
    if (darkPath && lightPath && darkPath !== lightPath) {
      variants[toIconName(darkPath)] = toIconName(lightPath);
    }
  };

  for (const [key, icon] of Object.entries(dark.file_icons)) {
    compare(icon.path, light.file_icons[key]?.path);
  }
  for (const [name, icon] of Object.entries(dark.named_directory_icons)) {
    compare(icon.collapsed, light.named_directory_icons[name]?.collapsed);
    compare(icon.expanded, light.named_directory_icons[name]?.expanded);
  }
  return sortByKey(variants);
}

function convertTheme(document) {
  const dark = findTheme(document, 'dark');
  const light = findTheme(document, 'light');
  const mapIcons = (source) =>
    mapToRecord(dropMissingIcons(source, dark.file_icons), (key) =>
      toIconName(dark.file_icons[key].path),
    );

  return {
    fileNames: sortByKey({ ...mapIcons(dark.file_stems), ...OVERRIDES.fileNames }),
    suffixes: sortByKey({ ...mapIcons(dark.file_suffixes), ...OVERRIDES.suffixes }),
    directoryNames: mapToRecord(dark.named_directory_icons, (icon) => toIconName(icon.collapsed)),
    lightVariants: collectLightVariants(dark, light),
  };
}

const [inputPath] = process.argv.slice(2);
if (!inputPath) {
  console.error('missing path to vsicons-icon-theme-zed.json');
  process.exit(1);
}

const theme = convertTheme(JSON.parse(await readFile(inputPath, 'utf8')));
await writeFile(OUTPUT_URL, `${JSON.stringify(theme, null, 1)}\n`);
