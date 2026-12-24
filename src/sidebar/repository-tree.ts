import { type Accessor, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js';

import {
  fetchDirectory,
  fetchFileList,
  ForgeRequestError,
  type RequestFailure,
} from '../forge/client';
import type { DirectoryListing } from '../forge/directory-listing';
import { ancestorPaths, type CommitId, type RepoPath, ROOT_PATH } from '../forge/paths';
import type { RepositoryLink } from '../forge/repository';
import type { TreeEntry } from '../tree/entry';
import type { PlaceholderRow } from '../tree/rows';
import { readFileList, readListing, writeFileList, writeListing } from './session';

/** Each directory costs the forge a full page, so only a few are requested at a time. */
const MAX_PARALLEL_REQUESTS = 2;

type DirectoryState = PlaceholderRow['kind'];

export interface RepositoryTree {
  readonly entries: Accessor<readonly TreeEntry[]>;
  /** Whether there is nothing to show yet. */
  readonly isLoading: Accessor<boolean>;
  /** Explains why there is nothing to show at all. */
  readonly failure: Accessor<RequestFailure | undefined>;
  /** Whether only the directories are known that the visitor has opened. */
  readonly isPartial: Accessor<boolean>;
  readonly findPlaceholder: (directory: RepoPath) => DirectoryState | undefined;
  /** Looks up what the list of files leaves out of a directory and the ones above it. */
  readonly completeDirectory: (directory: RepoPath) => void;
  readonly retry: () => void;
}

export interface RepositoryTreeSource {
  readonly repository: RepositoryLink;
  readonly commit: CommitId;
  /** Directories that the current page shows. */
  readonly pageListing: Accessor<DirectoryListing | undefined>;
  /** Whether the browser has read the page. Until then, the page may still bring a directory. */
  readonly isPageRead: Accessor<boolean>;
}

const toFailure = (error: unknown): RequestFailure =>
  error instanceof ForgeRequestError ? error.reason : 'unexpected';

const toFileEntry = (path: RepoPath): TreeEntry => ({ path, kind: 'file' });

/** Returns the listed entries that the list of files does not already account for. */
function findUnlistedEntries(
  files: ReadonlySet<RepoPath>,
  directories: ReadonlySet<RepoPath>,
  listing: DirectoryListing,
): TreeEntry[] {
  const isKnown = ({ path, kind }: TreeEntry): boolean =>
    (kind === 'file' && files.has(path)) || (kind === 'directory' && directories.has(path));
  return [...listing.values()].flat().filter((entry) => !isKnown(entry));
}

/**
 * Keeps track of the contents of a repository at one commit.
 *
 * The list of files arrives in one piece and makes the whole tree available at once. It leaves
 * out submodules and vendored files, so directories are completed as the visitor opens them.
 *
 * Some forges withhold the list, for example to keep crawlers out. The tree then consists of the
 * directories alone.
 */
export function createRepositoryTree(source: RepositoryTreeSource): RepositoryTree {
  const { repository, commit } = source;
  const cancellation = new AbortController();
  onCleanup(() => {
    cancellation.abort();
  });

  const [files, setFiles] = createSignal(readFileList(repository, commit));
  const [listFailure, setListFailure] = createSignal<RequestFailure>();
  const [requestedListing, setRequestedListing] = createSignal<DirectoryListing>(
    readListing(repository, commit) ?? new Map(),
  );
  const listing = createMemo<DirectoryListing>(
    () => new Map([...requestedListing(), ...(source.pageListing() ?? [])]),
  );
  const [states, setStates] = createSignal<ReadonlyMap<RepoPath, DirectoryState>>(new Map());

  const fileSet = createMemo(() => new Set(files()));
  const directorySet = createMemo(() => new Set((files() ?? []).flatMap(ancestorPaths)));
  const unlistedEntries = createMemo(
    () => findUnlistedEntries(fileSet(), directorySet(), listing()),
    [],
    // The listing only ever grows. Most directories add nothing, and the tree can stay as it is.
    { equals: (previous, next) => previous.length === next.length },
  );
  const entries = createMemo(() => {
    const unlisted = unlistedEntries();
    const replaced = new Set(unlisted.map(({ path }) => path));
    const listed = (files() ?? []).filter((path) => !replaced.has(path));
    return [...listed.map(toFileEntry), ...unlisted];
  });

  const setDirectoryState = (directory: RepoPath, state: DirectoryState | undefined): void => {
    setStates((previous) => {
      const next = new Map(previous);
      if (state) next.set(directory, state);
      else next.delete(directory);
      return next;
    });
  };

  const loadDirectory = async (directory: RepoPath): Promise<void> => {
    try {
      const found = await fetchDirectory(repository, commit, directory, cancellation.signal);
      setRequestedListing((previous) => new Map([...previous, ...found]));
      setDirectoryState(directory, undefined);
      writeListing(repository, commit, listing());
    } catch (error) {
      if (cancellation.signal.aborted) return;
      console.warn('complete directory:', error);
      setDirectoryState(directory, 'failed');
    }
  };

  const queue: RepoPath[] = [];
  const takeFromQueue = (): RepoPath | undefined => {
    const directory = queue.shift();
    if (directory === undefined || !listing().has(directory)) return directory;
    // The page has brought this one in the meantime.
    setDirectoryState(directory, undefined);
    return takeFromQueue();
  };

  let runningRequests = 0;
  const startRequests = (): void => {
    if (!source.isPageRead() || runningRequests >= MAX_PARALLEL_REQUESTS) return;
    const directory = takeFromQueue();
    if (directory === undefined) return;

    runningRequests += 1;
    void loadDirectory(directory).then(() => {
      runningRequests -= 1;
      startRequests();
    });
    startRequests();
  };

  createEffect(on(source.isPageRead, startRequests));

  const requestDirectory = (directory: RepoPath): void => {
    if (listing().has(directory) || states().has(directory)) return;
    setDirectoryState(directory, 'loading');
    queue.push(directory);
    startRequests();
  };

  const completeDirectory = (directory: RepoPath): void => {
    [ROOT_PATH, ...ancestorPaths(directory), directory].forEach(requestDirectory);
  };

  const loadFiles = async (): Promise<void> => {
    try {
      const paths = await fetchFileList(repository, commit, cancellation.signal);
      setFiles(paths);
      setListFailure(undefined);
      writeFileList(repository, commit, paths);
    } catch (error) {
      if (cancellation.signal.aborted) return;
      console.warn('list files:', error);
      setListFailure(toFailure(error));
      completeDirectory(ROOT_PATH);
    }
  };

  const retry = (): void => {
    const failed = [...states()].filter(([, state]) => state === 'failed').map(([path]) => path);
    failed.forEach((path) => {
      setDirectoryState(path, undefined);
      requestDirectory(path);
    });
    if (listFailure()) void loadFiles();
  };

  if (!files()) void loadFiles();

  const isRootKnown = (): boolean => listing().has(ROOT_PATH);
  const hasRootFailed = (): boolean => !isRootKnown() && states().get(ROOT_PATH) === 'failed';

  return {
    entries,
    isLoading: () =>
      files() === undefined &&
      (listFailure() === undefined || (!isRootKnown() && !hasRootFailed())),
    failure: () => (hasRootFailed() ? listFailure() : undefined),
    isPartial: () => listFailure() !== undefined && isRootKnown(),
    findPlaceholder: (directory) => states().get(directory),
    completeDirectory,
    retry,
  };
}
