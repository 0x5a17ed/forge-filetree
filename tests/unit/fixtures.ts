import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The oldest and the newest supported version. The fixtures are trimmed pages of real servers. */
export const FORGEJO_VERSIONS = ['15', '17'] as const;

export type ForgejoVersion = (typeof FORGEJO_VERSIONS)[number];

export type FixturePage =
  'home' | 'dir' | 'extern' | 'file' | 'files' | 'pull' | 'issues' | 'empty';

export const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, 'text/html');

export const readFixture = (version: ForgejoVersion, page: FixturePage): string =>
  readFileSync(resolve(import.meta.dirname, `fixtures/forgejo-${version}-${page}.html`), 'utf8');

export const loadFixture = (version: ForgejoVersion, page: FixturePage): Document =>
  parseHtml(readFixture(version, page));
