import { parentPath, type RepoPath, ROOT_PATH } from '../forge/paths';
import type { TreeEntry } from './entry';

/** Lists all directories, including those that only the paths of other entries imply. */
export function listDirectories(entries: Iterable<TreeEntry>): ReadonlySet<RepoPath> {
  const directories = new Set<RepoPath>();
  for (const { path, kind } of entries) {
    let directory = kind === 'directory' ? path : parentPath(path);
    // Everything above a known directory is known as well.
    while (directory !== ROOT_PATH && !directories.has(directory)) {
      directories.add(directory);
      directory = parentPath(directory);
    }
  }
  return directories;
}
