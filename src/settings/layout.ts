import { storage } from 'wxt/utils/storage';

import { toRecord } from './record';

/** How the sidebar occupies the window. This stays on the device, unlike the preferences. */
export interface Layout {
  /** Whether the sidebar stays open next to the page. */
  readonly isPinned: boolean;
  /** The width in CSS pixels. */
  readonly width: number;
}

export const MIN_WIDTH = 200;
const MAX_WIDTH = 800;

export const DEFAULT_LAYOUT: Layout = { isPinned: true, width: 280 };

export const clampWidth = (width: number): number =>
  Math.round(Math.min(Math.max(width, MIN_WIDTH), MAX_WIDTH));

/** Restores the layout from storage. Damaged values fall back to their default. */
export function parseLayout(stored: unknown): Layout {
  const { isPinned, width } = toRecord(stored);
  return {
    isPinned: typeof isPinned === 'boolean' ? isPinned : DEFAULT_LAYOUT.isPinned,
    width:
      typeof width === 'number' && Number.isFinite(width)
        ? clampWidth(width)
        : DEFAULT_LAYOUT.width,
  };
}

const item = storage.defineItem<unknown>('local:layout');

export const loadLayout = async (): Promise<Layout> => parseLayout(await item.getValue());

export const saveLayout = (layout: Layout): Promise<void> => item.setValue(layout);
