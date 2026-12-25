import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CommitId, type RepoPath, toRepoPath } from '../../../src/forge/paths';
import type { RepositoryLink } from '../../../src/forge/repository';
import { DEFAULT_PREFERENCES } from '../../../src/settings/preferences';
import {
  readExpansion,
  readFileList,
  readLastLocation,
  readLastRepository,
  readLastSettings,
  readListing,
  writeExpansion,
  writeFileList,
  writeLastLocation,
  writeLastRepository,
  writeLastSettings,
  writeListing,
} from '../../../src/sidebar/session';
import { createExpansion } from '../../../src/tree/expansion';

const REPOSITORY = '/dev/demo' as RepositoryLink;
const COMMIT = '9f7d4160ce' as CommitId;
const OTHER_COMMIT = 'abcdef0123' as CommitId;
const paths = ['a.ts', 'src/b.ts'].map(toRepoPath);

beforeEach(() => {
  sessionStorage.clear();
});

describe('session', () => {
  it('restores everything it stored', () => {
    const listing = new Map([
      [toRepoPath('src'), [{ path: toRepoPath('src/x'), kind: 'submodule', link: '/x' } as const]],
    ]);
    const location = {
      ref: { type: 'branch', name: 'main' },
      commit: COMMIT,
      path: '' as RepoPath,
    } as const;
    const expansion = createExpansion(true, paths);
    const repository = { link: REPOSITORY, owner: 'dev', name: 'demo' };
    const settings = {
      layout: { isPinned: false, width: 300 },
      preferences: { ...DEFAULT_PREFERENCES, colouredIcons: false },
    };

    writeFileList(REPOSITORY, COMMIT, paths);
    writeListing(REPOSITORY, COMMIT, listing);
    writeLastLocation(REPOSITORY, location);
    writeExpansion('tree', expansion);
    writeLastRepository(repository);
    writeLastSettings(settings);

    expect(readFileList(REPOSITORY, COMMIT)).toEqual(paths);
    expect(readListing(REPOSITORY, COMMIT)).toEqual(listing);
    expect(readLastLocation(REPOSITORY)).toEqual(location);
    expect(readExpansion('tree')).toEqual(expansion);
    expect(readLastRepository()).toEqual(repository);
    expect(readLastSettings()).toEqual(settings);
  });

  it('keeps commits apart', () => {
    writeFileList(REPOSITORY, COMMIT, paths);
    expect(readFileList(REPOSITORY, OTHER_COMMIT)).toBeUndefined();
  });

  it.each(['', '{', 'null', '[1]', '{"width":"1"}'])('ignores damaged values: %j', (text) => {
    for (const key of ['repository', 'settings', 'expansion:tree', `location:${REPOSITORY}`]) {
      sessionStorage.setItem(`forge-file-tree:${key}`, text);
    }
    sessionStorage.setItem(`forge-file-tree:tree:files:${REPOSITORY}@${COMMIT}`, text);
    sessionStorage.setItem(`forge-file-tree:tree:listing:${REPOSITORY}@${COMMIT}`, text);

    expect(readLastRepository()).toBeUndefined();
    expect(readLastSettings()).toBeUndefined();
    expect(readExpansion('tree')).toBeUndefined();
    expect(readLastLocation(REPOSITORY)).toBeUndefined();
    expect(readFileList(REPOSITORY, COMMIT)).toBeUndefined();
    expect(readListing(REPOSITORY, COMMIT)).toBeUndefined();
  });

  it('makes room by dropping other trees when the storage is full', () => {
    writeFileList(REPOSITORY, COMMIT, paths);
    sessionStorage.setItem('page', 'untouched');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    writeFileList(REPOSITORY, OTHER_COMMIT, paths);

    expect(readFileList(REPOSITORY, COMMIT)).toBeUndefined();
    expect(readFileList(REPOSITORY, OTHER_COMMIT)).toEqual(paths);
    expect(sessionStorage.getItem('page')).toBe('untouched');
  });

  it('leaves values out that would crowd out the page', () => {
    writeFileList(REPOSITORY, COMMIT, [toRepoPath('x'.repeat(2_000_001))]);
    expect(sessionStorage).toHaveLength(0);
  });
});
