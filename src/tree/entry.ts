import type { RepoPath } from '../forge/paths';

/** Something that a Git tree contains. */
export interface TreeEntry {
  readonly path: RepoPath;
  readonly kind: 'file' | 'directory' | 'submodule' | 'symlink';
  /** Where a submodule points to. */
  readonly link?: string;
}

const isFile = ({ kind }: TreeEntry): boolean => kind === 'file' || kind === 'symlink';

export const countFiles = (entries: readonly TreeEntry[]): number => entries.filter(isFile).length;
