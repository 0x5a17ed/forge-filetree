import { type CommitId, parseCommitId, type RepoPath, toRepoPath } from './paths';
import type { RepositoryLink } from './repository';

export type ChangeKind = 'added' | 'modified' | 'deleted' | 'renamed' | 'copied';

export interface LineCount {
  readonly additions: number;
  readonly deletions: number;
}

export interface ChangedFile {
  readonly path: RepoPath;
  /** The former path of a renamed or copied file. */
  readonly previousPath?: RepoPath;
  readonly change: ChangeKind;
  /** The ID of the element that shows the changes of this file. */
  readonly anchor: string;
  readonly isViewed: boolean;
  /** The details that are only known once the page contains the changes of this file. */
  readonly details?: {
    readonly lines: LineCount;
    readonly conversations: number;
  };
}

export interface Diff {
  readonly files: readonly ChangedFile[];
  /** Whether the server knows more changed files than it has told so far. */
  readonly isIncomplete: boolean;
  /** Whether the visitor can mark files as viewed. */
  readonly isReviewable: boolean;
  /** The commit with the changes applied, if it belongs to this repository. */
  readonly headCommit?: CommitId;
}

export const DIFF_DATA_SELECTOR = 'script#diff-data-script';
export const DIFF_FILES_SELECTOR = '#diff-file-boxes';
export const SHOW_MORE_FILES_SELECTOR = '#diff-show-more-files';
export const VIEWED_CHECKBOX_SELECTOR = '.viewed-file-form input[type="checkbox"]';

export const FILE_BOX_SELECTOR = '.diff-file-box[id^="diff-"][data-new-filename]';

/** Follows the numbering of `DiffFileType` in Forgejo. */
const CHANGE_KINDS: Readonly<Record<string, ChangeKind>> = {
  1: 'added',
  2: 'modified',
  3: 'deleted',
  4: 'renamed',
  5: 'copied',
};

/**
 * Matches one file in the object literals that Forgejo writes into the page.
 *
 * The names are escaped by Go for use inside of a JavaScript string. The escape sequences that Go
 * produces are valid in JSON too.
 */
const FILE_RECORD_PATTERN =
  /\{Name:("(?:[^"\\]|\\.)*"),NameHash:"([0-9a-f]+)",Type:\s*(\d+)\s*,([^{}]*)\}/g;

type FileRecord = Pick<ChangedFile, 'path' | 'change' | 'anchor' | 'isViewed'>;

const parseFileRecords = (script: string): FileRecord[] =>
  [...script.matchAll(FILE_RECORD_PATTERN)].map(([, name = '""', hash = '', type = '', flags]) => ({
    path: toRepoPath(JSON.parse(name) as string),
    change: CHANGE_KINDS[type] ?? 'modified',
    anchor: `diff-${hash}`,
    isViewed: /IsViewed:\s*true/.test(flags ?? ''),
  }));

/**
 * Reads the number of changed lines from the header of a file.
 *
 * The page only spells out the total. The number of additions follows from the width of the bar
 * next to it. The tooltip has both numbers, but its wording depends on the language.
 */
function readLineCount(box: Element): LineCount {
  const bar = box.querySelector('.diff-file-header .diff-stats-bar');
  const total = Number.parseInt(bar?.previousSibling?.textContent ?? '', 10) || 0;
  const width = bar?.firstElementChild?.getAttribute('style') ?? '';
  const share = Number.parseFloat(/width:\s*([\d.]+)%/.exec(width)?.[1] ?? '0');
  const additions = Math.round((total * share) / 100);
  return { additions, deletions: total - additions };
}

function readBox(box: Element): Partial<ChangedFile> {
  const previousPath = toRepoPath(box.getAttribute('data-old-filename') ?? '');
  const isMoved = previousPath !== toRepoPath(box.getAttribute('data-new-filename') ?? '');
  const checkbox = box.querySelector<HTMLInputElement>(VIEWED_CHECKBOX_SELECTOR);

  return {
    ...(isMoved && previousPath ? { previousPath } : {}),
    ...(checkbox ? { isViewed: checkbox.checked } : {}),
    details: {
      lines: readLineCount(box),
      conversations: box.querySelectorAll('.comment-code-cloud[id^="code-comments-"]').length,
    },
  };
}

const readLinks = (box: Element | undefined): string[] =>
  [...(box?.querySelectorAll('.diff-file-header a[href]') ?? [])].map(
    (link) => link.getAttribute('href') ?? '',
  );

/** Finds the head commit in the links that open the changed files at that commit. */
function readHeadCommit(
  boxes: ReadonlyMap<string, Element>,
  files: readonly ChangedFile[],
  repository: RepositoryLink,
): CommitId | undefined {
  const prefix = `${repository}/src/commit/`;
  const link = files
    // The link of a deleted file leads to the commit before the change.
    .filter((file) => file.change !== 'deleted')
    .flatMap((file) => readLinks(boxes.get(file.anchor)))
    .find((href) => href.startsWith(prefix));
  return parseCommitId(link?.slice(prefix.length).split('/')[0] ?? '');
}

/** Reads the changed files of a page, if the page shows any changes. */
export function readDiff(page: Document, repository: RepositoryLink): Diff | undefined {
  // Loading more files appends another script. Newer versions of Forgejo then repeat all files.
  const scripts = [...page.querySelectorAll(DIFF_DATA_SELECTOR)];
  if (scripts.length === 0) return undefined;

  const boxes = new Map([...page.querySelectorAll(FILE_BOX_SELECTOR)].map((box) => [box.id, box]));
  const records = new Map(
    scripts
      .flatMap((script) => parseFileRecords(script.textContent))
      .map((record) => [record.anchor, record]),
  );
  const files = [...records.values()].map((record): ChangedFile => {
    const box = boxes.get(record.anchor);
    return box ? { ...record, ...readBox(box) } : record;
  });

  const headCommit = readHeadCommit(boxes, files, repository);
  return {
    files,
    // Older versions of Forgejo only name the files whose changes are part of the page.
    isIncomplete:
      page.querySelector(SHOW_MORE_FILES_SELECTOR) !== null && files.every((file) => file.details),
    isReviewable: page.querySelector(VIEWED_CHECKBOX_SELECTOR) !== null,
    ...(headCommit ? { headCommit } : {}),
  };
}
