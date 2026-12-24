import type { Diff } from '../forge/diff';

/** Counts the changed files. A plus sign tells that the page has not named all of them yet. */
export const describeFileCount = ({ files, isIncomplete }: Diff): string =>
  `${files.length}${isIncomplete ? '+' : ''}`;
