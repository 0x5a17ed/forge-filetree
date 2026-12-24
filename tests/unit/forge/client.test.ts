import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchDirectory,
  fetchFileList,
  fetchPullRequestDiff,
  fetchRepositoryHome,
  ForgeRequestError,
} from '../../../src/forge/client';
import { type CommitId, ROOT_PATH } from '../../../src/forge/paths';
import type { RepositoryLink } from '../../../src/forge/repository';
import { readFixture } from '../fixtures';

const REPOSITORY = '/dev/demo' as RepositoryLink;
const COMMIT = '9f7d4160ce' as CommitId;

function createAnswer(
  body: string,
  init: ResponseInit = {},
  url = 'http://localhost/dev/demo',
): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, 'url', { value: url });
  return response;
}

const answerWith = (...answer: Parameters<typeof createAnswer>) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(createAnswer(...answer));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fetchFileList', () => {
  it('requests an immutable list with the session of the visitor', async () => {
    const fetch = answerWith('["a.ts","src/b.ts"]');
    await expect(fetchFileList(REPOSITORY, COMMIT)).resolves.toEqual(['a.ts', 'src/b.ts']);

    const [url, options] = fetch.mock.calls[0] ?? [];
    expect((url as URL).pathname).toBe('/dev/demo/tree-list/commit/9f7d4160ce');
    expect(options?.credentials).toBe('same-origin');
    expect(options?.cache).toBe('force-cache');
  });

  it('does not trust an old error', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(createAnswer('["a.ts"]'));
    await expect(fetchFileList(REPOSITORY, COMMIT)).resolves.toEqual(['a.ts']);
    expect(fetch.mock.calls.map(([, options]) => options?.cache)).toEqual([
      'force-cache',
      'reload',
    ]);
  });

  it.each([
    [401, 'denied'],
    [403, 'denied'],
    [404, 'missing'],
    [429, 'unexpected'],
    [500, 'server'],
  ])('explains status %i as %s', async (status, reason) => {
    answerWith('', { status });
    await expect(fetchFileList(REPOSITORY, COMMIT)).rejects.toMatchObject({ reason });
  });

  it.each(['<html></html>', '{"a":1}', '[1,2]', 'null'])('rejects %j', async (body) => {
    answerWith(body);
    await expect(fetchFileList(REPOSITORY, COMMIT)).rejects.toMatchObject({
      reason: 'unexpected',
    });
  });

  it('does not trust an old answer that makes no sense', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(createAnswer('<html></html>'))
      .mockResolvedValueOnce(createAnswer('["a.ts"]'));
    await expect(fetchFileList(REPOSITORY, COMMIT)).resolves.toEqual(['a.ts']);
  });

  it('notices an expired session', async () => {
    answerWith('<html></html>', {}, 'http://localhost/user/login');
    await expect(fetchFileList(REPOSITORY, COMMIT)).rejects.toMatchObject({ reason: 'denied' });
  });

  it('notices a lost connection and keeps the cause', async () => {
    const cause = new TypeError('Failed to fetch');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(cause);
    const failure = fetchFileList(REPOSITORY, COMMIT);
    await expect(failure).rejects.toBeInstanceOf(ForgeRequestError);
    await expect(failure).rejects.toMatchObject({ reason: 'offline', cause });
  });
});

describe('pages', () => {
  it('provide the contents of a directory', async () => {
    const fetch = answerWith(readFixture('17', 'home'));
    const listing = await fetchDirectory(REPOSITORY, COMMIT, ROOT_PATH);
    expect(listing.get(ROOT_PATH)?.map(({ path }) => path)).toContain('.github');
    expect((fetch.mock.calls[0]?.[0] as URL).pathname).toBe('/dev/demo/src/commit/9f7d4160ce');
  });

  it('are rejected when they have no table of files', async () => {
    answerWith(readFixture('17', 'issues'));
    await expect(fetchDirectory(REPOSITORY, COMMIT, ROOT_PATH)).rejects.toMatchObject({
      reason: 'unexpected',
    });
  });

  it('provide the default branch', async () => {
    answerWith(readFixture('17', 'home'));
    const home = await fetchRepositoryHome(REPOSITORY);
    expect(home.location?.ref).toEqual({ type: 'branch', name: 'main' });
  });

  it('reveal that a repository is empty', async () => {
    answerWith(readFixture('17', 'empty'));
    await expect(fetchRepositoryHome(REPOSITORY)).resolves.toEqual({});
  });

  it('provide the changes of a pull request', async () => {
    const fetch = answerWith(readFixture('17', 'files'));
    const pull = { number: 1, title: '', link: '/dev/demo/pulls/1' };
    const diff = await fetchPullRequestDiff(REPOSITORY, pull);
    expect(diff.files).toHaveLength(16);
    expect((fetch.mock.calls[0]?.[0] as URL).pathname).toBe('/dev/demo/pulls/1/files');
  });
});
