import { describe, expect, it } from 'vitest';

import { resolveDirectoryIcon, resolveFileIcon } from '../../../src/file-icons/resolve';

const dark = { isLight: false };

describe('resolveFileIcon', () => {
  it.each([
    ['main.go', 'file-type-go'],
    ['MAIN.GO', 'file-type-go'],
    ['Dockerfile', 'file-type-docker'],
    ['Makefile', 'file-type-gnu'],
    ['package.json', 'file-type-npm'],
    ['types.d.ts', 'file-type-typescriptdef'],
    ['index.ts', 'file-type-typescript'],
    ['style.css', 'file-type-css'],
    ['notes.unknown', 'default-file'],
    ['no-extension', 'default-file'],
    ['constructor', 'default-file'],
    ['a.__proto__', 'default-file'],
  ])('shows %s as %s', (name, icon) => {
    expect(resolveFileIcon(name, dark)).toBe(`/file-icons/${icon}.svg`);
  });
});

describe('resolveDirectoryIcon', () => {
  it('distinguishes open from closed directories', () => {
    expect(resolveDirectoryIcon('src', { ...dark, isOpen: false })).toBe(
      '/file-icons/folder-type-src.svg',
    );
    expect(resolveDirectoryIcon('src', { ...dark, isOpen: true })).toBe(
      '/file-icons/folder-type-src-opened.svg',
    );
  });

  it('falls back to a plain directory', () => {
    expect(resolveDirectoryIcon('whatever', { ...dark, isOpen: true })).toBe(
      '/file-icons/default-folder-opened.svg',
    );
  });

  it('uses another drawing on light backgrounds where one exists', () => {
    const icon = resolveDirectoryIcon('alpine', { isLight: true, isOpen: false });
    expect(icon).toBe('/file-icons/folder-type-light-alpine.svg');
  });
});
