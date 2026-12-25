import { beforeEach, describe, expect, it } from 'vitest';

import type { CodeLocation } from '../../../src/forge/code-location';
import type { ForgePage } from '../../../src/forge/page';
import type { RepositoryLink } from '../../../src/forge/repository';
import { expectPage, isAsExpected } from '../../../src/sidebar/expected-page';
import { writeLastLocation, writeLastRepository } from '../../../src/sidebar/session';

const repository = { link: '/dev/demo' as RepositoryLink, owner: 'dev', name: 'demo' };
const location = {
  ref: { type: 'branch', name: 'main' },
  commit: '9f7d4160ce',
  path: 'a.ts',
} as CodeLocation;
const page: ForgePage = { kind: 'code', repository, location };

beforeEach(() => {
  sessionStorage.clear();
});

describe('expectPage', () => {
  it('expects nothing in a new tab', () => {
    expect(expectPage('/dev/demo')).toBeUndefined();
  });

  it('expects nothing outside of the last repository', () => {
    writeLastRepository(repository);
    expect(expectPage('/dev/demo-two/src/branch/main/a.ts')).toBeUndefined();
    expect(expectPage('/dev')).toBeUndefined();
  });

  it('expects the file in the address', () => {
    writeLastRepository(repository);
    writeLastLocation(repository.link, { ...location, path: 'b.ts' as CodeLocation['path'] });
    expect(expectPage('/dev/demo/src/branch/main/a.ts')).toEqual(page);
  });

  it('only knows the repository of a pull request', () => {
    writeLastRepository(repository);
    expect(expectPage('/dev/demo/pulls/1')).toEqual({ kind: 'pending', repository });
  });
});

describe('isAsExpected', () => {
  const other: ForgePage = { kind: 'other', repository };

  it('accepts the same page', () => {
    expect(isAsExpected(structuredClone(page), page)).toBe(true);
    expect(isAsExpected(structuredClone(other), other)).toBe(true);
  });

  it.each([
    { ...location, commit: 'abcdef0123' as CodeLocation['commit'] },
    { ...location, path: 'b.ts' as CodeLocation['path'] },
    { ...location, ref: { type: 'tag', name: 'main' } as const },
    { ...location, ref: { type: 'branch', name: 'next' } as const },
  ])('notices another location %#', (changed) => {
    expect(isAsExpected(page, { ...page, location: changed })).toBe(false);
  });

  it('notices another kind of page', () => {
    expect(isAsExpected(page, other)).toBe(false);
    expect(isAsExpected({ kind: 'pending', repository }, other)).toBe(false);
  });
});
