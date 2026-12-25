import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';

import { Options } from '../../../src/entrypoints/options/Options';

let dispose: () => void;

const findLink = (text: string): HTMLAnchorElement | undefined =>
  [...document.querySelectorAll<HTMLAnchorElement>('header a')].find(
    (link) => link.textContent === text,
  );

/** Follows a link and waits until the page has noticed the new address. */
async function follow(link: HTMLAnchorElement | undefined): Promise<void> {
  const change = new Promise((resolve) => {
    window.addEventListener('hashchange', resolve, { once: true });
  });
  link?.click();
  await change;
}

beforeEach(() => {
  // Unlike a change of the hash, this does not announce itself with an event.
  history.replaceState(null, '', location.pathname);
  vi.spyOn(browser.runtime, 'getManifest').mockReturnValue({
    manifest_version: 3,
    name: 'Forge File Tree',
    version: '1.2.3',
  });
  Object.assign(browser.permissions, {
    getAll: () => Promise.resolve({ origins: [] }),
    onAdded: { addListener: vi.fn(), removeListener: vi.fn() },
    onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
  });
  dispose = render(() => <Options />, document.body);
});

afterEach(() => {
  dispose();
});

describe('the about view', () => {
  it('opens from the settings and leads back', async () => {
    expect(document.querySelector('h1')?.textContent).toBe('Forge File Tree');
    await follow(findLink('About'));
    expect(document.querySelector('h1')?.textContent).toBe('Forge File Tree 1.2.3');
    expect(document.querySelector('.add-forge')).toBeNull();

    await follow(findLink('Settings'));
    expect(document.querySelector('.add-forge')).not.toBeNull();
    expect(document.querySelector('.licence')).toBeNull();
  });

  it('shows all licences collapsed', async () => {
    await follow(findLink('About'));
    const licences = [...document.querySelectorAll<HTMLDetailsElement>('.licence')];
    expect(licences[0]?.textContent).toContain('The bext-forge-filetree Authors');
    expect(licences.map(({ open }) => open)).not.toContain(true);

    const summaries = licences
      .slice(1)
      .map((licence) =>
        [...(licence.querySelector('summary')?.children ?? [])].map((part) => part.textContent),
      );
    expect(summaries).toContainEqual(['solid-js', expect.stringMatching(/^\d+\.\d+\.\d+$/), 'MIT']);
    expect(summaries).toContainEqual(['vscode-icons', expect.any(String), 'CC-BY-SA-4.0']);
    for (const licence of licences) {
      expect(licence.querySelector('pre')?.textContent.length).toBeGreaterThan(500);
    }
  });
});
