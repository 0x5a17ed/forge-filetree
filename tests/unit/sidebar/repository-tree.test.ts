import { createRoot, createSignal } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as client from '../../../src/forge/client';
import type { DirectoryListing } from '../../../src/forge/directory-listing';
import { type CommitId, type RepoPath, ROOT_PATH, toRepoPath } from '../../../src/forge/paths';
import type { RepositoryLink } from '../../../src/forge/repository';
import {
  createRepositoryTree,
  type RepositoryTree,
  type RepositoryTreeSource,
} from '../../../src/sidebar/repository-tree';
import type { TreeEntry } from '../../../src/tree/entry';

const SOURCE: RepositoryTreeSource = {
  repository: '/dev/demo' as RepositoryLink,
  commit: '9f7d4160ce' as CommitId,
  pageListing: () => undefined,
  isPageRead: () => true,
};
const SRC = toRepoPath('src');

const listingOf = (directory: RepoPath, ...entries: [string, TreeEntry['kind']][]) =>
  new Map([
    [directory, entries.map(([path, kind]) => ({ path: toRepoPath(path), kind }))],
  ]) satisfies DirectoryListing;

/** Lets all settled promises take effect. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

const createTree = (source = SOURCE): { tree: RepositoryTree; dispose: () => void } =>
  createRoot((dispose) => ({ tree: createRepositoryTree(source), dispose }));

const listPaths = (tree: RepositoryTree): string[] => tree.entries().map(({ path }) => path);

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(client, 'fetchFileList').mockResolvedValue(['a.ts', 'src/b.ts'].map(toRepoPath));
});

describe('createRepositoryTree', () => {
  it('starts with the list of files', async () => {
    const { tree } = createTree();
    expect(tree.isLoading()).toBe(true);
    await settle();
    expect(tree.isLoading()).toBe(false);
    expect(listPaths(tree)).toEqual(['a.ts', 'src/b.ts']);
  });

  it('adds what the list leaves out once a directory is opened', async () => {
    vi.spyOn(client, 'fetchDirectory').mockImplementation((_, __, directory) =>
      Promise.resolve(
        directory === SRC
          ? listingOf(SRC, ['src/b.ts', 'symlink'], ['src/dist', 'directory'])
          : listingOf(ROOT_PATH, ['.github', 'directory'], ['src', 'directory'], ['a.ts', 'file']),
      ),
    );
    const { tree } = createTree();
    tree.completeDirectory(SRC);
    await settle();

    expect(listPaths(tree)).toEqual(['a.ts', '.github', 'src/b.ts', 'src/dist']);
    expect(tree.entries().find(({ path }) => path === 'src/b.ts')?.kind).toBe('symlink');
  });

  it('requests each directory once and only a few at a time', async () => {
    const pending: (() => void)[] = [];
    const fetchDirectory = vi.spyOn(client, 'fetchDirectory').mockImplementation(
      (_, __, directory) =>
        new Promise((resolve) =>
          pending.push(() => {
            resolve(listingOf(directory));
          }),
        ),
    );
    const { tree } = createTree();
    const deep = toRepoPath('src/a/b');
    tree.completeDirectory(deep);
    tree.completeDirectory(deep);
    expect(fetchDirectory).toHaveBeenCalledTimes(2);
    expect(tree.findPlaceholder(deep)).toBe('loading');

    while (pending.length > 0) {
      pending.shift()?.();
      await settle();
    }
    expect(fetchDirectory.mock.calls.map(([, , directory]) => directory)).toEqual([
      '',
      'src',
      'src/a',
      'src/a/b',
    ]);
    expect(tree.findPlaceholder(deep)).toBeUndefined();
  });

  it('continues after a failure and offers to try again', async () => {
    const fetchDirectory = vi
      .spyOn(client, 'fetchDirectory')
      .mockRejectedValueOnce(new client.ForgeRequestError('server', '/'))
      .mockImplementation((_, __, directory) => Promise.resolve(listingOf(directory)));
    const { tree } = createTree();
    tree.completeDirectory(ROOT_PATH);
    await settle();
    expect(tree.findPlaceholder(ROOT_PATH)).toBe('failed');
    expect(listPaths(tree)).toEqual(['a.ts', 'src/b.ts']);

    tree.retry();
    await settle();
    expect(tree.findPlaceholder(ROOT_PATH)).toBeUndefined();
    expect(fetchDirectory).toHaveBeenCalledTimes(2);
  });

  it('makes do with directories when the forge withholds the list', async () => {
    vi.spyOn(client, 'fetchFileList').mockRejectedValue(
      new client.ForgeRequestError('unexpected', '/'),
    );
    vi.spyOn(client, 'fetchDirectory').mockImplementation((_, __, directory) =>
      Promise.resolve(
        directory === SRC
          ? listingOf(SRC, ['src/b.ts', 'file'])
          : listingOf(ROOT_PATH, ['src', 'directory'], ['a.ts', 'file']),
      ),
    );
    const { tree } = createTree();
    await settle();
    expect(tree.isPartial()).toBe(true);
    expect(tree.isLoading()).toBe(false);
    expect(tree.failure()).toBeUndefined();
    expect(listPaths(tree)).toEqual(['src', 'a.ts']);

    tree.completeDirectory(SRC);
    await settle();
    expect(listPaths(tree)).toEqual(['src', 'a.ts', 'src/b.ts']);
  });

  it('reports why there is nothing to show and recovers', async () => {
    vi.spyOn(client, 'fetchFileList').mockRejectedValueOnce(
      new client.ForgeRequestError('missing', '/'),
    );
    vi.spyOn(client, 'fetchDirectory')
      .mockRejectedValueOnce(new client.ForgeRequestError('missing', '/'))
      .mockImplementation((_, __, directory) => Promise.resolve(listingOf(directory)));
    const { tree } = createTree();
    await settle();
    expect(tree.failure()).toBe('missing');
    expect(tree.isPartial()).toBe(false);
    expect(tree.isLoading()).toBe(false);

    tree.retry();
    expect(tree.isLoading()).toBe(true);
    await settle();
    expect(tree.failure()).toBeUndefined();
    expect(tree.isPartial()).toBe(false);
    expect(listPaths(tree)).toEqual(['a.ts', 'src/b.ts']);
  });

  it('restores a known commit without any request', async () => {
    const { dispose } = createTree();
    await settle();
    dispose();
    vi.mocked(client.fetchFileList).mockClear();

    const { tree } = createTree();
    expect(listPaths(tree)).toEqual(['a.ts', 'src/b.ts']);
    expect(client.fetchFileList).not.toHaveBeenCalled();
  });

  it('uses directories that the page already shows', () => {
    const fetchDirectory = vi.spyOn(client, 'fetchDirectory');
    const { tree } = createTree({
      ...SOURCE,
      pageListing: () => listingOf(ROOT_PATH, ['x', 'file']),
    });
    tree.completeDirectory(ROOT_PATH);
    expect(fetchDirectory).not.toHaveBeenCalled();
    expect(listPaths(tree)).toEqual(['x']);
  });

  it('waits for the page before it requests directories', async () => {
    const fetchDirectory = vi
      .spyOn(client, 'fetchDirectory')
      .mockImplementation((_, __, directory) => Promise.resolve(listingOf(directory)));
    const [isPageRead, setIsPageRead] = createSignal(false);
    const pageListing = () => (isPageRead() ? listingOf(SRC, ['src/x', 'file']) : undefined);
    const { tree } = createTree({ ...SOURCE, pageListing, isPageRead });
    tree.completeDirectory(SRC);
    await settle();
    expect(fetchDirectory).not.toHaveBeenCalled();

    setIsPageRead(true);
    await settle();
    expect(fetchDirectory.mock.calls.map(([, , directory]) => directory)).toEqual([ROOT_PATH]);
    expect(tree.findPlaceholder(SRC)).toBeUndefined();
    expect(listPaths(tree)).toContain('src/x');
  });
});
