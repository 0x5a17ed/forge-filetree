import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';

import { startInOpenTabs, syncContentScript } from '../../../src/sites/site-access';

const SCRIPT_ID = 'forge';

/** Stands in for the browser and rejects what a real one would reject. */
class BrowserState {
  allowed: string[] = [];
  registered: string[] | undefined;

  register(matches: string[]): void {
    if (this.registered) throw new Error(`Duplicate script ID '${SCRIPT_ID}'`);
    this.registered = matches;
  }

  update(matches: string[]): void {
    if (!this.registered) throw new Error(`Nonexistent script ID '${SCRIPT_ID}'`);
    this.registered = matches;
  }
}

let state: BrowserState;
const executeScript = vi.fn();
const queryTabs = vi.fn();

beforeEach(() => {
  state = new BrowserState();
  Object.assign(browser.permissions, {
    getAll: () => Promise.resolve({ origins: [...state.allowed], permissions: [] }),
  });
  Object.assign(browser.tabs, { query: queryTabs });
  Object.assign(browser, {
    scripting: {
      getRegisteredContentScripts: () =>
        Promise.resolve(state.registered ? [{ id: SCRIPT_ID, matches: state.registered }] : []),
      registerContentScripts: ([script]: { matches: string[] }[]) =>
        Promise.resolve().then(() => {
          state.register(script?.matches ?? []);
        }),
      updateContentScripts: ([script]: { matches: string[] }[]) =>
        Promise.resolve().then(() => {
          state.update(script?.matches ?? []);
        }),
      unregisterContentScripts: () =>
        Promise.resolve().then(() => {
          state.registered = undefined;
        }),
      executeScript,
    },
  });
});

describe('syncContentScript', () => {
  it('follows the permissions of the browser', async () => {
    state.allowed = ['https://codeberg.org/*'];
    await syncContentScript();
    expect(state.registered).toEqual(['https://codeberg.org/*']);

    state.allowed = ['https://codeberg.org/*', 'https://git.example.org/*'];
    await syncContentScript();
    expect(state.registered).toEqual(state.allowed);
  });

  it('stops everywhere once no forge is left', async () => {
    state.allowed = ['https://codeberg.org/*'];
    await syncContentScript();
    state.allowed = [];
    await syncContentScript();
    expect(state.registered).toBeUndefined();
  });

  it('does not register twice when changes overlap', async () => {
    state.allowed = ['https://codeberg.org/*'];
    await Promise.all([syncContentScript(), syncContentScript(), syncContentScript()]);
    expect(state.registered).toEqual(['https://codeberg.org/*']);
  });

  it('recovers from a failure', async () => {
    vi.spyOn(browser.permissions, 'getAll').mockRejectedValueOnce(new Error('shutting down'));
    await expect(syncContentScript()).rejects.toThrow('shutting down');
    state.allowed = ['https://codeberg.org/*'];
    await syncContentScript();
    expect(state.registered).toEqual(['https://codeberg.org/*']);
  });
});

describe('startInOpenTabs', () => {
  it('starts in every tab even if one of them refuses', async () => {
    queryTabs.mockResolvedValue([{ id: 1 }, { id: 2 }, {}]);
    executeScript.mockRejectedValueOnce(new Error('Frame shows an error page'));
    await startInOpenTabs(['https://git.example.org/*']);
    expect(executeScript).toHaveBeenCalledTimes(2);
  });

  it('does not touch any tab without an origin', async () => {
    queryTabs.mockClear();
    await startInOpenTabs([]);
    expect(queryTabs).not.toHaveBeenCalled();
  });
});
