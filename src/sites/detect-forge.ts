import { browser } from 'wxt/browser';

/**
 * Looks for the configuration object that Forgejo writes into every page.
 *
 * The browser runs this function inside of the tab, so it cannot refer to anything outside.
 */
const hasForgeConfiguration = (): boolean =>
  [...document.head.querySelectorAll('script:not([src])')].some(
    ({ textContent }) =>
      textContent.includes('appSubUrl:') && textContent.includes('assetUrlPrefix:'),
  );

/** Checks a tab that the visitor opened the popup on. This works without access to its host. */
export async function isForgeTab(tabId: number): Promise<boolean> {
  try {
    const [injection] = await browser.scripting.executeScript({
      target: { tabId },
      func: hasForgeConfiguration,
    });
    return injection?.result === true;
  } catch {
    // Browsers protect some pages, for example their extension stores.
    return false;
  }
}
