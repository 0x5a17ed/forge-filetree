import { type Accessor, batch, createMemo, createSignal } from 'solid-js';

import { ancestorPaths, type RepoPath } from '../forge/paths';
import { listDirectories } from '../tree/directories';
import { countFiles, type TreeEntry } from '../tree/entry';
import { createExpansion, expandAll, isExpanded, toggleExpansion } from '../tree/expansion';
import { filterEntries, type FilterTerms, findFirstFile, parseFilter } from '../tree/filter';
import { buildTree, type DirectoryNode, type TreeNode } from '../tree/node';
import { listRows, type RowOptions, type TreeRow } from '../tree/rows';
import { readExpansion, readTreeScroll, writeExpansion, writeTreeScroll } from './session';

export interface TreeStateOptions {
  /** Identifies the tree, so that the next page can restore its state. */
  readonly id: string;
  readonly entries: Accessor<readonly TreeEntry[]>;
  readonly mergeDirectories: Accessor<boolean>;
  readonly isOpenByDefault: boolean;
  readonly findPlaceholder?: RowOptions['findPlaceholder'];
}

export interface TreeState {
  readonly rows: Accessor<readonly TreeRow[]>;
  readonly terms: Accessor<FilterTerms>;
  readonly filter: Accessor<string>;
  readonly setFilter: (text: string) => void;
  readonly isFiltered: Accessor<boolean>;
  /** The number of files that match the filter. Without a filter, these are all files. */
  readonly matchCount: Accessor<number>;
  /** The number of files, no matter whether the filter hides them. */
  readonly fileCount: Accessor<number>;
  readonly findFirstFile: () => TreeNode | undefined;
  readonly isExpanded: (directory: DirectoryNode) => boolean;
  readonly toggle: (directory: DirectoryNode) => void;
  /** The number of directories, no matter whether the filter hides them. */
  readonly directoryCount: Accessor<number>;
  readonly expandAll: () => void;
  readonly collapseAll: () => void;
  /** Opens the directories that lead to a path, including the path itself if it is one. */
  readonly reveal: (path: RepoPath, options: { readonly isDirectory: boolean }) => void;
  readonly initialScroll: number | undefined;
  readonly saveScroll: (scroll: number) => void;
}

/** Turns entries into rows and keeps track of the filter and of open directories. */
export function createTreeState(options: TreeStateOptions): TreeState {
  const { id } = options;
  const [filter, setFilterText] = createSignal('');
  const [expansion, setExpansion] = createSignal(
    readExpansion(id) ?? createExpansion(options.isOpenByDefault),
  );
  // Filtering opens everything. What the visitor closes meanwhile is only of interest until the
  // filter changes.
  const [filterExpansion, setFilterExpansion] = createSignal(createExpansion(true));

  const terms = createMemo(() => parseFilter(filter()));
  const isFiltered = (): boolean => terms().length > 0;
  const matches = createMemo(() => filterEntries(options.entries(), terms()));
  const nodes = createMemo(() =>
    buildTree(matches(), { mergeDirectories: options.mergeDirectories() }),
  );
  const directories = createMemo(() => listDirectories(options.entries()));
  const isNodeExpanded = (directory: DirectoryNode): boolean =>
    isExpanded(isFiltered() ? filterExpansion() : expansion(), directory.path);
  const rows = createMemo(() =>
    listRows(nodes(), {
      isExpanded: isNodeExpanded,
      ...(options.findPlaceholder && !isFiltered()
        ? { findPlaceholder: options.findPlaceholder }
        : {}),
    }),
  );

  const updateExpansion = (update: (previous: ReturnType<typeof expansion>) => typeof previous) => {
    if (isFiltered()) setFilterExpansion(update);
    else writeExpansion(id, setExpansion(update));
  };

  return {
    rows,
    terms,
    filter,
    setFilter: (text) => {
      batch(() => {
        setFilterText(text);
        setFilterExpansion(createExpansion(true));
      });
    },
    isFiltered,
    matchCount: createMemo(() => countFiles(matches())),
    fileCount: createMemo(() => countFiles(options.entries())),
    findFirstFile: () => findFirstFile(nodes()),
    isExpanded: isNodeExpanded,
    toggle: (directory) => {
      updateExpansion((previous) => toggleExpansion(previous, directory.path));
    },
    directoryCount: () => directories().size,
    expandAll: () => {
      // Directories that turn up later follow the default of the tree. Opening them as well could
      // go on without an end in a repository, because each of them can reveal further ones.
      const isOpenEnded = options.isOpenByDefault || isFiltered();
      updateExpansion((previous) =>
        isOpenEnded ? createExpansion(true) : expandAll(previous, [...directories()]),
      );
    },
    collapseAll: () => {
      updateExpansion(() => createExpansion(false));
    },
    reveal: (path, { isDirectory }) => {
      const directories = [...ancestorPaths(path), ...(isDirectory ? [path] : [])];
      writeExpansion(
        id,
        setExpansion((previous) => expandAll(previous, directories)),
      );
    },
    initialScroll: readTreeScroll(id),
    saveScroll: (scroll) => {
      writeTreeScroll(id, scroll);
    },
  };
}
