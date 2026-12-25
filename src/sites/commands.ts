import { browser } from 'wxt/browser';

import { toRecord } from '../settings/record';

const SIDEBAR_COMMANDS = ['toggle-sidebar', 'focus-filter'] as const;

/** The keyboard shortcuts from the manifest. */
export type SidebarCommand = (typeof SIDEBAR_COMMANDS)[number];

const parseCommand = (value: unknown): SidebarCommand | undefined =>
  SIDEBAR_COMMANDS.find((command) => command === value);

/** Forwards a keyboard shortcut to the sidebar in the active tab. */
export async function sendCommand(name: string): Promise<void> {
  const command = parseCommand(name);
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!command || tab?.id === undefined) return;

  // Most tabs have no sidebar. Nobody listens there and the browser reports that as an error.
  await browser.tabs.sendMessage(tab.id, { command }).catch(() => undefined);
}

/** Listens for keyboard shortcuts. Returns a function that stops listening. */
export function onCommand(handle: (command: SidebarCommand) => void): () => void {
  const listener = (message: unknown): void => {
    const command = parseCommand(toRecord(message).command);
    if (command) handle(command);
  };
  browser.runtime.onMessage.addListener(listener);
  return () => {
    browser.runtime.onMessage.removeListener(listener);
  };
}
