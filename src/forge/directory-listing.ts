import type { TreeEntry } from '../tree/entry';
import { ancestorPaths, baseName, joinPath, parentPath, type RepoPath, toRepoPath } from './paths';

/** The complete contents of one or more directories, keyed by directory. */
export type DirectoryListing = ReadonlyMap<RepoPath, readonly TreeEntry[]>;

/** Maps the icon next to an entry to its kind. Everything else is an ordinary file. */
const KIND_BY_ICON = [
  ['.octicon-file-directory-fill', 'directory'],
  ['.octicon-file-submodule', 'submodule'],
  ['.octicon-file-symlink-file', 'symlink'],
  ['.octicon-file-directory-symlink', 'symlink'],
] as const;

const readKind = (row: Element): TreeEntry['kind'] =>
  KIND_BY_ICON.find(([selector]) => row.querySelector(selector))?.[1] ?? 'file';

/**
 * Reads how deep a directory link jumps.
 *
 * Forgejo links straight to `a/b/c` when `a` and `a/b` contain nothing but one directory each.
 */
const readJumpTarget = (row: Element, directory: RepoPath, name: string): RepoPath =>
  joinPath(directory, row.querySelector('.name a')?.getAttribute('title') ?? name);

function readEntry(row: Element, directory: RepoPath): TreeEntry {
  const name = row.getAttribute('data-entryname') ?? '';
  const kind = readKind(row);
  const link =
    kind === 'submodule' ? row.querySelector('.name a')?.getAttribute('href') : undefined;
  return { path: joinPath(directory, name), kind, ...(link ? { link } : {}) };
}

/** Lists the directories that a jumping link skips. Each one holds exactly one directory. */
function readSkippedDirectories(
  row: Element,
  entry: TreeEntry,
): [directory: RepoPath, entries: TreeEntry[]][] {
  const directory = parentPath(entry.path);
  const target = readJumpTarget(row, directory, baseName(entry.path));
  return [...ancestorPaths(target), target]
    .filter((path) => path.startsWith(`${entry.path}/`))
    .map((path) => [parentPath(path), [{ path, kind: 'directory' }]]);
}

/** Reads the table of files that a directory page shows, if there is one. */
export function readDirectoryListing(
  page: Document,
  directory: RepoPath,
): DirectoryListing | undefined {
  const table = page.querySelector('#repo-files-table');
  if (!table) return undefined;

  const rows = [...table.querySelectorAll('tr[data-entryname]')].map((row) => ({
    row,
    entry: readEntry(row, directory),
  }));
  const skipped = rows
    .filter(({ entry }) => entry.kind === 'directory')
    .flatMap(({ row, entry }) => readSkippedDirectories(row, entry));

  return new Map([[toRepoPath(directory), rows.map(({ entry }) => entry)], ...skipped]);
}
