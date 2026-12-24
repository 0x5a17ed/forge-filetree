import { type CodeLocation, readCodeLocation } from './code-location';
import { type Diff, readDiff } from './diff';
import { type DirectoryListing, readDirectoryListing } from './directory-listing';
import type { PullRequest } from './page';
import { type CommitId, type RepoPath, ROOT_PATH, toRepoPath } from './paths';
import { fileListLink, type RepositoryLink, sourceLink } from './repository';

export type RequestFailure = 'offline' | 'denied' | 'missing' | 'server' | 'unexpected';

/** A request to the forge that did not deliver what was asked for. */
export class ForgeRequestError extends Error {
  override readonly name = 'ForgeRequestError';

  constructor(
    readonly reason: RequestFailure,
    link: string,
    options?: ErrorOptions,
  ) {
    super(`request "${link}": ${reason}`, options);
  }
}

function classifyStatus(status: number): RequestFailure {
  if (status === 401 || status === 403) return 'denied';
  if (status === 404) return 'missing';
  return status >= 500 ? 'server' : 'unexpected';
}

interface RequestOptions {
  readonly signal?: AbortSignal | undefined;
  readonly cache?: RequestCache;
}

/**
 * Requests a page with the session of the visitor.
 *
 * The sidebar deliberately uses the same pages as the visitor. The REST API of Forgejo ignores
 * the session, so it would require an access token to show a private repository.
 */
async function request(link: string, options: RequestOptions = {}): Promise<Response> {
  const { signal, cache = 'default' } = options;
  let response: Response;
  try {
    response = await fetch(new URL(link, location.origin), {
      credentials: 'same-origin',
      cache,
      signal: signal ?? null,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ForgeRequestError('offline', link, { cause });
  }

  if (!response.ok) throw new ForgeRequestError(classifyStatus(response.status), link);
  // Forgejo answers with its sign-in page once the session has expired.
  if (new URL(response.url).pathname.endsWith('/user/login')) {
    throw new ForgeRequestError('denied', link);
  }
  return response;
}

/**
 * Requests something that never changes, such as the files of a commit.
 *
 * Forgejo makes browsers ask again every time. This would repeat a download of several megabytes
 * on every page of a large repository.
 */
async function requestImmutable<T>(
  link: string,
  read: (response: Response) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  const attempt = async (cache: RequestCache): Promise<T> =>
    read(await request(link, { signal, cache }));
  try {
    return await attempt('force-cache');
  } catch (error) {
    const isAnswer = error instanceof ForgeRequestError && error.reason !== 'offline';
    if (!isAnswer) throw error;
    // Only good answers stay the same. This one may be from before the visitor signed in.
    return attempt('reload');
  }
}

async function requestDocument(link: string, signal?: AbortSignal): Promise<Document> {
  const response = await request(link, { signal });
  return new DOMParser().parseFromString(await response.text(), 'text/html');
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Lists the files of a commit in a single request.
 *
 * Forgejo leaves out submodules and everything that it considers to be vendored, for example
 * `.github`, `dist` and `vendor`. Use {@link fetchDirectory} to learn about those.
 */
export async function fetchFileList(
  repository: RepositoryLink,
  commit: CommitId,
  signal?: AbortSignal,
): Promise<RepoPath[]> {
  const link = fileListLink(repository, commit);
  const readPaths = async (response: Response): Promise<RepoPath[]> => {
    const paths: unknown = await response.json().catch(() => undefined);
    if (!isStringArray(paths)) throw new ForgeRequestError('unexpected', link);
    return paths.map(toRepoPath);
  };
  return requestImmutable(link, readPaths, signal);
}

/** Lists everything that a directory contains. */
export async function fetchDirectory(
  repository: RepositoryLink,
  commit: CommitId,
  directory: RepoPath,
  signal?: AbortSignal,
): Promise<DirectoryListing> {
  const link = sourceLink(repository, { type: 'commit', name: commit }, directory);
  const listing = readDirectoryListing(await requestDocument(link, signal), directory);
  if (!listing) throw new ForgeRequestError('unexpected', link);
  return listing;
}

export interface RepositoryHome {
  /** Missing when the repository has no commits yet. */
  readonly location?: CodeLocation;
  readonly listing?: DirectoryListing;
}

/** Looks up the default branch of a repository. */
export async function fetchRepositoryHome(
  repository: RepositoryLink,
  signal?: AbortSignal,
): Promise<RepositoryHome> {
  const page = await requestDocument(repository, signal);
  const location = readCodeLocation(page);
  const listing = readDirectoryListing(page, ROOT_PATH);
  return { ...(location ? { location } : {}), ...(listing ? { listing } : {}) };
}

/** Loads the changes of a pull request from its page with the changed files. */
export async function fetchPullRequestDiff(
  repository: RepositoryLink,
  pull: PullRequest,
  signal?: AbortSignal,
): Promise<Diff> {
  const link = `${pull.link}/files`;
  const diff = readDiff(await requestDocument(link, signal), repository);
  if (!diff) throw new ForgeRequestError('unexpected', link);
  return diff;
}
