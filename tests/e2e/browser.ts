import { resolve } from 'node:path';

import { Browser, Builder, Capabilities, type WebDriver } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';
import firefox from 'selenium-webdriver/firefox.js';

export const BROWSER_NAMES = ['chrome', 'firefox'] as const;

export type BrowserName = (typeof BROWSER_NAMES)[number];

const WINDOW_SIZE = { width: 1400, height: 900 };

const extensionPath = (name: BrowserName): string =>
  resolve(import.meta.dirname, `../../.output/${name}-mv3-e2e`);

/**
 * Starts Chromium with the extension.
 *
 * Chrome itself no longer loads unpacked extensions from the command line. Chromium and Chrome for
 * Testing still do.
 */
async function startChrome(): Promise<WebDriver> {
  const options = new chrome.Options();
  options.addArguments(
    '--headless=new',
    `--window-size=${WINDOW_SIZE.width},${WINDOW_SIZE.height}`,
    `--load-extension=${extensionPath('chrome')}`,
  );
  const { CHROME_BINARY, CHROMEDRIVER } = process.env;
  if (CHROME_BINARY) options.setChromeBinaryPath(CHROME_BINARY);

  return new Builder()
    .withCapabilities(Capabilities.chrome())
    .forBrowser(Browser.CHROME)
    .setChromeOptions(options)
    .setChromeService(new chrome.ServiceBuilder(CHROMEDRIVER))
    .build();
}

async function startFirefox(): Promise<WebDriver> {
  const options = new firefox.Options();
  options.addArguments('-headless');
  const { FIREFOX_BINARY, GECKODRIVER } = process.env;
  if (FIREFOX_BINARY) options.setBinary(FIREFOX_BINARY);

  const driver = await new Builder()
    .forBrowser(Browser.FIREFOX)
    .setFirefoxOptions(options)
    .setFirefoxService(new firefox.ServiceBuilder(GECKODRIVER))
    .build();
  if (!(driver instanceof firefox.Driver)) throw new Error('start Firefox: unexpected driver');

  await driver.manage().window().setRect(WINDOW_SIZE);
  await driver.installAddon(extensionPath('firefox'), true);
  return driver;
}

export const startBrowser = (name: BrowserName): Promise<WebDriver> =>
  name === 'chrome' ? startChrome() : startFirefox();
