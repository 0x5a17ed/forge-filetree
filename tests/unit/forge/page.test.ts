import { describe, expect, it } from 'vitest';

import type { CodeLocation } from '../../../src/forge/code-location';
import { isForgeDocument, predictForgePage, readForgePage } from '../../../src/forge/page';
import type { RepositoryLink } from '../../../src/forge/repository';
import { FORGEJO_VERSIONS, loadFixture, parseHtml, readFixture } from '../fixtures';

const REPOSITORY = { link: '/dev/demo', owner: 'dev', name: 'demo' };

describe.each(FORGEJO_VERSIONS)('pages of Forgejo %s', (version) => {
  it('recognizes the forge', () => {
    expect(isForgeDocument(loadFixture(version, 'home'))).toBe(true);
  });

  it('reads the home page of a repository', () => {
    expect(readForgePage(loadFixture(version, 'home'), '/dev/demo')).toEqual({
      kind: 'code',
      repository: REPOSITORY,
      location: { ref: { type: 'branch', name: 'main' }, commit: '9f7d4160ce', path: '' },
    });
  });

  it('separates a branch with slashes from the path', () => {
    const page = loadFixture(version, 'dir');
    expect(readForgePage(page, '/dev/demo/src/branch/feature/slashed/name/src')).toMatchObject({
      kind: 'code',
      location: { ref: { type: 'branch', name: 'feature/slashed/name' }, path: 'src' },
    });
  });

  it('reads the path of a file', () => {
    const page = loadFixture(version, 'file');
    expect(readForgePage(page, '/dev/demo/src/branch/main/src/index.ts')).toMatchObject({
      kind: 'code',
      location: { path: 'src/index.ts' },
    });
  });

  it.each(['/dev/demo/pulls/1', '/dev/demo/pulls/1/files', '/dev/demo/pulls/1/commits/abc'])(
    'recognizes a pull request at %s',
    (pathname) => {
      expect(readForgePage(loadFixture(version, 'pull'), pathname)).toEqual({
        kind: 'pull',
        repository: REPOSITORY,
        pull: { number: 1, title: 'Rework the tree & <things>', link: '/dev/demo/pulls/1' },
      });
    },
  );

  it.each(['/dev/demo/issues', '/dev/demo/pulls', '/dev/demo/settings'])(
    'has no code to offer at %s',
    (pathname) => {
      expect(readForgePage(loadFixture(version, 'issues'), pathname)).toEqual({
        kind: 'other',
        repository: REPOSITORY,
      });
    },
  );

  it.each(['/dev/demo/commit/9f7d4160ce', '/dev/demo/compare/main...pr'])(
    'recognizes a comparison at %s',
    (pathname) => {
      expect(readForgePage(loadFixture(version, 'files'), pathname)?.kind).toBe('comparison');
    },
  );

  it('copes with a repository without commits', () => {
    expect(readForgePage(loadFixture(version, 'empty'), '/dev/empty')?.kind).toBe('other');
  });

  it('supports forges in a sub-path', () => {
    const html = readFixture(version, 'issues').replaceAll('href="/dev', 'href="/git/dev');
    const page = readForgePage(parseHtml(html), '/git/dev/demo/pulls/12/files');
    expect(page).toMatchObject({
      kind: 'pull',
      repository: { link: '/git/dev/demo' },
      pull: { number: 12, link: '/git/dev/demo/pulls/12' },
    });
  });
});

describe('other pages', () => {
  const page = parseHtml('<title>Blog</title><script>window.config = {}</script>');

  it('are not mistaken for a forge', () => {
    expect(isForgeDocument(page)).toBe(false);
  });

  it('do not describe a repository', () => {
    expect(readForgePage(page, '/dev/demo')).toBeUndefined();
  });
});

describe('predictForgePage', () => {
  const repository = { link: '/dev/demo' as RepositoryLink, owner: 'dev', name: 'demo' };
  const last = {
    ref: { type: 'branch', name: 'feature/slashed/name' },
    commit: '9f7d4160ce',
    path: 'README.md',
  } as CodeLocation;

  it.each([
    ['/dev/demo', ''],
    ['/dev/demo/src/branch/feature/slashed/name', ''],
    ['/dev/demo/src/branch/feature/slashed/name/', ''],
    ['/dev/demo/src/branch/feature/slashed/name/src/index.ts', 'src/index.ts'],
    ['/dev/demo/blame/branch/feature/slashed/name/src/index.ts', 'src/index.ts'],
    [
      '/dev/demo/src/branch/feature/slashed/name/with%20space/%C3%A4%23%25.txt',
      'with space/ä#%.txt',
    ],
  ])('knows what %s shows', (pathname, path) => {
    expect(predictForgePage(repository, last, pathname)).toEqual({
      kind: 'code',
      repository,
      location: { ...last, path },
    });
  });

  it.each(['/dev/demo/issues', '/dev/demo/pulls', '/dev/demo/settings/hooks'])(
    'expects no code at %s',
    (pathname) => {
      expect(predictForgePage(repository, last, pathname)).toEqual({ kind: 'other', repository });
    },
  );

  it.each([
    '/dev/demo/src/branch/feature/slashed/names/a.ts',
    '/dev/demo/src/tag/feature/slashed/name/a.ts',
    '/dev/demo/src/branch/%E0%A4%A',
    '/dev/demo/pulls/1/files',
    '/dev/demo/commit/9f7d4160ce',
    '/dev/demo/compare/main...pr',
  ])('leaves %s to the page itself', (pathname) => {
    expect(predictForgePage(repository, last, pathname)).toBeUndefined();
  });

  it('needs to know what the visitor saw last', () => {
    expect(predictForgePage(repository, undefined, '/dev/demo')).toBeUndefined();
  });
});
