import { defineContentScript } from 'wxt/utils/define-content-script';

/** Runs on the pages of allowed forges. The background script registers it for each of them. */
export default defineContentScript({
  registration: 'runtime',
  main: () => undefined,
});
