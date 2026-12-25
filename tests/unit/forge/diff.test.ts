import { describe, expect, it } from 'vitest';

import { type ChangedFile, type Diff, readDiff } from '../../../src/forge/diff';
import type { RepositoryLink } from '../../../src/forge/repository';
import { FORGEJO_VERSIONS, loadFixture, parseHtml, readFixture } from '../fixtures';

const REPOSITORY = '/dev/demo' as RepositoryLink;

const findFile = (diff: Diff | undefined, path: string): ChangedFile | undefined =>
  diff?.files.find((file) => file.path === path);

describe.each(FORGEJO_VERSIONS)('changes on Forgejo %s', (version) => {
  const diff = readDiff(loadFixture(version, 'files'), REPOSITORY);

  it('reads changed lines, viewed marks and conversations', () => {
    expect(findFile(diff, 'README.md')).toEqual({
      path: 'README.md',
      change: 'modified',
      anchor: 'diff-8ec9a00bfd09b3190ac6b22251dbb1aa95a0579d',
      isViewed: true,
      details: { lines: { additions: 3, deletions: 0 }, conversations: 1 },
    });
  });

  it('reads deleted files', () => {
    expect(findFile(diff, 'docs/guide/intro.md')).toMatchObject({
      change: 'deleted',
      isViewed: false,
      details: { lines: { additions: 0, deletions: 1 }, conversations: 0 },
    });
  });

  it('finds the commit with the changes applied', () => {
    expect(diff?.headCommit).toBe('2433991e4e13a96d70973875d26c8aa2572290cd');
  });

  it('does not mistake the commit of another repository for the head', () => {
    const page = loadFixture(version, 'files');
    expect(readDiff(page, '/dev/fork' as RepositoryLink)?.headCommit).toBeUndefined();
  });

  it('knows that the visitor can review', () => {
    expect(diff?.isReviewable).toBe(true);
  });

  it('prefers the checkbox over the data that the page started with', () => {
    const page = loadFixture(version, 'files');
    const checkbox = page.querySelector<HTMLInputElement>('.viewed-file-form input');
    if (checkbox) checkbox.checked = false;
    expect(findFile(readDiff(page, REPOSITORY), 'README.md')?.isViewed).toBe(false);
  });

  it('returns nothing for a page without changes', () => {
    expect(readDiff(loadFixture(version, 'pull'), REPOSITORY)).toBeUndefined();
  });
});

describe('files that are not on the page yet', () => {
  it('are named by Forgejo 17', () => {
    const diff = readDiff(loadFixture('17', 'files'), REPOSITORY);
    expect(diff?.files).toHaveLength(16);
    expect(diff?.isIncomplete).toBe(false);
    expect(findFile(diff, 'src/new/added.rs')).toMatchObject({ change: 'added' });
    expect(findFile(diff, 'src/new/added.rs')?.details).toBeUndefined();
    expect(findFile(diff, 'src/entry.ts')?.change).toBe('renamed');
  });

  it('are only announced by Forgejo 15', () => {
    const diff = readDiff(loadFixture('15', 'files'), REPOSITORY);
    expect(diff?.files).toHaveLength(5);
    expect(diff?.isIncomplete).toBe(true);
  });

  it('do not appear twice after loading more', () => {
    const page = loadFixture('17', 'files');
    const script = page.querySelector('#diff-data-script');
    if (script) page.body.append(script.cloneNode(true));
    expect(readDiff(page, REPOSITORY)?.files).toHaveLength(16);
  });

  it('decodes special characters in names', () => {
    const paths = readDiff(loadFixture('17', 'files'), REPOSITORY)?.files.map(({ path }) => path);
    expect(paths).toContain('src/with space/ä ö#?%.txt');
    expect(paths).toContain('src/quote"back.txt');
  });
});

describe('renamed files', () => {
  it('remember their former path', () => {
    const html = readFixture('17', 'files').replace(
      'data-old-filename="README.md"',
      'data-old-filename="docs/OLD.md"',
    );
    const diff = readDiff(parseHtml(html), REPOSITORY);
    expect(findFile(diff, 'README.md')?.previousPath).toBe('docs/OLD.md');
    expect(findFile(diff, 'docs/guide/intro.md')?.previousPath).toBeUndefined();
  });
});

describe('line counts', () => {
  it('divide a mixed change', () => {
    const html = readFixture('17', 'files').replace(
      /3\s*(<span class="diff-stats-bar[^>]*>\s*<div class="diff-stats-add-bar" style="width: )100%/,
      '7 $142.857142857142854%',
    );
    const details = findFile(readDiff(parseHtml(html), REPOSITORY), 'README.md')?.details;
    expect(details?.lines).toEqual({ additions: 3, deletions: 4 });
  });

  it('are zero for a change without lines, such as a new file mode', () => {
    const html = readFixture('17', 'files').replace(
      /3\s*(<span class="diff-stats-bar[^>]*>\s*<div class="diff-stats-add-bar" style="width: )100%/,
      '0 $1NaN%',
    );
    const details = findFile(readDiff(parseHtml(html), REPOSITORY), 'README.md')?.details;
    expect(details?.lines).toEqual({ additions: 0, deletions: 0 });
  });
});
