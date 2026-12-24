import type { CodeLocation } from '../forge/code-location';
import type { DirectoryListing } from '../forge/directory-listing';
import { type CommitId, parseCommitId, type RepoPath, ROOT_PATH, toRepoPath } from '../forge/paths';
import type { RepositoryLink } from '../forge/repository';
import { toRecord } from '../settings/record';
import type { TreeEntry } from '../tree/entry';
import { createExpansion, type Expansion } from '../tree/expansion';

/**
 * Carries the state of the sidebar from page to page within one tab.
 *
 * Forgejo loads a full page for every file. The session storage of the page is the only storage
 * that a new page can read before the browser paints it, which keeps the sidebar from flickering.
 * It holds nothing that the page could not request itself and it ends with the tab.
 */

const PREFIX = 'forge-file-tree:';
const TREE_PREFIX = `${PREFIX}tree:`;

/** Larger values stay out of the storage, because the page shares the same limited space. */
const MAX_VALUE_LENGTH = 2_000_000;

type Parse<T> = (value: unknown) => T | undefined;

function read<T>(key: string, parse: Parse<T>): T | undefined {
  try {
    const text = sessionStorage.getItem(PREFIX + key);
    return text === null ? undefined : parse(JSON.parse(text));
  } catch {
    // The page may have written the value, or the storage may be disabled.
    return undefined;
  }
}

function tryWrite(key: string, text: string): boolean {
  try {
    sessionStorage.setItem(PREFIX + key, text);
    return true;
  } catch {
    return false;
  }
}

function dropTrees(): void {
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(TREE_PREFIX))
    .forEach((key) => {
      sessionStorage.removeItem(key);
    });
}

/** Stores a value on a best-effort basis. Everything in the session can be restored without it. */
function write(key: string, value: unknown): void {
  const text = JSON.stringify(value);
  if (text.length > MAX_VALUE_LENGTH || tryWrite(key, text)) return;
  dropTrees();
  tryWrite(key, text);
}

const remove = (key: string): void => {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Without a storage there is nothing to remove.
  }
};

const parsePaths: Parse<RepoPath[]> = (value) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? value.map(toRepoPath)
    : undefined;

const parseNumber: Parse<number> = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const ENTRY_KINDS: readonly unknown[] = [
  'file',
  'directory',
  'submodule',
  'symlink',
] satisfies TreeEntry['kind'][];

function isTreeEntry(value: unknown): value is TreeEntry {
  const { path, kind, link } = toRecord(value);
  return (
    typeof path === 'string' &&
    ENTRY_KINDS.includes(kind) &&
    (link === undefined || typeof link === 'string')
  );
}

const parseListing: Parse<DirectoryListing> = (value) => {
  if (!Array.isArray(value)) return undefined;
  const isListed = (item: unknown): item is [string, TreeEntry[]] =>
    Array.isArray(item) &&
    typeof item[0] === 'string' &&
    Array.isArray(item[1]) &&
    item[1].every(isTreeEntry);
  return value.every(isListed)
    ? new Map(value.map(([directory, entries]) => [toRepoPath(directory), entries]))
    : undefined;
};

const parseLocation: Parse<CodeLocation> = (value) => {
  const { ref, commit } = toRecord(value);
  const { type, name } = toRecord(ref);
  const id = typeof commit === 'string' ? parseCommitId(commit) : undefined;
  if (!id || typeof name !== 'string') return undefined;
  if (type !== 'branch' && type !== 'tag' && type !== 'commit') return undefined;
  return { ref: { type, name }, commit: id, path: ROOT_PATH };
};

/** The space that the sidebar took up on the previous page. */
export interface DockedSpace {
  readonly repository: string;
  readonly width: number;
}

const parseDockedSpace: Parse<DockedSpace> = (value) => {
  const { repository, width } = toRecord(value);
  return typeof repository === 'string' && typeof width === 'number'
    ? { repository, width }
    : undefined;
};

export const readDockedSpace = (): DockedSpace | undefined => read('docked', parseDockedSpace);

export function writeDockedSpace(space: DockedSpace | undefined): void {
  if (space) write('docked', space);
  else remove('docked');
}

/** The branch, tag or commit that the visitor looked at last. */
export const readLastLocation = (repository: RepositoryLink): CodeLocation | undefined =>
  read(`location:${repository}`, parseLocation);

export const writeLastLocation = (repository: RepositoryLink, location: CodeLocation): void => {
  write(`location:${repository}`, location);
};

const parseExpansion: Parse<Expansion> = (value) => {
  const { isOpenByDefault, exceptions } = toRecord(value);
  const paths = parsePaths(exceptions);
  return typeof isOpenByDefault === 'boolean' && paths
    ? createExpansion(isOpenByDefault, paths)
    : undefined;
};

/** The state of a tree is identified by what the tree belongs to, such as a repository. */
export const readExpansion = (id: string): Expansion | undefined =>
  read(`expansion:${id}`, parseExpansion);

export const writeExpansion = (id: string, expansion: Expansion): void => {
  write(`expansion:${id}`, { ...expansion, exceptions: [...expansion.exceptions] });
};

export const readTreeScroll = (id: string): number | undefined => read(`scroll:${id}`, parseNumber);

export const writeTreeScroll = (id: string, scroll: number): void => {
  write(`scroll:${id}`, scroll);
};

const treeKey = (repository: RepositoryLink, commit: CommitId, part: string): string =>
  `tree:${part}:${repository}@${commit}`;

/** The files of a commit. They never change, so there is no need to check for updates. */
export const readFileList = (
  repository: RepositoryLink,
  commit: CommitId,
): RepoPath[] | undefined => read(treeKey(repository, commit, 'files'), parsePaths);

export const writeFileList = (
  repository: RepositoryLink,
  commit: CommitId,
  files: readonly RepoPath[],
): void => {
  write(treeKey(repository, commit, 'files'), files);
};

export const readListing = (
  repository: RepositoryLink,
  commit: CommitId,
): DirectoryListing | undefined => read(treeKey(repository, commit, 'listing'), parseListing);

export const writeListing = (
  repository: RepositoryLink,
  commit: CommitId,
  listing: DirectoryListing,
): void => {
  write(treeKey(repository, commit, 'listing'), [...listing]);
};
