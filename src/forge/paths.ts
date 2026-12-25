/** A slash-separated path inside a repository, without a leading or trailing slash. */
export type RepoPath = string & { readonly __brand: 'RepoPath' };

/** The full or abbreviated hash of a commit. */
export type CommitId = string & { readonly __brand: 'CommitId' };

export const ROOT_PATH = '' as RepoPath;

const COMMIT_ID_PATTERN = /^[0-9a-f]{7,64}$/;

export const parseCommitId = (text: string): CommitId | undefined =>
  COMMIT_ID_PATTERN.test(text) ? (text as CommitId) : undefined;

/** Normalizes a path by dropping empty segments such as the ones around a leading slash. */
export const toRepoPath = (path: string): RepoPath =>
  path.split('/').filter(Boolean).join('/') as RepoPath;

export const joinPath = (directory: RepoPath, name: string): RepoPath =>
  directory === ROOT_PATH ? toRepoPath(name) : toRepoPath(`${directory}/${name}`);

/** Returns the directory that contains the path. Top-level entries live in the root path. */
export const parentPath = (path: RepoPath): RepoPath =>
  path.slice(0, Math.max(path.lastIndexOf('/'), 0)) as RepoPath;

export const baseName = (path: RepoPath): string => path.slice(path.lastIndexOf('/') + 1);

/** Lists the directories above a path from the outermost to the innermost one. */
export function ancestorPaths(path: RepoPath): RepoPath[] {
  const parent = parentPath(path);
  return parent === ROOT_PATH ? [] : [...ancestorPaths(parent), parent];
}

/** Escapes a path for use in a URL while keeping its slashes. */
export const encodePath = (path: string): string =>
  path.split('/').map(encodeURIComponent).join('/');
