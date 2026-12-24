import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RepoPath, toRepoPath } from '../../../src/forge/paths';
import { createTreeState, type TreeState } from '../../../src/sidebar/tree-state';
import { TreeView } from '../../../src/sidebar/TreeView';
import type { TreeEntry } from '../../../src/tree/entry';

const ROW_HEIGHT = 26;
const VISIBLE_ROWS = 5;

/** Three folders with more files each than the tree can show at once. */
const ENTRIES: TreeEntry[] = ['a', 'b', 'c'].flatMap((folder) =>
  Array.from({ length: 20 }, (_, index) => ({
    path: toRepoPath(`${folder}/file${index}.ts`),
    kind: 'file' as const,
  })),
);

let dispose: () => void;

function showTree(initialPath: string) {
  const [currentPath, setCurrentPath] = createSignal<RepoPath>(toRepoPath(initialPath));
  const [entries, setEntries] = createSignal<readonly TreeEntry[]>(ENTRIES);
  let tree!: TreeState;
  dispose = render(() => {
    tree = createTreeState({
      id: 'test',
      entries,
      mergeDirectories: () => true,
      isOpenByDefault: false,
    });
    tree.reveal(currentPath(), { isDirectory: false });
    return (
      <TreeView
        label="Files"
        rows={tree.rows()}
        currentPath={currentPath()}
        terms={tree.terms()}
        isColoured={false}
        isLight={true}
        showsFullNames={true}
        isExpanded={tree.isExpanded}
        onToggle={tree.toggle}
        linkTo={() => undefined}
      />
    );
  }, document.body);
  return { tree, setCurrentPath, setEntries };
}

function findTree(): HTMLElement {
  const element = document.querySelector<HTMLElement>('.tree');
  if (!element) throw new Error('find tree');
  return element;
}

const readScroll = (): number => findTree().scrollTop;

function scrollTo(row: number): void {
  findTree().scrollTop = row * ROW_HEIGHT;
  findTree().dispatchEvent(new Event('scroll'));
}

const clickRow = (path: string): void => {
  document.querySelector<HTMLElement>(`.row[data-path='${path}'] .row-link`)?.click();
};

const isShown = (path: string): boolean =>
  document.querySelector(`.row[data-path='${path}']`) !== null;

beforeEach(() => {
  sessionStorage.clear();
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VISIBLE_ROWS * ROW_HEIGHT);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly observe = vi.fn();
      readonly disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
});

describe('the position of the tree', () => {
  it('shows the current file at first', () => {
    showTree('b/file15.ts');
    expect(readScroll()).toBeGreaterThan(0);
    expect(isShown('b/file15.ts')).toBe(true);
  });

  it('stays when the visitor opens or closes a folder above the current file', () => {
    showTree('b/file15.ts');
    scrollTo(0);
    clickRow('a');
    expect(isShown('a/file0.ts')).toBe(true);
    expect(readScroll()).toBe(0);
    clickRow('a');
    expect(isShown('a/file0.ts')).toBe(false);
    expect(readScroll()).toBe(0);
  });

  it('stays when the visitor opens the folder of the current file again', () => {
    showTree('b/file15.ts');
    scrollTo(0);
    clickRow('b');
    clickRow('b');
    expect(isShown('b/file0.ts')).toBe(true);
    expect(readScroll()).toBe(0);
  });

  it('stays when the visitor opens all folders', () => {
    const { tree } = showTree('b/file15.ts');
    scrollTo(0);
    tree.collapseAll();
    tree.expandAll();
    expect(isShown('a/file0.ts')).toBe(true);
    expect(readScroll()).toBe(0);
  });

  it('stays when files turn up above the current one', () => {
    const { setEntries } = showTree('b/file15.ts');
    scrollTo(0);
    setEntries([...ENTRIES, { path: toRepoPath('0/new.ts'), kind: 'file' }]);
    expect(isShown('0')).toBe(true);
    expect(readScroll()).toBe(0);
  });

  it('follows the page to another file', () => {
    const { setCurrentPath } = showTree('b/file15.ts');
    scrollTo(0);
    setCurrentPath(toRepoPath('b/file19.ts'));
    expect(readScroll()).toBeGreaterThan(0);
  });

  it('stays when the visitor opens the folder of a file that the page has moved on to', () => {
    const { setCurrentPath } = showTree('b/file15.ts');
    scrollTo(0);
    clickRow('b');
    setCurrentPath(toRepoPath('c/file19.ts'));
    clickRow('c');
    expect(isShown('c/file0.ts')).toBe(true);
    expect(readScroll()).toBe(0);
  });

  it('returns to the current file after filtering', () => {
    const { tree } = showTree('b/file15.ts');
    tree.setFilter('c/');
    scrollTo(0);
    tree.setFilter('');
    expect(readScroll()).toBeGreaterThan(0);
  });
});
