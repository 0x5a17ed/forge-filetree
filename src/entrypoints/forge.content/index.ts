import type { ContentScriptContext } from 'wxt/utils/content-script-context';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { type ForgePage, hasStarted, isForgeDocument, readForgePage } from '../../forge/page';
import { loadSettings } from '../../settings/settings';
import { expectPage } from '../../sidebar/expected-page';
import { type MountedSidebar, mountSidebar } from '../../sidebar/mount';
import { readLastSettings } from '../../sidebar/session';

const waitForDocument = (): Promise<void> =>
  new Promise((resolve) => {
    if (document.readyState !== 'loading') resolve();
    else {
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          resolve();
        },
        { once: true },
      );
    }
  });

/** Waits until the browser has something of the page to show. */
const waitForContent = (): Promise<void> =>
  new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!hasStarted(document)) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(document, { childList: true, subtree: true });
    void waitForDocument().then(() => {
      observer.disconnect();
      resolve();
    });
  });

const readPage = (): ForgePage | undefined =>
  isForgeDocument(document) ? readForgePage(document, location.pathname) : undefined;

/**
 * Shows the sidebar before the browser paints the page for the first time.
 *
 * Everything comes from the previous page of the same tab. Waiting for the page, or only for the
 * storage of the extension, would make the sidebar flash whenever the visitor opens a file.
 */
async function mountEarly(context: ContentScriptContext): Promise<MountedSidebar | undefined> {
  const page = expectPage(location.pathname);
  const settings = readLastSettings();
  if (!page || !settings) return undefined;

  const sidebar = await mountSidebar(context, { page, isPageRead: false, settings });
  // Chromium keeps the previous page on the screen until there is something new to see. A visible
  // sidebar would end this too early and stand next to an empty page.
  sidebar.setVisible(false);
  void waitForContent().then(() => {
    sidebar.setVisible(true);
  });
  return sidebar;
}

export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_start',

  async main(context) {
    // Browsers turn plain text and pictures into documents as well.
    if (document.contentType !== 'text/html') return;

    const sidebar = await mountEarly(context);
    const settings = await loadSettings();
    sidebar?.applySettings(settings);

    await waitForDocument();
    const page = readPage();
    if (!page) sidebar?.remove();
    else if (sidebar) sidebar.confirmPage(page);
    else await mountSidebar(context, { page, isPageRead: true, settings });
  },
});
