import { describe, expect, it } from 'vitest';

import { readDirectoryListing } from '../../../src/forge/directory-listing';
import { ROOT_PATH, toRepoPath } from '../../../src/forge/paths';
import { FORGEJO_VERSIONS, loadFixture } from '../fixtures';

describe.each(FORGEJO_VERSIONS)('directories of Forgejo %s', (version) => {
  it('lists everything in a directory', () => {
    const listing = readDirectoryListing(loadFixture(version, 'dir'), toRepoPath('src'));
    expect(listing?.get(toRepoPath('src'))).toEqual([
      { path: 'src/components', kind: 'directory' },
      { path: 'src/with space', kind: 'directory' },
      { path: 'src/index.ts', kind: 'file' },
      { path: 'src/quote"back.txt', kind: 'file' },
    ]);
  });

  it('includes what the list of files leaves out', () => {
    const listing = readDirectoryListing(loadFixture(version, 'home'), ROOT_PATH);
    expect(listing?.get(ROOT_PATH)).toEqual(
      expect.arrayContaining([
        { path: '.github', kind: 'directory' },
        { path: 'vendor', kind: 'directory' },
        { path: '.gitignore', kind: 'file' },
        { path: 'link.md', kind: 'symlink' },
        { path: 'srclink', kind: 'symlink' },
      ]),
    );
  });

  it('knows the contents of directories that a link skips', () => {
    const listing = readDirectoryListing(loadFixture(version, 'home'), ROOT_PATH);
    expect(listing?.get(toRepoPath('java'))).toEqual([{ path: 'java/com', kind: 'directory' }]);
    expect(listing?.get(toRepoPath('java/com/example'))).toEqual([
      { path: 'java/com/example/app', kind: 'directory' },
    ]);
    // The last directory of the chain has contents that the page does not show.
    expect(listing?.has(toRepoPath('java/com/example/app'))).toBe(false);
  });

  it('links submodules to their own repository', () => {
    const listing = readDirectoryListing(loadFixture(version, 'extern'), toRepoPath('extern'));
    expect(listing?.get(toRepoPath('extern'))).toEqual([
      { path: 'extern/sub', kind: 'submodule', link: 'https://codeberg.org/forgejo/forgejo' },
    ]);
  });

  it('returns nothing for a page that shows a file', () => {
    expect(readDirectoryListing(loadFixture(version, 'file'), ROOT_PATH)).toBeUndefined();
  });
});
