import { createRoot, createSignal } from 'solid-js';
import { beforeEach, describe, expect, it } from 'vitest';

import { toRepoPath } from '../../../src/forge/paths';
import { createTreeState, type TreeState } from '../../../src/sidebar/tree-state';
import type { TreeEntry } from '../../../src/tree/entry';

const files = (...paths: string[]): TreeEntry[] =>
  paths.map((path) => ({ path: toRepoPath(path), kind: 'file' }));

function createTree(options: { readonly isOpenByDefault: boolean }) {
  const [entries, setEntries] = createSignal(files('docs/a.md', 'src/ui/b.ts', 'src/c.ts'));
  const tree = createRoot(() =>
    createTreeState({ id: 'test', entries, mergeDirectories: () => true, ...options }),
  );
  return { tree, addFiles: (...paths: string[]) => setEntries([...entries(), ...files(...paths)]) };
}

const listPaths = (tree: TreeState): string[] => tree.rows().map(({ path }) => path);

beforeEach(() => {
  sessionStorage.clear();
});

describe('createTreeState', () => {
  it('opens and closes all directories', () => {
    const { tree } = createTree({ isOpenByDefault: false });
    tree.expandAll();
    expect(listPaths(tree)).toEqual([
      'docs',
      'docs/a.md',
      'src',
      'src/ui',
      'src/ui/b.ts',
      'src/c.ts',
    ]);
    tree.collapseAll();
    expect(listPaths(tree)).toEqual(['docs', 'src']);
  });

  it('keeps directories closed that turn up in a repository later', () => {
    const { tree, addFiles } = createTree({ isOpenByDefault: false });
    tree.expandAll();
    addFiles('vendor/lib/d.go');
    expect(listPaths(tree)).toContain('vendor/lib');
    expect(listPaths(tree)).not.toContain('vendor/lib/d.go');
  });

  it('opens directories of changes that load later', () => {
    const { tree, addFiles } = createTree({ isOpenByDefault: true });
    tree.collapseAll();
    tree.expandAll();
    addFiles('vendor/lib/d.go');
    expect(listPaths(tree)).toContain('vendor/lib/d.go');
  });

  it('counts all files and the ones that match the filter', () => {
    const { tree } = createTree({ isOpenByDefault: false });
    expect([tree.matchCount(), tree.fileCount()]).toEqual([3, 3]);
    tree.setFilter('src');
    expect([tree.matchCount(), tree.fileCount()]).toEqual([2, 3]);
  });

  it('forgets what the visitor closes in a filtered tree', () => {
    const { tree } = createTree({ isOpenByDefault: false });
    tree.setFilter('b.ts');
    tree.collapseAll();
    expect(listPaths(tree)).toEqual(['src/ui']);
    tree.expandAll();
    expect(listPaths(tree)).toEqual(['src/ui', 'src/ui/b.ts']);
    tree.setFilter('');
    expect(listPaths(tree)).toEqual(['docs', 'src']);
  });
});
