import GitBranch from 'lucide-solid/icons/git-branch';
import GitCommit from 'lucide-solid/icons/git-commit-vertical';
import GitPullRequest from 'lucide-solid/icons/git-pull-request';
import ListTree from 'lucide-solid/icons/list-tree';
import Pin from 'lucide-solid/icons/pin';
import PinOff from 'lucide-solid/icons/pin-off';
import Settings from 'lucide-solid/icons/settings';
import Tag from 'lucide-solid/icons/tag';
import X from 'lucide-solid/icons/x';
import { type Accessor, createSignal, type JSX, Match, Show, Switch } from 'solid-js';

import type { GitRef } from '../forge/git-ref';
import type { ForgePage } from '../forge/page';
import { ROOT_PATH } from '../forge/paths';
import { sourceLink } from '../forge/repository';
import type { Preferences } from '../settings/preferences';
import { PreferencesForm } from '../settings/PreferencesForm';
import type { SidebarCommand } from '../sites/commands';
import { describeFileCount } from './file-count';
import { CodePanel } from './CodePanel';
import type { SidebarPage } from './expected-page';
import type { Frame } from './frame';
import { IconButton } from './IconButton';
import { FailureNotice, LoadingNotice, Notice } from './Notice';
import { ReviewPanel } from './ReviewPanel';
import { createCodeView, createDiffSource, type DiffSource } from './sources';
import { createIsLight } from './theme';

export interface SidebarProps {
  /** A new page replaces the contents. The frame around them stays. */
  readonly page: SidebarPage;
  /** Whether the browser has read the page. Everything about it is only expected before that. */
  readonly isPageRead: boolean;
  readonly frame: Frame;
  readonly preferences: Preferences;
  readonly onPreferencesChange: (preferences: Preferences) => void;
  /** Registers the function that carries out keyboard shortcuts. */
  readonly onReady: (handle: (command: SidebarCommand) => void) => void;
}

/** The sidebar together with the button that brings it back. */
export function Sidebar(props: SidebarProps): JSX.Element {
  const [areSettingsOpen, setAreSettingsOpen] = createSignal(false);
  const frame = () => props.frame;
  let sidebar!: HTMLElement;

  const focusFilter = (): void => {
    setAreSettingsOpen(false);
    frame().open();
    sidebar.querySelector<HTMLInputElement>('.filter-input')?.select();
  };

  // The shortcuts stay the same for as long as the sidebar exists.
  // eslint-disable-next-line solid/reactivity
  props.onReady((command) => {
    if (command === 'focus-filter') focusFilter();
    else frame().toggle();
  });

  return (
    <>
      <Show when={!frame().isVisible()}>
        <button
          type="button"
          class="edge-button"
          title="Show file tree"
          aria-label="Show file tree"
          onClick={() => {
            frame().open();
          }}
          onPointerEnter={() => {
            if (props.preferences.openOnHover) frame().hoverEdge();
          }}
          onPointerLeave={() => {
            frame().leaveEdge();
          }}
        >
          <ListTree size={18} />
        </button>
      </Show>
      <aside
        ref={sidebar}
        class="sidebar"
        classList={{ floating: !frame().isDocked() }}
        style={{ '--chosen-width': `${frame().width()}px` }}
        aria-label="File tree"
        hidden={!frame().isVisible()}
        onPointerEnter={() => {
          frame().enter();
        }}
        onPointerLeave={() => {
          frame().leave();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') frame().close();
        }}
      >
        <Header page={props.page} frame={frame()} />
        <Show
          when={!areSettingsOpen()}
          fallback={
            <div class="settings">
              <h2>Settings</h2>
              <PreferencesForm
                preferences={props.preferences}
                onChange={props.onPreferencesChange}
              />
            </div>
          }
        >
          <Show
            when={props.page.kind !== 'pending' && props.page}
            fallback={<LoadingNotice />}
            keyed
          >
            {(page) => (
              <Contents
                page={page}
                isPageRead={props.isPageRead}
                frame={frame()}
                preferences={props.preferences}
              />
            )}
          </Show>
        </Show>
        <footer>
          <IconButton
            label={areSettingsOpen() ? 'Close settings' : 'Settings'}
            isPressed={areSettingsOpen()}
            onClick={() => setAreSettingsOpen((previous) => !previous)}
          >
            <Show when={areSettingsOpen()} fallback={<Settings size={15} />}>
              <X size={15} />
            </Show>
          </IconButton>
        </footer>
        <ResizeHandle frame={frame()} />
      </aside>
    </>
  );
}

function Header(props: { readonly page: SidebarPage; readonly frame: Frame }): JSX.Element {
  const repository = () => props.page.repository;
  const ownerLink = (): string => repository().link.slice(0, repository().link.lastIndexOf('/'));

  return (
    <header>
      <div class="title">
        <a href={ownerLink()}>{repository().owner}</a>
        <span class="separator">/</span>
        <a href={repository().link} class="repository">
          {repository().name}
        </a>
      </div>
      <IconButton
        label={props.frame.isPinned() ? 'Unpin sidebar' : 'Pin sidebar'}
        onClick={() => {
          props.frame.togglePin();
        }}
      >
        <Show when={props.frame.isPinned()} fallback={<Pin size={15} />}>
          <PinOff size={15} />
        </Show>
      </IconButton>
    </header>
  );
}

const RefIcon = (props: { readonly type: GitRef['type'] }): JSX.Element => (
  <Switch fallback={<GitBranch size={14} />}>
    <Match when={props.type === 'tag'}>
      <Tag size={14} />
    </Match>
    <Match when={props.type === 'commit'}>
      <GitCommit size={14} />
    </Match>
  </Switch>
);

/** Long hashes push everything else out of view and nobody reads them. */
const describeRef = (ref: GitRef): string =>
  ref.type === 'commit' ? ref.name.slice(0, 10) : ref.name;

interface ContentsProps {
  readonly page: ForgePage;
  readonly isPageRead: boolean;
  readonly frame: Frame;
  readonly preferences: Preferences;
}

/** Chooses between the changes and the files of the page. */
function Contents(props: ContentsProps): JSX.Element {
  const isLight = createIsLight();
  // Waits for the sidebar to open for the first time. A hidden sidebar should not cause requests.
  return (
    <Show when={props.frame.hasBeenVisible()}>
      <LoadedContents {...props} isLight={isLight} />
    </Show>
  );
}

function LoadedContents(
  props: ContentsProps & { readonly isLight: Accessor<boolean> },
): JSX.Element {
  // eslint-disable-next-line solid/reactivity -- The page never changes.
  const diffSource = createDiffSource(props.page);

  return (
    <Show when={diffSource} fallback={<BrowsePanel {...props} />}>
      {(source) => <ChangesPanel {...props} source={source()} />}
    </Show>
  );
}

/** Offers the changed files and, next to them, all files with the changes applied. */
function ChangesPanel(
  props: ContentsProps & { readonly isLight: Accessor<boolean>; readonly source: DiffSource },
): JSX.Element {
  const [tab, setTab] = createSignal<'changes' | 'files'>('changes');
  const pull = () => (props.page.kind === 'pull' ? props.page.pull : undefined);
  const headCommit = () => props.source.value()?.headCommit;

  return (
    <>
      <Show when={pull()}>
        {(request) => (
          <a class="subject" href={request().link} title={request().title}>
            <GitPullRequest size={14} />
            <span class="number">#{request().number}</span>
            <span class="subject-text">{request().title}</span>
          </a>
        )}
      </Show>
      <div class="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab() === 'changes'}
          onClick={() => setTab('changes')}
        >
          Changes
          <Show when={props.source.value()}>
            {(diff) => <span class="count">{describeFileCount(diff())}</span>}
          </Show>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab() === 'files'}
          disabled={!headCommit()}
          title={headCommit() ? undefined : 'These files belong to another repository.'}
          onClick={() => setTab('files')}
        >
          All files
        </button>
      </div>
      <Switch fallback={<LoadingNotice />}>
        <Match when={tab() === 'files' && headCommit()}>
          {(commit) => (
            <CodePanel
              repository={props.page.repository.link}
              gitRef={{ type: 'commit', name: commit() }}
              commit={commit()}
              currentPath={ROOT_PATH}
              isPageRead={props.isPageRead}
              preferences={props.preferences}
              isLight={props.isLight()}
            />
          )}
        </Match>
        <Match when={props.source.failure()}>
          {(failure) => <FailureNotice failure={failure()} onRetry={props.source.retry} />}
        </Match>
        <Match when={props.source.value()}>
          {(diff) => (
            <ReviewPanel
              id={pull()?.link ?? location.pathname}
              diff={diff()}
              diffLink={props.source.isOnPage ? undefined : `${pull()?.link ?? ''}/files`}
              preferences={props.preferences}
              isLight={props.isLight()}
            />
          )}
        </Match>
      </Switch>
    </>
  );
}

function BrowsePanel(props: ContentsProps & { readonly isLight: Accessor<boolean> }): JSX.Element {
  // eslint-disable-next-line solid/reactivity -- The page never changes.
  const view = createCodeView(props.page, () => props.isPageRead);
  const isCodePage = (): boolean => props.page.kind === 'code';

  return (
    <Switch fallback={<LoadingNotice />}>
      <Match when={view.failure()}>
        {(failure) => <FailureNotice failure={failure()} onRetry={view.retry} />}
      </Match>
      <Match when={view.value()?.location}>
        {(target) => (
          <>
            <a
              class="subject"
              href={sourceLink(props.page.repository.link, target().ref, ROOT_PATH)}
              title={target().ref.name}
            >
              <RefIcon type={target().ref.type} />
              <span class="subject-text">{describeRef(target().ref)}</span>
            </a>
            <CodePanel
              repository={props.page.repository.link}
              gitRef={target().ref}
              commit={target().commit}
              currentPath={isCodePage() ? target().path : ROOT_PATH}
              listing={view.value()?.listing}
              isPageRead={props.isPageRead}
              preferences={props.preferences}
              isLight={props.isLight()}
            />
          </>
        )}
      </Match>
      <Match when={view.value()}>
        <Notice>
          <p>This repository has no files yet.</p>
        </Notice>
      </Match>
    </Switch>
  );
}

function ResizeHandle(props: { readonly frame: Frame }): JSX.Element {
  const resize = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      props.frame.setWidth(event.clientX);
    }
  };

  return (
    <div
      class="resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuenow={props.frame.width()}
      tabindex="0"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={resize}
      onLostPointerCapture={() => {
        props.frame.saveWidth();
      }}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key];
        if (step === undefined) return;
        event.preventDefault();
        props.frame.setWidth(props.frame.width() + step);
        props.frame.saveWidth();
      }}
    />
  );
}
