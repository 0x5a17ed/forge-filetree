import { createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js';
import { render } from 'solid-js/web';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

import { DIFF_DATA_SELECTOR } from '../forge/diff';
import type { ForgePage } from '../forge/page';
import { saveLayout } from '../settings/layout';
import preferencesCss from '../settings/preferences.css?inline';
import {
  areSamePreferences,
  type Preferences,
  savePreferences,
  watchPreferences,
} from '../settings/preferences';
import type { Settings } from '../settings/settings';
import { onCommand } from '../sites/commands';
import { isAsExpected, type SidebarPage } from './expected-page';
import { createFrame } from './frame';
import { hideDiffTree, reservePageSpace } from './page-space';
import { writeLastRepository, writeLastSettings } from './session';
import { Sidebar } from './Sidebar';
import sidebarCss from './sidebar.css?inline';

export const HOST_ELEMENT = 'forge-file-tree';

/** What the sidebar knows about the page around it. */
interface PageView {
  readonly page: SidebarPage;
  /** Whether the browser has read the page. The page is only an expectation before that. */
  readonly isPageRead: boolean;
}

export interface SidebarOptions extends PageView {
  readonly settings: Settings;
}

export interface MountedSidebar {
  /** Hides everything without taking it out of the layout. */
  readonly setVisible: (isVisible: boolean) => void;
  /** Replaces settings that may be out of date. */
  readonly applySettings: (settings: Settings) => void;
  /** Replaces the expected page by what the browser has read. */
  readonly confirmPage: (page: ForgePage) => void;
  readonly remove: () => void;
}

/** Runs a task whose failure has no consequences for the visitor. */
const run = (name: string, task: Promise<void>): void => {
  task.catch((error: unknown) => {
    console.error(`${name}:`, error);
  });
};

const hasDiffData = (): boolean => document.querySelector(DIFF_DATA_SELECTOR) !== null;

const isVisibleOn = (page: SidebarPage, preferences: Preferences): boolean =>
  page.kind !== 'other' || preferences.showOnAllPages;

interface SidebarRootProps {
  readonly view: PageView;
  /** The settings from the storage. The visitor may change them here in the meantime. */
  readonly settings: Settings;
  readonly shadow: ShadowRoot;
}

function SidebarRoot(props: SidebarRootProps) {
  const page = createMemo(() => props.view.page);
  // eslint-disable-next-line solid/reactivity -- Storage provides the initial value only.
  const [preferences, setPreferences] = createSignal(props.settings.preferences, {
    equals: areSamePreferences,
  });
  onCleanup(watchPreferences(setPreferences));

  const frame = createFrame({
    // eslint-disable-next-line solid/reactivity -- Storage provides the initial value only.
    layout: props.settings.layout,
    onLayoutChange: (layout) => {
      run('save layout', saveLayout(layout));
    },
    isTyping: () => props.shadow.activeElement?.matches('input[type="text"]') ?? false,
  });

  createEffect(
    on(
      () => props.settings,
      (settings) => {
        setPreferences(settings.preferences);
        frame.applyLayout(settings.layout);
      },
      { defer: true },
    ),
  );
  createEffect(() => {
    const layout = { isPinned: frame.isPinned(), width: frame.width() };
    writeLastSettings({ layout, preferences: preferences() });
  });

  const isActive = (): boolean => isVisibleOn(page(), preferences());
  const dockedWidth = (): number => (isActive() && frame.isDocked() ? frame.width() : 0);
  createEffect(() => {
    reservePageSpace(dockedWidth());
  });
  createEffect(() => {
    if (props.view.isPageRead) writeLastRepository(page().repository);
  });
  const hasDiff = createMemo(() => props.view.isPageRead && hasDiffData());
  createEffect(() => {
    hideDiffTree(hasDiff() && dockedWidth() > 0 && preferences().replaceDiffTree);
  });
  onCleanup(() => {
    reservePageSpace(0);
    hideDiffTree(false);
  });

  const closeFromOutside = (event: PointerEvent): void => {
    if (event.target !== props.shadow.host) frame.close();
  };
  document.addEventListener('pointerdown', closeFromOutside);
  onCleanup(() => {
    document.removeEventListener('pointerdown', closeFromOutside);
  });

  return (
    <>
      {isActive() && (
        <Sidebar
          page={page()}
          isPageRead={props.view.isPageRead}
          frame={frame}
          preferences={preferences()}
          onPreferencesChange={(next) => {
            setPreferences(next);
            run('save preferences', savePreferences(next));
          }}
          onReady={(handle) => {
            onCleanup(onCommand(handle));
          }}
        />
      )}
    </>
  );
}

/** Adds the sidebar to the page and removes it when the extension goes away. */
export async function mountSidebar(
  context: ContentScriptContext,
  options: SidebarOptions,
): Promise<MountedSidebar> {
  const [view, setView] = createSignal<PageView>(options);
  const [settings, setSettings] = createSignal(options.settings);
  const ui = await createShadowRootUi(context, {
    name: HOST_ELEMENT,
    position: 'inline',
    anchor: 'html',
    append: 'last',
    css: `${preferencesCss}\n${sidebarCss}`,
    // Keeps typing in the sidebar from triggering the keyboard shortcuts of the page.
    isolateEvents: ['keydown', 'keyup', 'keypress'],
    onMount: (container, shadow) =>
      render(() => <SidebarRoot view={view()} settings={settings()} shadow={shadow} />, container),
    onRemove: (dispose) => dispose?.(),
  });
  ui.mount();

  return {
    setVisible: (isVisible) => {
      ui.shadowHost.classList.toggle('invisible', !isVisible);
    },
    applySettings: setSettings,
    confirmPage: (page) => {
      setView((previous) => {
        // Keeping the page keeps the tree as it is. Any page may bring changes along, though.
        const isUnchanged = isAsExpected(previous.page, page) && !hasDiffData();
        return { page: isUnchanged ? previous.page : page, isPageRead: true };
      });
    },
    remove: ui.remove,
  };
}
