import type { RepoPath } from '../forge/paths';

/** Something that a Git tree contains. */
export interface TreeEntry {
  readonly path: RepoPath;
  readonly kind: 'file' | 'directory' | 'submodule' | 'symlink';
  /** Where a submodule points to. */
  readonly link?: string;
}
