import { type Accessor, createMemo, createSignal, onCleanup, onMount } from 'solid-js';

import {
  fetchPullRequestDiff,
  fetchRepositoryHome,
  ForgeRequestError,
  type RequestFailure,
} from '../forge/client';
import type { CodeLocation } from '../forge/code-location';
import { type Diff, readDiff } from '../forge/diff';
import { watchDiff } from '../forge/diff-page';
import { type DirectoryListing, readDirectoryListing } from '../forge/directory-listing';
import type { ForgePage } from '../forge/page';
import { ROOT_PATH } from '../forge/paths';
import { readLastLocation, writeLastLocation } from './session';

const toFailure = (error: unknown): RequestFailure =>
  error instanceof ForgeRequestError ? error.reason : 'unexpected';

export interface Remote<T> {
  readonly value: Accessor<T | undefined>;
  readonly failure: Accessor<RequestFailure | undefined>;
  readonly retry: () => void;
}

/** Requests a value and keeps the outcome. */
function createRemote<T>(request: (signal: AbortSignal) => Promise<T>): Remote<T> {
  const cancellation = new AbortController();
  onCleanup(() => {
    cancellation.abort();
  });

  const [value, setValue] = createSignal<T>();
  const [failure, setFailure] = createSignal<RequestFailure>();
  const retry = (): void => {
    setFailure(undefined);
    request(cancellation.signal).then(
      (result) => setValue(() => result),
      (error: unknown) => {
        if (!cancellation.signal.aborted) setFailure(toFailure(error));
      },
    );
  };
  retry();
  return { value, failure, retry };
}

const createConstant = <T>(value: T): Remote<T> => ({
  value: () => value,
  failure: () => undefined,
  retry: () => undefined,
});

export interface DiffSource extends Remote<Diff> {
  /** Whether the changes are part of the current page. */
  readonly isOnPage: boolean;
}

/** Follows the changes on the current page. */
function createLiveDiff(initial: Diff, page: ForgePage): DiffSource {
  const [diff, setDiff] = createSignal(initial);
  onMount(() => {
    const cancellation = new AbortController();
    watchDiff(() => {
      setDiff((previous) => readDiff(document, page.repository.link) ?? previous);
    }, cancellation.signal);
    onCleanup(() => {
      cancellation.abort();
    });
  });
  return { ...createConstant(initial), value: diff, isOnPage: true };
}

/** Finds the changes that belong to a page, if it has to do with any. */
export function createDiffSource(page: ForgePage): DiffSource | undefined {
  const diff = page.kind === 'code' ? undefined : readDiff(document, page.repository.link);
  if (diff) return createLiveDiff(diff, page);
  if (page.kind !== 'pull') return undefined;

  const remote = createRemote((signal) =>
    fetchPullRequestDiff(page.repository.link, page.pull, signal),
  );
  return { ...remote, isOnPage: false };
}

/** The part of a repository that the sidebar shows next to a page. */
export interface CodeView {
  /** Missing when the repository has no commits yet. */
  readonly location?: CodeLocation;
  readonly listing?: DirectoryListing;
}

/** Finds out which files belong to a page. Pages without code show what was open before. */
export function createCodeView(page: ForgePage, isPageRead: Accessor<boolean>): Remote<CodeView> {
  const { link } = page.repository;
  if (page.kind === 'code') {
    const { location } = page;
    writeLastLocation(link, location);
    const value = createMemo((): CodeView => {
      const listing = isPageRead() ? readDirectoryListing(document, location.path) : undefined;
      return { location, ...(listing ? { listing } : {}) };
    });
    return { ...createConstant<CodeView>({ location }), value };
  }

  const location = readLastLocation(link);
  if (location) return createConstant({ location });
  return createRemote(async (signal) => {
    const home = await fetchRepositoryHome(link, signal);
    if (home.location) writeLastLocation(link, { ...home.location, path: ROOT_PATH });
    return home;
  });
}
