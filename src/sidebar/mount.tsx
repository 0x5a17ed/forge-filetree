import { createEffect, createSignal, onCleanup } from 'solid-js';
import { render } from 'solid-js/web';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

import { DIFF_DATA_SELECTOR } from '../forge/diff';
import type { ForgePage } from '../forge/page';
import { type Layout, saveLayout } from '../settings/layout';
import preferencesCss from '../settings/preferences.css?inline';
import { type Preferences, savePreferences, watchPreferences } from '../settings/preferences';
import { onCommand } from '../sites/commands';
import { createFrame } from './frame';
import { hideDiffTree, reservePageSpace } from './page-space';
import { writeDockedSpace } from './session';
import { Sidebar } from './Sidebar';
import sidebarCss from './sidebar.css?inline';

export const HOST_ELEMENT = 'forge-file-tree';

export interface SidebarOptions {
  readonly page: ForgePage;
  readonly layout: Layout;
  readonly preferences: Preferences;
}

/** Runs a task whose failure has no consequences for the visitor. */
const run = (name: string, task: Promise<void>): void => {
  task.catch((error: unknown) => {
    console.error(`${name}:`, error);
  });
};

const isVisibleOn = (page: ForgePage, preferences: Preferences): boolean =>
  page.kind !== 'other' || preferences.showOnAllPages;

function SidebarRoot(props: SidebarOptions & { readonly shadow: ShadowRoot }) {
  // eslint-disable-next-line solid/reactivity -- Storage provides the initial value only.
  const [preferences, setPreferences] = createSignal(props.preferences);
  onCleanup(watchPreferences(setPreferences));

  const frame = createFrame({
    // eslint-disable-next-line solid/reactivity -- Storage provides the initial value only.
    layout: props.layout,
    onLayoutChange: (layout) => {
      run('save layout', saveLayout(layout));
    },
    isTyping: () => props.shadow.activeElement?.matches('input[type="text"]') ?? false,
  });

  const isActive = (): boolean => isVisibleOn(props.page, preferences());
  const dockedWidth = (): number => (isActive() && frame.isDocked() ? frame.width() : 0);
  createEffect(() => {
    const width = dockedWidth();
    reservePageSpace(width);
    writeDockedSpace(width > 0 ? { repository: props.page.repository.link, width } : undefined);
  });
  const hasDiff = document.querySelector(DIFF_DATA_SELECTOR) !== null;
  createEffect(() => {
    hideDiffTree(hasDiff && dockedWidth() > 0 && preferences().replaceDiffTree);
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
          page={props.page}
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
): Promise<void> {
  const ui = await createShadowRootUi(context, {
    name: HOST_ELEMENT,
    position: 'inline',
    anchor: 'html',
    append: 'last',
    css: `${preferencesCss}\n${sidebarCss}`,
    // Keeps typing in the sidebar from triggering the keyboard shortcuts of the page.
    isolateEvents: ['keydown', 'keyup', 'keypress'],
    onMount: (container, shadow) =>
      render(() => <SidebarRoot {...options} shadow={shadow} />, container),
    onRemove: (dispose) => dispose?.(),
  });
  ui.mount();
}
