import { storage } from 'wxt/utils/storage';

import { toRecord } from './record';

/** The choices of a visitor. They follow the visitor to other browsers through browser sync. */
export interface Preferences {
  /** Uses a coloured icon for every file type instead of plain outlines. */
  readonly colouredIcons: boolean;
  /** Shows a chain of directories without other contents as a single row. */
  readonly mergeDirectories: boolean;
  /** Extends a name that does not fit across the edge of the sidebar while the pointer is on it. */
  readonly fullNamesOnHover: boolean;
  /** Opens an unpinned sidebar when the pointer touches the edge button. */
  readonly openOnHover: boolean;
  /** Shows the sidebar on pages without code too, for example on issues and releases. */
  readonly showOnAllPages: boolean;
  /** Hides the file tree that Forgejo itself shows next to a diff. */
  readonly replaceDiffTree: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  colouredIcons: true,
  mergeDirectories: true,
  fullNamesOnHover: true,
  openOnHover: true,
  showOnAllPages: true,
  replaceDiffTree: true,
};

const preferenceNames = Object.keys(DEFAULT_PREFERENCES) as (keyof Preferences)[];

/** Restores preferences from storage. Unknown or damaged values fall back to their default. */
export function parsePreferences(stored: unknown): Preferences {
  const values = toRecord(stored);
  const read = (name: keyof Preferences): boolean => {
    const value = values[name];
    return typeof value === 'boolean' ? value : DEFAULT_PREFERENCES[name];
  };
  return Object.fromEntries(
    preferenceNames.map((name) => [name, read(name)]),
  ) as unknown as Preferences;
}

export const areSamePreferences = (left: Preferences, right: Preferences): boolean =>
  preferenceNames.every((name) => left[name] === right[name]);

const item = storage.defineItem<unknown>('sync:preferences');

export const loadPreferences = async (): Promise<Preferences> =>
  parsePreferences(await item.getValue());

export const savePreferences = (preferences: Preferences): Promise<void> =>
  item.setValue(preferences);

/** Reports every change, no matter which page made it. Returns a function that stops this. */
export const watchPreferences = (onChange: (preferences: Preferences) => void): (() => void) =>
  item.watch((stored) => {
    onChange(parsePreferences(stored));
  });
