import { baseName, parentPath, type RepoPath, ROOT_PATH } from '../forge/paths';
import type { TreeEntry } from './entry';

interface NodePosition {
  readonly path: RepoPath;
  /** The text of the row. It spans several names when directories were merged into one row. */
  readonly label: string;
  /** The number of directory rows above this one. */
  readonly depth: number;
}

export interface FileNode extends NodePosition {
  readonly kind: Exclude<TreeEntry['kind'], 'directory'>;
  readonly link?: string;
}

export interface DirectoryNode extends NodePosition {
  readonly kind: 'directory';
  readonly children: readonly TreeNode[];
}

export type TreeNode = FileNode | DirectoryNode;

export interface TreeOptions {
  /** Shows a chain of directories without other contents as a single row. */
  readonly mergeDirectories: boolean;
}

interface DirectoryDraft {
  readonly path: RepoPath;
  readonly directories: Map<string, DirectoryDraft>;
  readonly leaves: Map<string, TreeEntry>;
}

/** Orders names the way people expect, so that `file2` comes before `file10`. */
const nameOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'variant' });

const sortByName = <T>(items: ReadonlyMap<string, T>): [string, T][] =>
  [...items].sort(([a], [b]) => nameOrder.compare(a, b));

/** Sorts entries into their directories. Directories may be implied by the paths of files. */
function draftTree(entries: Iterable<TreeEntry>): DirectoryDraft {
  const createDraft = (path: RepoPath): DirectoryDraft => ({
    path,
    directories: new Map(),
    leaves: new Map(),
  });
  const root = createDraft(ROOT_PATH);
  const drafts = new Map([[ROOT_PATH, root]]);

  const ensureDirectory = (path: RepoPath): DirectoryDraft => {
    const known = drafts.get(path);
    if (known) return known;

    const draft = createDraft(path);
    drafts.set(path, draft);
    ensureDirectory(parentPath(path)).directories.set(baseName(path), draft);
    return draft;
  };

  for (const entry of entries) {
    if (entry.kind === 'directory') ensureDirectory(entry.path);
    else ensureDirectory(parentPath(entry.path)).leaves.set(baseName(entry.path), entry);
  }
  return root;
}

const findOnlyDirectory = ({ directories, leaves }: DirectoryDraft): DirectoryDraft | undefined =>
  directories.size === 1 && leaves.size === 0 ? [...directories.values()][0] : undefined;

/** Follows a chain of directories down to the first one with contents worth showing. */
function followChain(draft: DirectoryDraft): DirectoryDraft {
  const next = findOnlyDirectory(draft);
  return next ? followChain(next) : draft;
}

function finishDirectory(
  draft: DirectoryDraft,
  name: string,
  depth: number,
  options: TreeOptions,
): DirectoryNode {
  const target = options.mergeDirectories ? followChain(draft) : draft;
  return {
    kind: 'directory',
    path: target.path,
    label: name + target.path.slice(draft.path.length),
    depth,
    children: finishChildren(target, depth + 1, options),
  };
}

const finishChildren = (draft: DirectoryDraft, depth: number, options: TreeOptions): TreeNode[] => [
  ...sortByName(draft.directories).map(([name, directory]) =>
    finishDirectory(directory, name, depth, options),
  ),
  ...sortByName(draft.leaves).map(([name, { path, kind, link }]) => ({
    kind: kind as FileNode['kind'],
    path,
    label: name,
    depth,
    ...(link === undefined ? {} : { link }),
  })),
];

/** Arranges entries as a tree with directories first and everything sorted by name. */
export const buildTree = (entries: Iterable<TreeEntry>, options: TreeOptions): TreeNode[] =>
  finishChildren(draftTree(entries), 0, options);
