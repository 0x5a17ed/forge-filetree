import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { defineWxtModule } from 'wxt/modules';

import theme from '../src/file-icons/theme.json' with { type: 'json' };

interface IconSet {
  width: number;
  height: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
}

const DEFAULT_ICONS = ['default-file', 'default-folder'];

const isDirectoryIcon = (name: string): boolean => name.includes('folder');

/** Lists every image that the theme can ask for, including the opened state of directories. */
function collectIconNames(): string[] {
  const closed = [
    ...DEFAULT_ICONS,
    ...Object.values(theme.fileNames),
    ...Object.values(theme.suffixes),
    ...Object.values(theme.directoryNames),
  ];
  const opened = closed.filter(isDirectoryIcon).map((name) => `${name}-opened`);
  return [...new Set([...closed, ...opened, ...Object.values(theme.lightVariants)])];
}

async function loadIconSet(): Promise<IconSet> {
  const path = createRequire(import.meta.url).resolve('@iconify-json/vscode-icons/icons.json');
  return JSON.parse(await readFile(path, 'utf8')) as IconSet;
}

function renderSvg(iconSet: IconSet, name: string): string {
  const icon = iconSet.icons[name];
  if (!icon) throw new Error(`find file icon "${name}"`);

  const width = icon.width ?? iconSet.width;
  const height = icon.height ?? iconSet.height;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>`;
}

/** Adds the file icons that the theme refers to as `file-icons/<name>.svg`. */
export default defineWxtModule({
  name: 'file-icons',
  setup(wxt) {
    wxt.hook('prepare:publicPaths', (_, paths) => {
      paths.push({ type: 'templateLiteral', path: 'file-icons/${string}.svg' });
    });
    wxt.hook('build:publicAssets', async (_, files) => {
      const iconSet = await loadIconSet();
      for (const name of collectIconNames()) {
        files.push({
          relativeDest: `file-icons/${name}.svg`,
          contents: renderSvg(iconSet, name),
        });
      }
    });
  },
});
