import { text } from 'node:stream/consumers';

import type { Forge } from './forge.ts';
import { type Exchange, forward, passOn, startProxy } from './proxy.ts';

const REPORT_PATH = '/report-current-file';
const REPORT_TIMEOUT_MS = 5_000;

/**
 * Reports which file the sidebar highlights as soon as a visitor could see it.
 *
 * The page has to do this itself. The drivers of the browsers wait for complete pages.
 */
const REPORTER = `<script>
  const timer = setInterval(() => {
    const root = document.querySelector('forge-file-tree')?.shadowRoot;
    const row = root?.querySelector('.row.current');
    if (!row || getComputedStyle(row).visibility !== 'visible') return;
    clearInterval(timer);
    fetch('${REPORT_PATH}?' + encodeURIComponent(row.dataset.path));
  }, 10);
</script>`;

/** The end of the bar at the top of every page. */
const FIRST_PART_END = '</nav>';

export interface SlowForge extends Forge {
  /** Makes the next page stop after its first part until the sidebar shows a file. */
  readonly holdNextPage: () => void;
  /** The file that the sidebar highlighted before the held page was complete. */
  readonly earlyFile: () => string | undefined;
}

/** Puts a slow connection in front of a forge. */
export async function slowDownForge(target: string): Promise<SlowForge> {
  let isHolding = false;
  let earlyFile: string | undefined;
  /** Sends the rest of the held page. Missing when no page is held. */
  let finishPage: (() => void) | undefined;

  const sendInParts = (page: string, { outgoing }: Exchange): void => {
    const end = page.indexOf(FIRST_PART_END) + FIRST_PART_END.length;
    outgoing.write(page.slice(0, end) + REPORTER);
    const timeout = setTimeout(() => finishPage?.(), REPORT_TIMEOUT_MS);
    finishPage = () => {
      finishPage = undefined;
      clearTimeout(timeout);
      outgoing.end(page.slice(end));
    };
  };

  const proxy = await startProxy((exchange) => {
    const { incoming, outgoing } = exchange;
    if (incoming.url?.startsWith(REPORT_PATH)) {
      outgoing.end();
      // A report about a complete page comes too late.
      if (finishPage) earlyFile = decodeURIComponent(incoming.url.slice(REPORT_PATH.length + 1));
      finishPage?.();
      return;
    }

    const isHeld = isHolding && incoming.headers['sec-fetch-dest'] === 'document';
    if (isHeld) isHolding = false;
    forward(
      target,
      exchange,
      (answer) => {
        if (!isHeld) {
          passOn(answer, exchange);
          return;
        }
        outgoing.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        void text(answer).then((page) => {
          sendInParts(page, exchange);
        });
      },
      { 'accept-encoding': 'identity' },
    );
  });

  return {
    ...proxy,
    holdNextPage: () => {
      isHolding = true;
      earlyFile = undefined;
    },
    earlyFile: () => earlyFile,
  };
}
