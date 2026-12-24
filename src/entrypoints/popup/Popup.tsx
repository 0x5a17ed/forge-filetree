import { createResource, type JSX, Match, Switch } from 'solid-js';
import { browser } from 'wxt/browser';

import { isForgeTab } from '../../sites/detect-forge';
import { describeOrigin, type OriginPattern, toOriginPattern } from '../../sites/origins';
import {
  hasAccess,
  listBuiltInOrigins,
  requestAccess,
  revokeAccess,
} from '../../sites/site-access';

type TabState =
  | { readonly kind: 'unsupported' }
  | {
      readonly kind: 'available';
      readonly tabId: number;
      readonly origin: OriginPattern;
      readonly isForge: boolean;
    }
  | {
      readonly kind: 'enabled';
      readonly tabId: number;
      readonly origin: OriginPattern;
      readonly isBuiltIn: boolean;
    };

async function inspectActiveTab(): Promise<TabState> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const origin = toOriginPattern(tab?.url ?? '');
  if (tab?.id === undefined || !origin) return { kind: 'unsupported' };

  const target = { tabId: tab.id, origin };
  if (await hasAccess(origin)) {
    return { kind: 'enabled', ...target, isBuiltIn: listBuiltInOrigins().includes(origin) };
  }
  return { kind: 'available', ...target, isForge: await isForgeTab(tab.id) };
}

/** Turns the sidebar on and off for the forge in the current tab. */
export function Popup(): JSX.Element {
  const [state, { refetch }] = createResource(inspectActiveTab);
  const find = <K extends TabState['kind']>(
    kind: K,
  ): Extract<TabState, { kind: K }> | undefined => {
    const current = state();
    return current?.kind === kind ? (current as Extract<TabState, { kind: K }>) : undefined;
  };

  // The background script notices the new permission and starts the sidebar. Some browsers close
  // the popup while they ask the visitor, so nothing important may happen here afterwards.
  const enable = (origin: OriginPattern): void => {
    requestAccess(origin).then(refetch, (error: unknown) => {
      console.error('request access:', error);
    });
  };

  const disable = async (tabId: number, origin: OriginPattern): Promise<void> => {
    await revokeAccess(origin);
    await browser.tabs.reload(tabId);
    window.close();
  };

  return (
    <main class="popup">
      <Switch>
        <Match when={find('unsupported')}>
          <h1>No forge on this page</h1>
          <p class="muted">Open a repository on a Forgejo forge to see its file tree.</p>
        </Match>
        <Match when={find('available')}>
          {(tab) => (
            <>
              <h1>{describeOrigin(tab().origin)}</h1>
              <p class="muted">
                {tab().isForge
                  ? 'This is a Forgejo forge. Your browser asks for permission before the file tree can appear here.'
                  : 'This page does not look like a Forgejo forge.'}
              </p>
              <button
                type="button"
                class="button"
                classList={{ primary: tab().isForge }}
                onClick={() => {
                  enable(tab().origin);
                }}
              >
                {tab().isForge ? 'Show file tree here' : 'Show file tree here anyway'}
              </button>
            </>
          )}
        </Match>
        <Match when={find('enabled')}>
          {(tab) => (
            <>
              <h1>{describeOrigin(tab().origin)}</h1>
              <p class="muted">The file tree appears on the repositories of this forge.</p>
              {!tab().isBuiltIn && (
                <button
                  type="button"
                  class="button"
                  onClick={() => void disable(tab().tabId, tab().origin)}
                >
                  Remove from this forge
                </button>
              )}
            </>
          )}
        </Match>
      </Switch>
      <button
        type="button"
        class="button"
        onClick={() => {
          void browser.runtime.openOptionsPage().then(() => {
            window.close();
          });
        }}
      >
        Settings
      </button>
    </main>
  );
}
