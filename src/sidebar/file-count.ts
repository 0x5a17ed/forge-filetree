import type { Diff } from '../forge/diff';
import type { TreeState } from './tree-state';

const numberFormat = new Intl.NumberFormat('en');

/** Counts the changed files. A plus sign tells that the page has not named all of them yet. */
export const describeFileCount = ({ files, isIncomplete }: Diff): string =>
  `${files.length}${isIncomplete ? '+' : ''}`;

/** Tells how many files a tree contains and, while a filter is active, how many of them match. */
export function describeTreeSize(
  tree: Pick<TreeState, 'isFiltered' | 'matchCount' | 'fileCount'>,
): string {
  const total = tree.fileCount();
  const files = `${numberFormat.format(total)} ${total === 1 ? 'file' : 'files'}`;
  return tree.isFiltered() ? `${numberFormat.format(tree.matchCount())} of ${files}` : files;
}
