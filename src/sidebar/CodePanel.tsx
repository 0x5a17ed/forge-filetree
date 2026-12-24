import { type JSX, Match, Show, Switch } from 'solid-js';

import type { DirectoryListing } from '../forge/directory-listing';
import type { GitRef } from '../forge/git-ref';
import { type CommitId, type RepoPath, ROOT_PATH } from '../forge/paths';
import { type RepositoryLink, sourceLink } from '../forge/repository';
import type { Preferences } from '../settings/preferences';
import type { TreeNode } from '../tree/node';
import type { TreeRow } from '../tree/rows';
import { describeTreeSize } from './file-count';
import { FilterBar } from './FilterBar';
import { FailureNotice, LoadingNotice, Notice } from './Notice';
import { createRepositoryTree } from './repository-tree';
import { createTreeState } from './tree-state';
import { TreeToolbar } from './TreeToolbar';
import { TreeView } from './TreeView';

/**
 * The forge has to deliver a page for every open directory that comes into view. This keeps a quick
 * scroll through a completely open tree from causing thousands of requests.
 */
const MAX_DIRECTORIES_TO_EXPAND = 500;

export interface CodePanelProps {
  readonly repository: RepositoryLink;
  readonly gitRef: GitRef;
  readonly commit: CommitId;
  /** The file or directory that the page shows. */
  readonly currentPath: RepoPath;
  /** The contents of the current path, if the page shows a directory. */
  readonly listing?: DirectoryListing | undefined;
  /** Whether the browser has read the page. It can still bring a listing before that. */
  readonly isPageRead: boolean;
  readonly preferences: Preferences;
  readonly isLight: boolean;
}

/** Shows all files of a repository at one commit. */
export function CodePanel(props: CodePanelProps): JSX.Element {
  // Each page shows a single commit. A different one always arrives with a new page.
  // eslint-disable-next-line solid/reactivity
  const { repository, commit, currentPath } = props;
  const contents = createRepositoryTree({
    repository,
    commit,
    pageListing: () => props.listing,
    isPageRead: () => props.isPageRead,
  });
  const tree = createTreeState({
    id: repository,
    entries: contents.entries,
    mergeDirectories: () => props.preferences.mergeDirectories,
    isOpenByDefault: false,
    findPlaceholder: (directory) => {
      const state = contents.findPlaceholder(directory.path);
      // What is already known remains usable while the rest is on its way.
      return state === 'loading' && directory.children.length > 0 ? undefined : state;
    },
  });
  contents.completeDirectory(ROOT_PATH);
  // A page that lists a directory should show the same contents in the tree.
  tree.reveal(currentPath);

  const linkTo = (node: TreeNode): string | undefined =>
    node.kind === 'submodule' ? node.link : sourceLink(repository, props.gitRef, node.path);

  const openFirstMatch = (): void => {
    const file = tree.findFirstFile();
    const link = file && linkTo(file);
    if (link) location.assign(link);
  };

  /** Whether the list of files has arrived. The number of files would be misleading without it. */
  const isListed = (): boolean =>
    !contents.isLoading() && !contents.isPartial() && !contents.failure();

  const findExpandObstacle = (): string | undefined => {
    // The filter works with what is known already and causes no requests.
    if (tree.isFiltered()) return undefined;
    if (contents.isPartial()) return 'This forge only lists the folders that you open.';
    return tree.directoryCount() > MAX_DIRECTORIES_TO_EXPAND
      ? 'This repository has too many folders to expand all of them.'
      : undefined;
  };

  const completeOpenDirectories = (rows: readonly TreeRow[]): void => {
    if (tree.isFiltered()) return;
    rows
      .filter((row) => row.kind === 'directory')
      .filter(tree.isExpanded)
      .forEach((directory) => {
        contents.completeDirectory(directory.path);
      });
  };

  return (
    <div class="panel">
      <FilterBar tree={tree} onSubmit={openFirstMatch} />
      <TreeToolbar tree={tree} expandObstacle={findExpandObstacle()}>
        <Show when={isListed()}>
          <span class="toolbar-text">{describeTreeSize(tree)}</span>
        </Show>
      </TreeToolbar>
      <Switch
        fallback={
          <TreeView
            label="Files"
            rows={tree.rows()}
            currentPath={props.currentPath}
            terms={tree.terms()}
            isColoured={props.preferences.colouredIcons}
            isLight={props.isLight}
            showsFullNames={props.preferences.fullNamesOnHover}
            initialScroll={tree.initialScroll}
            isExpanded={tree.isExpanded}
            onToggle={tree.toggle}
            linkTo={linkTo}
            onRetry={contents.retry}
            onScroll={tree.saveScroll}
            onRowsShown={completeOpenDirectories}
          />
        }
      >
        <Match when={contents.failure()}>
          {(failure) => <FailureNotice failure={failure()} onRetry={contents.retry} />}
        </Match>
        <Match when={contents.isLoading()}>
          <LoadingNotice />
        </Match>
        <Match when={tree.isFiltered() && tree.rows().length === 0}>
          <Notice>
            <p>No file matches this filter.</p>
          </Notice>
        </Match>
      </Switch>
      <Show when={contents.isPartial()}>
        <div class="panel-hint">
          <span>
            This forge does not provide a list of all files. The filter only finds files in folders
            that you have opened.
          </span>
          <button type="button" class="text-button" onClick={contents.retry}>
            Try again
          </button>
        </div>
      </Show>
      <Show when={!contents.failure() && contents.findPlaceholder(ROOT_PATH) === 'failed'}>
        <div class="panel-hint">
          <span>Some files are missing.</span>
          <button type="button" class="text-button" onClick={contents.retry}>
            Try again
          </button>
        </div>
      </Show>
    </div>
  );
}
