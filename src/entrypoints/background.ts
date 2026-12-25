import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import { sendCommand } from '../sites/commands';
import { listAllowedOrigins, startInOpenTabs, syncContentScript } from '../sites/site-access';

/** Runs a task whose failure nobody else would notice. */
function run(name: string, task: Promise<void>): void {
  task.catch((error: unknown) => {
    console.error(`${name}:`, error);
  });
}

async function startOnAllowedForges(): Promise<void> {
  await syncContentScript();
  await startInOpenTabs(await listAllowedOrigins());
}

async function startOnNewForges(origins: readonly string[]): Promise<void> {
  await syncContentScript();
  await startInOpenTabs(origins);
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    run('start after installation', startOnAllowedForges());
  });
  browser.runtime.onStartup.addListener(() => {
    run('register content script', syncContentScript());
  });
  browser.permissions.onAdded.addListener(({ origins = [] }) => {
    run('start on new forge', startOnNewForges(origins));
  });
  browser.permissions.onRemoved.addListener(() => {
    run('register content script', syncContentScript());
  });
  browser.commands.onCommand.addListener((name) => {
    run('forward keyboard shortcut', sendCommand(name));
  });
});
