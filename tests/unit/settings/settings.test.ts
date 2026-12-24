import { describe, expect, it } from 'vitest';

import { clampWidth, DEFAULT_LAYOUT, MIN_WIDTH, parseLayout } from '../../../src/settings/layout';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  parsePreferences,
  savePreferences,
} from '../../../src/settings/preferences';

describe('preferences', () => {
  it.each([undefined, null, 'text', 7, [], {}])('fall back to the defaults for %j', (stored) => {
    expect(parsePreferences(stored)).toEqual(DEFAULT_PREFERENCES);
  });

  it('keep valid values and replace damaged ones', () => {
    const stored = { colouredIcons: false, openOnHover: 'yes', unknown: true };
    expect(parsePreferences(stored)).toEqual({ ...DEFAULT_PREFERENCES, colouredIcons: false });
  });

  it('survive a round trip through the storage', async () => {
    const preferences = { ...DEFAULT_PREFERENCES, mergeDirectories: false };
    await savePreferences(preferences);
    await expect(loadPreferences()).resolves.toEqual(preferences);
  });
});

describe('layout', () => {
  it.each([undefined, null, { width: 'wide' }, { width: Number.NaN }])(
    'falls back to the default for %j',
    (stored) => {
      expect(parseLayout(stored)).toEqual(DEFAULT_LAYOUT);
    },
  );

  it('keeps the width within reasonable limits', () => {
    expect(clampWidth(10)).toBe(MIN_WIDTH);
    expect(clampWidth(10_000)).toBe(800);
    expect(parseLayout({ isPinned: false, width: 1 })).toEqual({
      isPinned: false,
      width: MIN_WIDTH,
    });
  });
});
