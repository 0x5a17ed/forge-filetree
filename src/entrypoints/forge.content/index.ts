import { defineContentScript } from 'wxt/utils/define-content-script';

import { isForgeDocument, readForgePage } from '../../forge/page';
import { loadLayout } from '../../settings/layout';
import { loadPreferences } from '../../settings/preferences';
import { mountSidebar } from '../../sidebar/mount';
import { reservePageSpace } from '../../sidebar/page-space';
import { readDockedSpace } from '../../sidebar/session';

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

/**
 * Makes room before the browser paints the page for the first time.
 *
 * The sidebar needs the complete page and can only appear later. Without this, the page would
 * jump to the right each time the visitor opens a file.
 */
function restorePageSpace(): void {
  const space = readDockedSpace();
  if (space && `${location.pathname}/`.startsWith(`${space.repository}/`)) {
    reservePageSpace(space.width);
  }
}

export default defineContentScript({
  registration: 'runtime',
  runAt: 'document_start',

  async main(context) {
    restorePageSpace();
    const [layout, preferences] = await Promise.all([
      loadLayout(),
      loadPreferences(),
      waitForDocument(),
    ]);

    const page = isForgeDocument(document) ? readForgePage(document, location.pathname) : undefined;
    if (page) await mountSidebar(context, { page, layout, preferences });
    else reservePageSpace(0);
  },
});
