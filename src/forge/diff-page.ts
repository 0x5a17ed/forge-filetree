import {
  DIFF_DATA_SELECTOR,
  DIFF_FILES_SELECTOR,
  FILE_BOX_SELECTOR,
  SHOW_MORE_FILES_SELECTOR,
  VIEWED_CHECKBOX_SELECTOR,
} from './diff';

/**
 * Drives the diff on the current page.
 *
 * Everything here goes through the controls of the page itself. This keeps Forgejo's own state,
 * such as the counter of viewed files, in step with the sidebar.
 */

const LOAD_TIMEOUT_MS = 30_000;

/** The height of the toolbar that stays above the changes while the page scrolls. */
const TOOLBAR_HEIGHT = 44;

/** Reaches from the edge of a file into its header. */
const READING_OFFSET = 20;

/**
 * How far from the end a page still counts as being at its end. Browsers scroll to fractions of a
 * pixel but round the height, and the page can grow by a pixel after it has jumped to a file.
 */
const END_TOLERANCE = 4;

/** Calls back whenever files, comments or viewed marks on the page change. */
export function watchDiff(onChange: () => void, signal: AbortSignal): void {
  let frame = 0;
  const schedule = (): void => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(onChange);
  };

  const observer = new MutationObserver(schedule);
  const files = document.querySelector(DIFF_FILES_SELECTOR);
  if (files) observer.observe(files, { childList: true, subtree: true });
  // Forgejo appends the data of additional files to the end of the page.
  observer.observe(document.body, { childList: true });

  document.addEventListener(
    'input',
    ({ target }) => {
      if (target instanceof Element && target.matches(VIEWED_CHECKBOX_SELECTOR)) schedule();
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  });
}

/** Resolves once the page has added the data of another batch of files. */
const waitForMoreFiles = (): Promise<void> =>
  new Promise((resolve, reject) => {
    const known = document.querySelectorAll(DIFF_DATA_SELECTOR).length;
    const observer = new MutationObserver(() => {
      if (document.querySelectorAll(DIFF_DATA_SELECTOR).length === known) return;
      clearTimeout(timeout);
      observer.disconnect();
      resolve();
    });
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error('load more files: timeout'));
    }, LOAD_TIMEOUT_MS);
    observer.observe(document.body, { childList: true });
  });

/** Loads the next batch of files. Returns whether there was one. */
export async function loadMoreFiles(): Promise<boolean> {
  const button = document.querySelector<HTMLElement>(SHOW_MORE_FILES_SELECTOR);
  if (!button) return false;

  const loaded = waitForMoreFiles();
  button.click();
  await loaded;
  return true;
}

/** Scrolls to the changes of a file and loads them first if necessary. */
export async function revealFile(anchor: string): Promise<boolean> {
  while (!document.getElementById(anchor)) {
    if (!(await loadMoreFiles())) return false;
  }

  if (location.hash === `#${anchor}`) document.getElementById(anchor)?.scrollIntoView();
  // Forgejo reacts to the new hash and unfolds the file.
  else location.hash = anchor;
  return true;
}

const findViewedCheckbox = (anchor: string): HTMLInputElement | null =>
  document.getElementById(anchor)?.querySelector(VIEWED_CHECKBOX_SELECTOR) ?? null;

/** Marks a file as viewed or as not viewed. Forgejo stores the mark and folds the file. */
export function toggleViewed(anchor: string): void {
  findViewedCheckbox(anchor)?.click();
}

/** Returns whether the page is at its end while the element is on screen. */
function isAtEndOfPage(element: Element): boolean {
  const { scrollTop, clientHeight, scrollHeight } = document.documentElement;
  const { top } = element.getBoundingClientRect();
  return scrollTop + clientHeight >= scrollHeight - END_TOLERANCE && top >= 0 && top < clientHeight;
}

/**
 * Finds the file that the visitor is reading, which is the first one below the toolbar. There is
 * none while the title of the page is still in view.
 */
export function findFileInView(): string | undefined {
  // The last files of a page cannot move up to the toolbar. The link that the visitor followed
  // decides between them.
  const target = document.getElementById(location.hash.slice(1));
  if (target?.matches(FILE_BOX_SELECTOR) && isAtEndOfPage(target)) return target.id;

  const files = document.querySelector(DIFF_FILES_SELECTOR)?.getBoundingClientRect();
  if (!files) return undefined;
  const readingLine = TOOLBAR_HEIGHT + READING_OFFSET;
  return document
    .elementsFromPoint(files.right - READING_OFFSET, readingLine)
    .map((element) => element.closest(FILE_BOX_SELECTOR))
    .find((box) => box)?.id;
}
