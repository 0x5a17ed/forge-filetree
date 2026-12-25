import { By, type WebDriver, type WebElement } from 'selenium-webdriver';

import type { Preferences } from '../../src/settings/preferences.ts';
import { PASSWORD } from './forge.ts';

const WAIT_TIMEOUT_MS = 10_000;

export interface RowText {
  readonly path: string;
  readonly label: string;
  readonly details: string;
  readonly isCurrent: boolean;
  readonly isViewed: boolean;
}

/** Operates the sidebar the way a visitor does. */
export class SidebarPage {
  private readonly driver: WebDriver;
  private readonly url: string;

  constructor(driver: WebDriver, url: string) {
    this.driver = driver;
    this.url = url;
  }

  async signIn(user: string): Promise<void> {
    await this.driver.get(`${this.url}/user/login`);
    await this.driver.findElement(By.id('user_name')).sendKeys(user);
    const password = await this.driver.findElement(By.id('password'));
    await password.sendKeys(PASSWORD);
    await password.submit();
    await this.waitFor('signed in', async () => !(await this.path()).startsWith('/user/login'));
  }

  async open(path: string): Promise<void> {
    await this.driver.get(this.url + path);
  }

  /** The current address below the forge, including the fragment. */
  async path(): Promise<string> {
    return (await this.driver.getCurrentUrl()).slice(this.url.length);
  }

  async waitFor(what: string, isTrue: () => Promise<boolean>): Promise<void> {
    await this.driver.wait(isTrue, WAIT_TIMEOUT_MS, `wait for ${what}`);
  }

  /** Runs a function body with the shadow root of the sidebar as `root`. */
  private query<T>(body: string, ...args: unknown[]): Promise<T> {
    return this.driver.executeScript<T>(
      `const root = document.querySelector('forge-file-tree')?.shadowRoot; ${body}`,
      ...args,
    );
  }

  async find(selector: string): Promise<WebElement> {
    const host = await this.driver.findElement(By.css('forge-file-tree'));
    return (await host.getShadowRoot()).findElement(By.css(selector));
  }

  async has(selector: string): Promise<boolean> {
    return this.query('return Boolean(root?.querySelector(arguments[0]));', selector);
  }

  async isPresent(): Promise<boolean> {
    return this.driver.executeScript('return document.querySelector("forge-file-tree") !== null;');
  }

  async isVisible(): Promise<boolean> {
    return this.query('return root?.querySelector(".sidebar")?.hidden === false;');
  }

  async text(selector: string): Promise<string> {
    return this.query('return root?.querySelector(arguments[0])?.innerText ?? "";', selector);
  }

  async rows(): Promise<RowText[]> {
    return this.query(`return [...root?.querySelectorAll('.row[data-path]') ?? []].map((row) => ({
      path: row.dataset.path,
      label: row.querySelector('.row-label').innerText,
      details: row.querySelector('.change')?.innerText.replace(/\\s+/g, ' ').trim() ?? '',
      isCurrent: row.classList.contains('current'),
      isViewed: row.querySelector('.viewed')?.ariaChecked === 'true',
    }));`);
  }

  async findRow(path: string): Promise<RowText | undefined> {
    return (await this.rows()).find((row) => row.path === path);
  }

  async waitForRow(path: string, isRight: (row: RowText) => boolean = () => true): Promise<void> {
    await this.waitFor(`row ${path}`, async () => {
      const row = await this.findRow(path);
      return row !== undefined && isRight(row);
    });
  }

  async clickRow(path: string): Promise<void> {
    await this.waitForRow(path);
    await (await this.find(`.row[data-path='${path}'] .row-link`)).click();
  }

  /** Moves the pointer to the centre of an element in a row. */
  async pointAt(path: string, selector: string): Promise<void> {
    await this.waitForRow(path);
    const origin = await this.find(`.row[data-path='${path}'] ${selector}`);
    await this.driver.actions().move({ origin }).perform();
  }

  /** The edges of an element in pixels. */
  async edges(selector: string): Promise<Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>> {
    return this.query(
      `const { left, top, right, bottom } = root.querySelector(arguments[0]).getBoundingClientRect();
      return { left, top, right, bottom };`,
      selector,
    );
  }

  async clickButton(label: string): Promise<void> {
    await this.waitFor(`button ${label}`, () => this.has(`button[aria-label='${label}']`));
    await (await this.find(`button[aria-label='${label}']`)).click();
  }

  async toggleSetting(name: keyof Preferences): Promise<void> {
    await this.clickButton('Settings');
    await (await this.find(`input[name='${name}']`)).click();
    await this.clickButton('Close settings');
  }

  /** The space that the page leaves for the sidebar. */
  async pageMargin(): Promise<string> {
    return this.driver.executeScript(
      'return getComputedStyle(document.documentElement).marginLeft;',
    );
  }

  /** Lists icons that the browser failed to load. */
  async brokenIcons(): Promise<string[]> {
    return this.query(`return [...root.querySelectorAll('img')]
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.src);`);
  }
}
