import { describe, expect, it } from 'vitest';

import { toRepoPath } from '../../../src/forge/paths';
import { listDirectories } from '../../../src/tree/directories';
import { countFiles, type TreeEntry } from '../../../src/tree/entry';
import {
  createExpansion,
  expandAll,
  isExpanded,
  toggleExpansion,
} from '../../../src/tree/expansion';
import {
  filterEntries,
  findFirstFile,
  matchesFilter,
  parseFilter,
  splitMatches,
} from '../../../src/tree/filter';
import { buildTree, type TreeNode } from '../../../src/tree/node';
import { isPlaceholder, listRows } from '../../../src/tree/rows';

const files = (...paths: string[]): TreeEntry[] =>
  paths.map((path) => ({ path: toRepoPath(path), kind: 'file' }));

/** Draws a tree as indented text to keep the expectations readable. */
const draw = (nodes: readonly TreeNode[]): string[] =>
  listRows(nodes, { isExpanded: () => true }).map((row) =>
    isPlaceholder(row) ? row.kind : `${'  '.repeat(row.depth)}${row.label}`,
  );

describe('countFiles', () => {
  it('leaves out directories and submodules', () => {
    const entries: TreeEntry[] = [
      ...files('README.md', 'src/a.ts'),
      { path: toRepoPath('link.md'), kind: 'symlink' },
      { path: toRepoPath('vendor'), kind: 'directory' },
      { path: toRepoPath('sub'), kind: 'submodule' },
    ];
    expect(countFiles(entries)).toBe(3);
  });
});

describe('listDirectories', () => {
  it('finds the directories that paths imply and the ones that are listed', () => {
    const entries: TreeEntry[] = [
      ...files('README.md', 'src/a.ts', 'src/ui/button/b.ts'),
      { path: toRepoPath('vendor/lib'), kind: 'directory' },
      { path: toRepoPath('extern/sub'), kind: 'submodule' },
    ];
    expect([...listDirectories(entries)].sort()).toEqual([
      'extern',
      'src',
      'src/ui',
      'src/ui/button',
      'vendor',
      'vendor/lib',
    ]);
  });
});

describe('buildTree', () => {
  it('shows directories first and sorts by name with natural numbers', () => {
    const entries = files('file10.txt', 'file2.txt', 'src/b.ts', 'src/a.ts', 'docs/index.md');
    expect(draw(buildTree(entries, { mergeDirectories: true }))).toEqual([
      'docs',
      '  index.md',
      'src',
      '  a.ts',
      '  b.ts',
      'file2.txt',
      'file10.txt',
    ]);
  });

  it('merges directories that only contain one directory', () => {
    const entries = files('java/com/example/App.java', 'java/com/example/util/Text.java');
    const [node] = buildTree(entries, { mergeDirectories: true });
    expect(node).toMatchObject({ label: 'java/com/example', path: 'java/com/example', depth: 0 });
    expect(draw(node ? [node] : [])).toEqual([
      'java/com/example',
      '  util',
      '    Text.java',
      '  App.java',
    ]);
  });

  it('keeps directories apart on request', () => {
    const entries = files('java/com/App.java');
    expect(draw(buildTree(entries, { mergeDirectories: false }))).toEqual([
      'java',
      '  com',
      '    App.java',
    ]);
  });

  it('shows directories without known contents', () => {
    const entries: TreeEntry[] = [
      ...files('src/a.ts'),
      { path: toRepoPath('vendor'), kind: 'directory' },
      { path: toRepoPath('src'), kind: 'directory' },
    ];
    expect(draw(buildTree(entries, { mergeDirectories: true }))).toEqual([
      'src',
      '  a.ts',
      'vendor',
    ]);
  });

  it('keeps names that exist on every object', () => {
    const entries = files('constructor/__proto__', 'toString');
    expect(draw(buildTree(entries, { mergeDirectories: true }))).toEqual([
      'constructor',
      '  __proto__',
      'toString',
    ]);
  });

  it('handles large repositories without exhausting the stack', () => {
    const entries = Array.from({ length: 150_000 }, (_, index): TreeEntry => ({
      path: toRepoPath(`d${index % 7}/f${index}.c`),
      kind: 'file',
    }));
    const nodes = buildTree(entries, { mergeDirectories: true });
    expect(listRows(nodes, { isExpanded: () => true })).toHaveLength(150_007);
  });
});

describe('listRows', () => {
  const nodes = buildTree(files('a/b.ts', 'c/d.ts'), { mergeDirectories: true });

  it('hides the contents of closed directories', () => {
    const rows = listRows(nodes, { isExpanded: ({ path }) => path === 'c' });
    expect(rows.map(({ path }) => path)).toEqual(['a', 'c', 'c/d.ts']);
  });

  it('adds placeholders below open directories only', () => {
    const rows = listRows(nodes, {
      isExpanded: ({ path }) => path === 'c',
      findPlaceholder: () => 'loading',
    });
    expect(rows.filter(isPlaceholder)).toEqual([{ kind: 'loading', path: 'c', depth: 1 }]);
  });
});

describe('expansion', () => {
  const src = toRepoPath('src');
  const docs = toRepoPath('docs');

  it('starts with the default for every directory', () => {
    expect(isExpanded(createExpansion(true), src)).toBe(true);
    expect(isExpanded(createExpansion(false), src)).toBe(false);
  });

  it('toggles a single directory back and forth', () => {
    const toggled = toggleExpansion(createExpansion(false), src);
    expect([isExpanded(toggled, src), isExpanded(toggled, docs)]).toEqual([true, false]);
    expect(isExpanded(toggleExpansion(toggled, src), src)).toBe(false);
  });

  it.each([true, false])('opens directories when they are open by default: %s', (isOpen) => {
    const closed = isOpen ? toggleExpansion(createExpansion(true), src) : createExpansion(false);
    const opened = expandAll(closed, [src, docs]);
    expect([isExpanded(opened, src), isExpanded(opened, docs)]).toEqual([true, true]);
  });
});

describe('filter', () => {
  const path = toRepoPath('src/components/Tree.tsx');

  it.each(['tree', 'TREE', 'components/tr', 'tsx src', '  '])('matches %j', (text) => {
    expect(matchesFilter(path, parseFilter(text))).toBe(true);
  });

  it.each(['treee', 'tree docs', 'components tests'])('does not match %j', (text) => {
    expect(matchesFilter(path, parseFilter(text))).toBe(false);
  });

  it('returns the same entries without a filter', () => {
    const entries = files('a', 'b');
    expect(filterEntries(entries, parseFilter(''))).toBe(entries);
  });

  it('finds the first file below directories', () => {
    const nodes = buildTree(files('b.ts', 'a/z.ts'), { mergeDirectories: true });
    expect(findFirstFile(nodes)?.path).toBe('a/z.ts');
    expect(findFirstFile([])).toBeUndefined();
  });
});

describe('splitMatches', () => {
  const highlight = (label: string, text: string): string =>
    splitMatches(label, parseFilter(text))
      .map((segment) => (segment.isMatch ? `[${segment.text}]` : segment.text))
      .join('');

  it.each([
    ['Tree.tsx', '', 'Tree.tsx'],
    ['Tree.tsx', 'tree', '[Tree].tsx'],
    ['Tree.tsx', 'tr sx', '[Tr]ee.t[sx]'],
    ['aaa', 'aa', '[aaa]'],
    ['Tree.tsx', 'components/tree', '[Tree].tsx'],
    ['Tree.tsx', 'docs', 'Tree.tsx'],
    ['İstanbul.txt', 'txt', 'İstanbul.txt'],
  ])('highlights %j for %j', (label, text, expected) => {
    expect(highlight(label, text)).toBe(expected);
  });
});
