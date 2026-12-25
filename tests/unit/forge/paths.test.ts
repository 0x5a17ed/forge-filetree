import { describe, expect, it } from 'vitest';

import { parseRefSubPath, refSubPath } from '../../../src/forge/git-ref';
import {
  ancestorPaths,
  baseName,
  encodePath,
  joinPath,
  parentPath,
  parseCommitId,
  ROOT_PATH,
  toRepoPath,
} from '../../../src/forge/paths';
import { type RepositoryLink, sourceLink } from '../../../src/forge/repository';

describe('repository paths', () => {
  it('drops empty segments', () => {
    expect(toRepoPath('/src//main/')).toBe('src/main');
  });

  it('joins onto the root without a leading slash', () => {
    expect(joinPath(ROOT_PATH, 'src')).toBe('src');
    expect(joinPath(toRepoPath('src'), 'main')).toBe('src/main');
  });

  it('knows the parts of a path', () => {
    const path = toRepoPath('src/main/app.ts');
    expect(parentPath(path)).toBe('src/main');
    expect(baseName(path)).toBe('app.ts');
    expect(ancestorPaths(path)).toEqual(['src', 'src/main']);
  });

  it('treats top-level entries as children of the root', () => {
    const path = toRepoPath('README.md');
    expect(parentPath(path)).toBe(ROOT_PATH);
    expect(baseName(path)).toBe('README.md');
    expect(ancestorPaths(path)).toEqual([]);
  });

  it('escapes everything but slashes', () => {
    expect(encodePath('with space/ä#?%.txt')).toBe('with%20space/%C3%A4%23%3F%25.txt');
  });
});

describe('parseCommitId', () => {
  it.each(['9f7d4160ce', 'a'.repeat(40), 'b'.repeat(64)])('accepts %s', (text) => {
    expect(parseCommitId(text)).toBe(text);
  });

  it.each(['', 'main', '9f7d', 'g'.repeat(40), '../../etc'])('rejects %j', (text) => {
    expect(parseCommitId(text)).toBeUndefined();
  });
});

describe('Git refs', () => {
  it('keeps slashes in branch names', () => {
    const ref = parseRefSubPath('branch/feature/slashed/name');
    expect(ref).toEqual({ type: 'branch', name: 'feature/slashed/name' });
  });

  it('decodes and encodes special characters', () => {
    const ref = parseRefSubPath('tag/release%231');
    expect(ref).toEqual({ type: 'tag', name: 'release#1' });
    expect(ref && refSubPath(ref)).toBe('tag/release%231');
  });

  it.each(['', 'branch', 'branch/', 'unknown/main'])('rejects %j', (text) => {
    expect(parseRefSubPath(text)).toBeUndefined();
  });
});

describe('links', () => {
  const repository = '/git/dev/demo' as RepositoryLink;
  const ref = { type: 'branch', name: 'a/b' } as const;

  it('leads to files and directories', () => {
    expect(sourceLink(repository, ref, toRepoPath('src/x y'))).toBe(
      '/git/dev/demo/src/branch/a/b/src/x%20y',
    );
    expect(sourceLink(repository, ref, ROOT_PATH)).toBe('/git/dev/demo/src/branch/a/b');
  });
});
