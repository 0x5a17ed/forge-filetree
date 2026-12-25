import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as client from '../../../src/forge/client';
import { type CommitId, ROOT_PATH, toRepoPath } from '../../../src/forge/paths';
import type { RepositoryLink } from '../../../src/forge/repository';
import { DEFAULT_PREFERENCES } from '../../../src/settings/preferences';
import { CodePanel } from '../../../src/sidebar/CodePanel';

/** Creates files that each have a directory of their own. */
const createFiles = (directoryCount: number) =>
  Array.from({ length: directoryCount }, (_, index) => toRepoPath(`folder${index}/file.ts`));

const findExpandButton = () =>
  document.querySelector<HTMLButtonElement>("button[aria-label='Expand all folders']");

const listPaths = (): (string | undefined)[] =>
  [...document.querySelectorAll<HTMLElement>('.row')].map((row) => row.dataset.path);

let dispose: () => void;

async function showPanel(directoryCount: number): Promise<void> {
  vi.spyOn(client, 'fetchFileList').mockResolvedValue(createFiles(directoryCount));
  dispose = render(
    () => (
      <CodePanel
        repository={'/dev/demo' as RepositoryLink}
        gitRef={{ type: 'branch', name: 'main' }}
        commit={'9f7d4160ce' as CommitId}
        currentPath={ROOT_PATH}
        isPageRead={true}
        preferences={DEFAULT_PREFERENCES}
        isLight={true}
      />
    ),
    document.body,
  );
  await vi.waitFor(() => {
    expect(listPaths()).toContain('folder0');
  });
}

function enterFilter(text: string): void {
  const field = document.querySelector<HTMLInputElement>('.filter-input');
  if (!field) throw new Error('find filter');
  field.value = text;
  field.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly observe = vi.fn();
      readonly disconnect = vi.fn();
    },
  );
  vi.spyOn(client, 'fetchDirectory').mockResolvedValue(new Map());
});

afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
});

describe('expanding all folders', () => {
  it('opens every folder of an ordinary repository', async () => {
    await showPanel(500);
    findExpandButton()?.click();
    expect(findExpandButton()?.getAttribute('aria-disabled')).toBe('false');
    expect(listPaths().slice(0, 4)).toEqual([
      'folder0',
      'folder0/file.ts',
      'folder1',
      'folder1/file.ts',
    ]);
  });

  it('explains that a repository has too many folders', async () => {
    await showPanel(501);
    findExpandButton()?.click();
    expect(findExpandButton()?.getAttribute('aria-disabled')).toBe('true');
    expect(findExpandButton()?.title).toContain('too many folders');
    expect(listPaths().slice(0, 2)).toEqual(['folder0', 'folder1']);
  });

  it('is always available while a filter is active', async () => {
    await showPanel(501);
    enterFilter('folder1');
    expect(findExpandButton()?.getAttribute('aria-disabled')).toBe('false');
  });
});
