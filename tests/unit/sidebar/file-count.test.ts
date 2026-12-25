import { describe, expect, it } from 'vitest';

import { describeTreeSize } from '../../../src/sidebar/file-count';

const treeOf = (matches: number, files: number, isFiltered: boolean) => ({
  matchCount: () => matches,
  fileCount: () => files,
  isFiltered: () => isFiltered,
});

describe('describeTreeSize', () => {
  it.each([
    [treeOf(1204, 1204, false), '1,204 files'],
    [treeOf(1, 1, false), '1 file'],
    [treeOf(12, 1204, true), '12 of 1,204 files'],
    [treeOf(0, 1204, true), '0 of 1,204 files'],
  ])('describes the tree %#', (tree, text) => {
    expect(describeTreeSize(tree)).toBe(text);
  });
});
