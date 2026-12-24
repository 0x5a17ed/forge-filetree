import Check from 'lucide-solid/icons/check';
import ChevronsDownUp from 'lucide-solid/icons/chevrons-down-up';
import ChevronsUpDown from 'lucide-solid/icons/chevrons-up-down';
import EyeOff from 'lucide-solid/icons/eye-off';
import MessageSquare from 'lucide-solid/icons/message-square';
import {
  createMemo,
  createSignal,
  type JSX,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';

import type { ChangedFile, ChangeKind, Diff } from '../forge/diff';
import { findFileInView, loadMoreFiles, revealFile, toggleViewed } from '../forge/diff-page';
import type { Preferences } from '../settings/preferences';
import type { TreeNode } from '../tree/node';
import { describeFileCount } from './file-count';
import { FilterBar } from './FilterBar';
import { IconButton } from './IconButton';
import { Notice } from './Notice';
import { createTreeState } from './tree-state';
import { TreeView } from './TreeView';

export interface ReviewPanelProps {
  /** Identifies the changes, so that the next page can restore the state of the tree. */
  readonly id: string;
  readonly diff: Diff;
  /** The page that shows the changes. Missing when this is the current page. */
  readonly diffLink?: string | undefined;
  readonly preferences: Preferences;
  readonly isLight: boolean;
}

const CHANGE_BADGES: Readonly<Record<ChangeKind, readonly [letter: string, title: string]>> = {
  added: ['A', 'Added'],
  modified: ['M', 'Modified'],
  deleted: ['D', 'Deleted'],
  renamed: ['R', 'Renamed'],
  copied: ['C', 'Copied'],
};

/** Runs a task and reports a failure where developers look for it. */
const run = (task: Promise<unknown>): void => {
  task.catch((error: unknown) => {
    console.error('show changed file:', error);
  });
};

/** Follows which file the visitor is reading. */
function createFileInView(isActive: () => boolean): () => string | undefined {
  const [anchor, setAnchor] = createSignal<string>();
  onMount(() => {
    if (!isActive()) return;

    let frame = 0;
    const update = (): void => {
      cancelAnimationFrame(frame);
      // The gaps between files belong to no file. The previous one remains current there.
      frame = requestAnimationFrame(() => setAnchor((previous) => findFileInView() ?? previous));
    };
    document.addEventListener('scroll', update, { passive: true });
    window.addEventListener('hashchange', update);
    update();
    onCleanup(() => {
      document.removeEventListener('scroll', update);
      window.removeEventListener('hashchange', update);
      cancelAnimationFrame(frame);
    });
  });
  return anchor;
}

/** Shows the changed files of a pull request, a commit or a comparison. */
export function ReviewPanel(props: ReviewPanelProps): JSX.Element {
  const [areViewedHidden, setAreViewedHidden] = createSignal(false);
  const [areAllOpen, setAreAllOpen] = createSignal(true);
  const isOnPage = (): boolean => props.diffLink === undefined;

  const filesByPath = createMemo(() => new Map(props.diff.files.map((file) => [file.path, file])));
  const viewedCount = createMemo(() => props.diff.files.filter((file) => file.isViewed).length);
  const entries = createMemo(() =>
    props.diff.files
      .filter((file) => !areViewedHidden() || !file.isViewed)
      .map(({ path }) => ({ path, kind: 'file' as const })),
  );
  const tree = createTreeState({
    // Every pull request has its own page and with it its own panel.
    // eslint-disable-next-line solid/reactivity
    id: props.id,
    entries,
    mergeDirectories: () => props.preferences.mergeDirectories,
    isOpenByDefault: true,
  });

  const anchorInView = createFileInView(isOnPage);
  const currentPath = createMemo(
    () => props.diff.files.find((file) => file.anchor === anchorInView())?.path,
  );

  onMount(() => {
    // The browser cannot follow a link to a file that the page has not loaded yet.
    const anchor = location.hash.slice(1);
    const isPending = props.diff.files.some((file) => file.anchor === anchor && !file.details);
    if (isOnPage() && isPending) run(revealFile(anchor));
  });

  const findFile = (node: TreeNode): ChangedFile | undefined => filesByPath().get(node.path);

  const linkTo = (node: TreeNode): string | undefined => {
    const file = findFile(node);
    return file && `${props.diffLink ?? ''}#${file.anchor}`;
  };

  const openNode = (node: TreeNode): void => {
    const file = findFile(node);
    if (!file) return;
    if (props.diffLink === undefined) run(revealFile(file.anchor));
    else location.assign(`${props.diffLink}#${file.anchor}`);
  };

  const openFirstMatch = (): void => {
    const node = tree.findFirstFile();
    if (node) openNode(node);
  };

  const describe = (node: TreeNode): string | undefined => {
    const file = findFile(node);
    return file?.previousPath && `${file.previousPath} → ${file.path}`;
  };

  return (
    <div class="panel">
      <Show when={props.diff.isReviewable}>
        <ReviewProgress viewed={viewedCount()} diff={props.diff} />
      </Show>
      <FilterBar tree={tree} onSubmit={openFirstMatch}>
        <Show when={props.diff.isReviewable}>
          <IconButton
            label="Hide viewed files"
            isPressed={areViewedHidden()}
            onClick={() => setAreViewedHidden((previous) => !previous)}
          >
            <EyeOff size={15} />
          </IconButton>
        </Show>
        <IconButton
          label={areAllOpen() ? 'Collapse all folders' : 'Expand all folders'}
          onClick={() => {
            tree.setAllExpanded(setAreAllOpen((previous) => !previous));
          }}
        >
          <Show when={areAllOpen()} fallback={<ChevronsUpDown size={15} />}>
            <ChevronsDownUp size={15} />
          </Show>
        </IconButton>
      </FilterBar>
      <Switch
        fallback={
          <TreeView
            label="Changed files"
            rows={tree.rows()}
            currentPath={currentPath()}
            terms={tree.terms()}
            isColoured={props.preferences.colouredIcons}
            isLight={props.isLight}
            showsFullNames={props.preferences.fullNamesOnHover}
            initialScroll={tree.initialScroll}
            isExpanded={tree.isExpanded}
            onToggle={tree.toggle}
            linkTo={linkTo}
            onOpen={isOnPage() ? openNode : undefined}
            onScroll={tree.saveScroll}
            describe={describe}
            renderDetails={(node) => (
              <Show when={findFile(node())}>
                {(file) => (
                  <ChangeDetails
                    file={file()}
                    isReviewable={props.diff.isReviewable && isOnPage()}
                  />
                )}
              </Show>
            )}
          />
        }
      >
        <Match when={props.diff.files.length === 0}>
          <Notice>
            <p>There are no changed files.</p>
          </Notice>
        </Match>
        <Match when={tree.rows().length === 0}>
          <Notice>
            <p>
              {tree.isFiltered() ? 'No file matches this filter.' : 'You have viewed all files.'}
            </p>
          </Notice>
        </Match>
      </Switch>
      <Show when={props.diff.isIncomplete}>
        <div class="panel-hint">
          <span>There are more changed files.</span>
          <Show when={isOnPage()} fallback={<a href={props.diffLink}>Show them</a>}>
            <button
              type="button"
              class="text-button"
              onClick={() => {
                run(loadMoreFiles());
              }}
            >
              Load more
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
}

const ReviewProgress = (props: { readonly viewed: number; readonly diff: Diff }): JSX.Element => (
  <div class="progress">
    <span>
      {props.viewed} of {describeFileCount(props.diff)} viewed
    </span>
    <progress value={props.viewed} max={props.diff.files.length} aria-label="Viewed files" />
  </div>
);

function ChangeDetails(props: {
  readonly file: ChangedFile;
  readonly isReviewable: boolean;
}): JSX.Element {
  const badge = () => CHANGE_BADGES[props.file.change];

  return (
    <span class="change">
      <Show when={props.file.details}>
        {(details) => (
          <>
            <Show when={details().conversations}>
              {(count) => (
                <span class="conversations" title={`Conversations: ${count()}`}>
                  <MessageSquare size={12} />
                  {count()}
                </span>
              )}
            </Show>
            <Show when={details().lines.additions}>
              {(count) => <span class="additions">+{count()}</span>}
            </Show>
            <Show when={details().lines.deletions}>
              {(count) => <span class="deletions">−{count()}</span>}
            </Show>
          </>
        )}
      </Show>
      <span class={`badge ${props.file.change}`} title={badge()[1]}>
        {badge()[0]}
      </span>
      <Show when={props.isReviewable && props.file.details}>
        <button
          type="button"
          class="viewed"
          role="checkbox"
          tabindex="-1"
          aria-checked={props.file.isViewed}
          aria-label="Viewed"
          title={props.file.isViewed ? 'Mark as not viewed' : 'Mark as viewed'}
          onClick={() => {
            toggleViewed(props.file.anchor);
          }}
        >
          <Check size={12} />
        </button>
      </Show>
    </span>
  );
}
