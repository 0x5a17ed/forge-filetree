import { Key, type WebDriver } from 'selenium-webdriver';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';

import { type BrowserName, startBrowser } from './browser.ts';
import type { Forge } from './forge.ts';
import {
  CHANGED_FILE_COUNT,
  LONG_FILE_PATH,
  LONG_FOLDER_PATH,
  SPECIAL_PATH,
} from './repository.ts';
import { restrictForge } from './restricted-forge.ts';
import { SidebarPage } from './sidebar-page.ts';
import { slowDownForge, type SlowForge } from './slow-forge.ts';

declare module 'vitest' {
  interface ProvidedContext {
    browserName: BrowserName;
    forgejoVersion: string;
  }
}

const PULL = '/dev/demo/pulls/1';

let driver: WebDriver;
let sidebar: SidebarPage;

beforeAll(async () => {
  const browserName = inject('browserName');
  driver = await startBrowser(browserName);
  sidebar = new SidebarPage(driver, inject('forgeUrls')[inject('forgejoVersion')] ?? '');
  await sidebar.signIn(browserName);
});

afterAll(async () => {
  await driver.quit();
});

beforeEach(async () => {
  await driver.executeScript('sessionStorage.clear();');
});

const listPaths = async (): Promise<string[]> => (await sidebar.rows()).map(({ path }) => path);

describe('browsing', () => {
  it('shows the complete repository next to the page', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('.github/workflows');
    expect(await listPaths()).toEqual([
      '.github/workflows',
      'java/com/example/app',
      'many',
      'src',
      'vendor/lib',
      '.gitmodules',
      'Dockerfile',
      'link.md',
      'README.md',
      'sub',
    ]);
    expect(await sidebar.pageMargin()).toBe('280px');
    expect(await sidebar.brokenIcons()).toEqual([]);
  });

  it('completes directories with vendored files on demand', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.clickRow('vendor/lib');
    await sidebar.waitForRow('vendor/lib/a.go');
  });

  it('opens files and keeps track of the current one', async () => {
    await sidebar.open('/dev/demo/src/branch/feature/slashed/name');
    await sidebar.clickRow('src');
    await sidebar.clickRow('src/components');
    await sidebar.clickRow('src/components/button.tsx');
    await sidebar.waitFor('file page', async () =>
      (await sidebar.path()).endsWith('/feature/slashed/name/src/components/button.tsx'),
    );
    await sidebar.waitForRow('src/components/button.tsx', (row) => row.isCurrent);
    expect(await sidebar.text('.subject')).toBe('feature/slashed/name');
  });

  it('opens files with special characters in their names', async () => {
    await sidebar.open(`/dev/demo/src/branch/main/src`);
    // The page lists this directory, so the tree has already opened it.
    await sidebar.clickRow('src/with space');
    await sidebar.clickRow(SPECIAL_PATH);
    await sidebar.waitForRow(SPECIAL_PATH, (row) => row.isCurrent);
    expect(decodeURIComponent(await sidebar.path())).toBe(
      `/dev/demo/src/branch/main/${SPECIAL_PATH}`,
    );
  });

  it('filters files and opens the first match', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('README.md');
    const filter = await sidebar.find('.filter-input');
    await filter.sendKeys('tree row');
    await sidebar.waitForRow('src/components/tree/row.tsx');
    expect(await listPaths()).toEqual(['src/components/tree', 'src/components/tree/row.tsx']);

    await filter.sendKeys(Key.ENTER);
    await sidebar.waitFor('file page', async () => (await sidebar.path()).endsWith('/row.tsx'));
  });

  it('counts the files', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitFor('number of files', async () =>
      /^\d+ files$/.test(await sidebar.text('.toolbar-status')),
    );
    const total = await sidebar.text('.toolbar-status');
    await (await sidebar.find('.filter-input')).sendKeys('many/');
    expect(await sidebar.text('.toolbar-status')).toBe(`12 of ${total}`);
  });

  it('stays in place when the visitor opens a folder', async () => {
    const window = driver.manage().window();
    const size = await window.getRect();
    // Low enough for the open folder to push the current file out of sight.
    await window.setRect({ width: size.width, height: 600 });
    await sidebar.open('/dev/demo/src/branch/main/README.md');
    await sidebar.waitForRow('README.md', (row) => row.isCurrent);
    // Vendored folders arrive later than the other files and move the rows below them.
    await sidebar.waitForRow('.github/workflows');
    const { top } = await sidebar.edges(".row[data-path='many']");
    await sidebar.clickRow('many');
    await sidebar.waitForRow('many/file1.py');
    await driver.sleep(300);
    expect((await sidebar.edges(".row[data-path='many']")).top).toBe(top);
    await window.setRect(size);
  });

  it('opens and closes all folders at once', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('README.md');
    const closed = await listPaths();
    await sidebar.clickButton('Expand all folders');
    expect(await listPaths()).toEqual(
      expect.arrayContaining(['src/components/tree/row.tsx', 'many/file12.py']),
    );
    await sidebar.clickButton('Collapse all folders');
    expect(await listPaths()).toEqual(closed);
  });

  it('works with the keyboard', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('.github/workflows');
    const tree = await sidebar.find('.tree');
    await tree.sendKeys(Key.HOME, Key.ARROW_DOWN, Key.ARROW_RIGHT);
    await sidebar.waitForRow('java/com/example/app/Main.java');
    await tree.sendKeys(Key.ARROW_RIGHT, Key.ENTER);
    await sidebar.waitFor('file page', async () => (await sidebar.path()).endsWith('/Main.java'));
  });

  it('copies the path of a row', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('.github/workflows');
    const tree = await sidebar.find('.tree');
    await tree.sendKeys(Key.HOME, Key.ARROW_DOWN, Key.chord(Key.CONTROL, 'c'));

    const filter = await sidebar.find('.filter-input');
    await filter.sendKeys(Key.chord(Key.CONTROL, 'v'));
    await sidebar.waitFor(
      'pasted path',
      async () => (await filter.getAttribute('value')) === 'java/com/example/app',
    );
  });

  it.each([
    ['file', LONG_FILE_PATH],
    ['folder', LONG_FOLDER_PATH],
  ])('shows the long name of a %s across the edge of the sidebar', async (_, path) => {
    await sidebar.open('/dev/demo/src/branch/main/src/components');
    await sidebar.pointAt(path, '.row-label');
    await sidebar.waitFor('full name', () => sidebar.has('.full-name'));

    expect(await sidebar.text('.full-name')).toBe(path.slice(path.lastIndexOf('/') + 1));
    const name = await sidebar.edges('.full-name');
    const label = await sidebar.edges(`.row[data-path='${path}'] .row-label`);
    const row = await sidebar.edges(`.row[data-path='${path}']`);
    expect(name.left).toBeCloseTo(label.left, 0);
    expect(name.top).toBeCloseTo(row.top, 0);
    expect(name.bottom).toBeCloseTo(row.bottom, 0);
    expect(name.right).toBeGreaterThan((await sidebar.edges('.sidebar')).right + 20);
    expect(await sidebar.pageMargin()).toBe('280px');

    // The buttons of the row would be out of reach otherwise.
    await sidebar.pointAt(path, '.row-action');
    await sidebar.waitFor('short name', async () => !(await sidebar.has('.full-name')));
  });

  it('opens a file through its full name', async () => {
    await sidebar.open('/dev/demo/src/branch/main/src/components');
    await sidebar.pointAt(LONG_FILE_PATH, '.row-label');
    await sidebar.waitFor('full name', () => sidebar.has('.full-name'));
    await driver.actions().click().perform();
    await sidebar.waitFor('file page', async () => (await sidebar.path()).endsWith(LONG_FILE_PATH));
  });

  it('leaves names alone that fit', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.pointAt('README.md', '.row-label');
    await driver.sleep(300);
    expect(await sidebar.has('.full-name')).toBe(false);
  });

  it('shows private repositories without an access token', async () => {
    await sidebar.open('/dev/secret');
    await sidebar.waitForRow('src');
  });

  it('shows the default branch on pages without code', async () => {
    await sidebar.open('/dev/demo/issues');
    await sidebar.waitForRow('README.md');
    expect(await sidebar.text('.subject')).toBe('main');
  });

  it('explains an empty repository', async () => {
    await sidebar.open('/dev/empty');
    await sidebar.waitFor('notice', () => sidebar.has('.notice'));
    expect(await sidebar.text('.notice')).toBe('This repository has no files yet.');
  });

  it('leaves pages outside of repositories alone', async () => {
    await sidebar.open('/explore/repos');
    await driver.sleep(500);
    expect(await sidebar.has('.sidebar')).toBe(false);
    expect(await sidebar.pageMargin()).toBe('0px');
  });
});

describe('browsing a forge that withholds the list of files', () => {
  let forge: Forge;
  let restricted: SidebarPage;

  beforeAll(async () => {
    forge = await restrictForge(inject('forgeUrls')[inject('forgejoVersion')] ?? '');
    restricted = new SidebarPage(driver, forge.url);
  });

  afterAll(async () => {
    await forge.stop();
  });

  it('loads folders as the visitor opens them', async () => {
    await restricted.open('/dev/demo');
    await restricted.clickRow('src');
    await restricted.clickRow('src/components');
    await restricted.waitForRow('src/components/button.tsx');
    expect(await restricted.text('.panel-hint')).toContain('does not provide a list of all files');
  });

  it('does not open all folders at once', async () => {
    await restricted.open('/dev/demo');
    await restricted.waitForRow('README.md');
    const paths = (await restricted.rows()).map(({ path }) => path);
    await restricted.clickButton('Expand all folders');
    expect((await restricted.rows()).map(({ path }) => path)).toEqual(paths);
    const button = await restricted.find("button[aria-label='Expand all folders']");
    expect(await button.getAttribute('title')).toContain('only lists the folders that you open');
    // The forge does not tell how many files there are.
    expect(await restricted.text('.toolbar-status')).toBe('');
  });

  it('shows the way to the current file', async () => {
    await restricted.open('/dev/demo/src/branch/main/src/components/tree/row.tsx');
    await restricted.waitForRow('src/components/tree/row.tsx', (row) => row.isCurrent);
  });
});

describe('moving from page to page', () => {
  const MAIN = '/dev/demo/src/branch/main';
  let forge: SlowForge;
  let slow: SidebarPage;

  beforeAll(async () => {
    forge = await slowDownForge(inject('forgeUrls')[inject('forgejoVersion')] ?? '');
    slow = new SidebarPage(driver, forge.url);
  });

  afterAll(async () => {
    await forge.stop();
  });

  it('shows the next file in the tree before its page is complete', async () => {
    await slow.open(`${MAIN}/README.md`);
    await slow.waitForRow('README.md', (row) => row.isCurrent);
    forge.holdNextPage();
    await slow.open(`${MAIN}/src/components/button.tsx`);
    expect(forge.earlyFile()).toBe('src/components/button.tsx');

    await slow.waitForRow('src/components/button.tsx', (row) => row.isCurrent);
    expect(await slow.pageMargin()).toBe('280px');
  });

  it('corrects itself when a page belongs to another branch', async () => {
    await sidebar.open('/dev/demo/src/branch/changes/src/entry.ts');
    await sidebar.waitForRow('src/entry.ts', (row) => row.isCurrent);
    // Only the page tells that this is the main branch.
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('Dockerfile');
    expect(await sidebar.text('.subject')).toBe('main');
    expect(await listPaths()).not.toContain('src/entry.ts');
  });

  it('prefers the stored settings to the ones of the previous page', async () => {
    await sidebar.open(`${MAIN}/README.md`);
    await sidebar.waitForRow('README.md');
    await driver.executeScript(`
      const key = 'forge-file-tree:settings';
      const settings = JSON.parse(sessionStorage.getItem(key));
      sessionStorage.setItem(key, JSON.stringify({ ...settings, layout: { isPinned: true, width: 400 } }));`);
    await sidebar.open(`${MAIN}/Dockerfile`);
    await sidebar.waitFor('stored width', async () => (await sidebar.pageMargin()) === '280px');
  });

  it('leaves the plain text of a file alone', async () => {
    await sidebar.open(`${MAIN}/README.md`);
    await sidebar.waitForRow('README.md');
    await sidebar.open('/dev/demo/raw/branch/main/README.md');
    expect(await sidebar.isPresent()).toBe(false);
    expect(await sidebar.pageMargin()).toBe('0px');
  });
});

describe('reviewing', () => {
  /** Older versions of Forgejo only name the files on the page. */
  const loadAllFiles = async (): Promise<void> => {
    await sidebar.waitFor('changed files', async () => {
      if (await sidebar.has('.panel-hint .text-button')) {
        await (await sidebar.find('.panel-hint .text-button')).click().catch(() => undefined);
        return false;
      }
      return (await sidebar.text('.count')) === String(CHANGED_FILE_COUNT);
    });
  };

  it('lists the changed files with their changes', async () => {
    await sidebar.open(`${PULL}/files`);
    await loadAllFiles();
    expect(await sidebar.text('.subject')).toMatch(/#1\s+Change <files> & more/);
    expect(await sidebar.findRow('README.md')).toMatchObject({ details: '+2 M' });
    expect(await sidebar.findRow('Dockerfile')).toMatchObject({ details: '−1 D' });
    expect((await sidebar.findRow('src/entry.ts'))?.details).toContain('R');
  });

  it('replaces the built-in tree', async () => {
    await sidebar.open(`${PULL}/files`);
    await sidebar.waitForRow('README.md');
    const display = await driver.executeScript(
      'return getComputedStyle(document.querySelector("#diff-file-tree")).display;',
    );
    expect(display).toBe('none');
  });

  it('loads and shows a file that is not on the page yet', async () => {
    await sidebar.open(`${PULL}/files`);
    await loadAllFiles();
    await sidebar.open(`${PULL}/files`);
    await sidebar.waitForRow('Dockerfile');
    if (inject('forgejoVersion').startsWith('15')) await loadAllFiles();

    await sidebar.clickRow('src/entry.ts');
    await sidebar.waitForRow('src/entry.ts', (row) => row.isCurrent);
    const isOnScreen = await driver.executeScript(`
      const { top } = document.querySelector('[data-new-filename="src/entry.ts"]').getBoundingClientRect();
      return top >= 0 && top < innerHeight;`);
    expect(isOnScreen).toBe(true);
  });

  it('follows the file that the visitor reads', async () => {
    await sidebar.open(`${PULL}/files`);
    // Nobody reads a file while the title of the pull request is still in view.
    await sidebar.waitForRow('Dockerfile', (row) => !row.isCurrent);
    // Without space at the end, short changes cannot scroll up far enough.
    await driver.executeScript(`
      document.querySelector('.page-content').style.paddingBottom = '100vh';
      document.querySelector('[data-new-filename="many/file1.py"]').scrollIntoView();`);
    await sidebar.waitForRow('many/file1.py', (row) => row.isCurrent);
  });

  it('marks files as viewed in step with the page', async () => {
    await sidebar.open(`${PULL}/files`);
    await sidebar.waitForRow('README.md', (row) => !row.isViewed);
    const mark = await sidebar.find(`.row[data-path='README.md'] .viewed`);
    await mark.click();
    await sidebar.waitForRow('README.md', (row) => row.isViewed);
    // A replaced element would lose the focus of the visitor. Reading it would throw here.
    expect(await mark.getAttribute('aria-checked')).toBe('true');
    expect(await sidebar.text('.progress')).toMatch(/^1 of \d+\+? viewed$/);

    const isChecked = (): Promise<boolean> =>
      driver.executeScript(
        `return document.querySelector('[data-new-filename="README.md"] .viewed-file-form input').checked;`,
      );
    expect(await isChecked()).toBe(true);

    await driver.sleep(300);
    await sidebar.open(`${PULL}/files`);
    await sidebar.waitForRow('README.md', (row) => row.isViewed);
    await driver.executeScript(
      `document.querySelector('[data-new-filename="README.md"] .viewed-file-form input').click();`,
    );
    await sidebar.waitForRow('README.md', (row) => !row.isViewed);
  });

  it('closes and opens all folders at once', async () => {
    await sidebar.open(`${PULL}/files`);
    await loadAllFiles();
    await sidebar.clickButton('Collapse all folders');
    expect(await listPaths()).toContain('many');
    expect(await listPaths()).not.toContain('many/file1.py');

    // A folder that is open already should not turn the next click around.
    await sidebar.clickRow('src');
    await sidebar.clickButton('Expand all folders');
    expect(await listPaths()).toEqual(expect.arrayContaining(['many/file1.py', 'src/entry.ts']));
  });

  it('shows the changes on the other pages of a pull request', async () => {
    await sidebar.open(PULL);
    await sidebar.clickRow('README.md');
    await sidebar.waitFor('file on page', async () =>
      (await sidebar.path()).startsWith(`${PULL}/files#diff-`),
    );
    await sidebar.waitForRow('README.md', (row) => row.isCurrent);
  });

  it('offers all files with the changes applied', async () => {
    await sidebar.open(`${PULL}/files`);
    await sidebar.waitForRow('README.md');
    await (await sidebar.find('.tabs button:last-child')).click();
    await sidebar.clickRow('src');
    await sidebar.clickRow('src/entry.ts');
    await sidebar.waitFor('file page', async () =>
      /\/src\/commit\/[0-9a-f]{40}\/src\/entry\.ts$/.test(await sidebar.path()),
    );
  });

  it('shows the changes between two branches', async () => {
    // Forgejo hides the changes when a pull request compares the same branches.
    await sidebar.open('/dev/demo/compare/feature/slashed/name...changes');
    await sidebar.waitForRow('README.md', (row) => row.details.endsWith('M'));
  });
});

describe('sidebar', () => {
  it('gets out of the way and comes back', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.clickButton('Unpin sidebar');
    await sidebar.waitFor('hidden sidebar', async () => !(await sidebar.isVisible()));
    expect(await sidebar.pageMargin()).toBe('0px');

    await sidebar.open('/dev/demo/src/branch/main/README.md');
    await sidebar.clickButton('Show file tree');
    expect(await sidebar.isVisible()).toBe(true);
    expect(await sidebar.pageMargin()).toBe('0px');

    await sidebar.clickButton('Pin sidebar');
    await sidebar.waitFor('docked sidebar', async () => (await sidebar.pageMargin()) === '280px');
  });

  it('only shows full names while the visitor wants them', async () => {
    await sidebar.open('/dev/demo/src/branch/main/src/components');
    await sidebar.toggleSetting('fullNamesOnHover');
    for (const path of [LONG_FOLDER_PATH, LONG_FILE_PATH]) {
      await sidebar.pointAt(path, '.row-label');
      await driver.sleep(300);
      expect(await sidebar.has('.full-name')).toBe(false);
    }

    await sidebar.toggleSetting('fullNamesOnHover');
    // Not the last name again. Firefox reports nothing if the pointer already is at its target.
    await sidebar.pointAt(LONG_FOLDER_PATH, '.row-label');
    await sidebar.waitFor('full name', () => sidebar.has('.full-name'));
  });

  it('applies settings at once and remembers them', async () => {
    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('README.md');
    expect(await sidebar.has('.row img')).toBe(true);

    await sidebar.toggleSetting('colouredIcons');
    await sidebar.waitForRow('README.md');
    expect(await sidebar.has('.row img')).toBe(false);

    await sidebar.open('/dev/demo');
    await sidebar.waitForRow('README.md');
    expect(await sidebar.has('.row img')).toBe(false);
  });
});
