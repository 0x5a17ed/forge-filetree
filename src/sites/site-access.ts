import { browser } from 'wxt/browser';

import { toRecord } from '../settings/record';
import type { OriginPattern } from './origins';

/**
 * Manages on which forges the sidebar runs.
 *
 * The host permissions of the browser are the only record of this. There is no list of forges
 * that could disagree with what the browser enforces.
 */

const CONTENT_SCRIPT_ID = 'forge';
const CONTENT_SCRIPT_FILE = '/content-scripts/forge.js';

const parseOrigins = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];

export const listAllowedOrigins = async (): Promise<string[]> =>
  (await browser.permissions.getAll()).origins ?? [];

/** The forges that come with the extension. Their access cannot be handed back. */
export const listBuiltInOrigins = (): readonly string[] =>
  parseOrigins(toRecord(browser.runtime.getManifest()).host_permissions);

/** Asks the visitor for access. Browsers only allow this in direct response to a click. */
export const requestAccess = (origin: OriginPattern): Promise<boolean> =>
  browser.permissions.request({ origins: [origin] });

export const revokeAccess = (origin: string): Promise<boolean> =>
  browser.permissions.remove({ origins: [origin] });

export const hasAccess = (origin: OriginPattern): Promise<boolean> =>
  browser.permissions.contains({ origins: [origin] });

async function updateRegistration(): Promise<void> {
  const matches = await listAllowedOrigins();
  const registered = await browser.scripting.getRegisteredContentScripts({
    ids: [CONTENT_SCRIPT_ID],
  });
  if (matches.length === 0) {
    if (registered.length > 0) {
      await browser.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
    }
    return;
  }

  const script = {
    id: CONTENT_SCRIPT_ID,
    js: [CONTENT_SCRIPT_FILE],
    matches,
    runAt: 'document_start' as const,
  };
  await (registered.length > 0
    ? browser.scripting.updateContentScripts([script])
    : browser.scripting.registerContentScripts([script]));
}

let pendingUpdate: Promise<void> = Promise.resolve();

/**
 * Makes the sidebar run on exactly the allowed forges.
 *
 * Updates wait for each other. Starting the browser and changing a permission can overlap, and
 * registering the same script twice is an error.
 */
export function syncContentScript(): Promise<void> {
  pendingUpdate = pendingUpdate.catch(() => undefined).then(updateRegistration);
  return pendingUpdate;
}

/** Starts the sidebar in tabs that were open before it was allowed to run there. */
export async function startInOpenTabs(origins: readonly string[]): Promise<void> {
  if (origins.length === 0) return;

  const tabs = await browser.tabs.query({ url: [...origins] });
  const tabIds = tabs.flatMap(({ id }) => (id === undefined ? [] : [id]));
  // Tabs that show an error page or that close in the meantime reject the script.
  await Promise.allSettled(
    tabIds.map((tabId) =>
      browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT_FILE] }),
    ),
  );
}
