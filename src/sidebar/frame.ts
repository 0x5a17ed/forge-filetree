import { type Accessor, createEffect, createMemo, createSignal, onCleanup } from 'solid-js';

import { clampWidth, type Layout } from '../settings/layout';

/** The page needs this much room. The sidebar covers the page instead when there is less. */
const MIN_PAGE_WIDTH = 640;

const OPEN_DELAY_MS = 120;
const CLOSE_DELAY_MS = 350;

/** Decides whether the sidebar is visible and how much space it takes. */
export interface Frame {
  readonly width: Accessor<number>;
  readonly isPinned: Accessor<boolean>;
  /** Whether the page makes room for the sidebar. */
  readonly isDocked: Accessor<boolean>;
  readonly isVisible: Accessor<boolean>;
  readonly hasBeenVisible: Accessor<boolean>;
  readonly open: () => void;
  readonly close: () => void;
  /** Reacts to the keyboard shortcut. */
  readonly toggle: () => void;
  readonly togglePin: () => void;
  readonly hoverEdge: () => void;
  readonly leaveEdge: () => void;
  readonly enter: () => void;
  readonly leave: () => void;
  readonly setWidth: (width: number) => void;
  readonly saveWidth: () => void;
  /** Takes over a layout that is stored already. */
  readonly applyLayout: (layout: Layout) => void;
}

export interface FrameOptions {
  readonly layout: Layout;
  readonly onLayoutChange: (layout: Layout) => void;
  /** Whether the visitor is typing into the sidebar. */
  readonly isTyping: () => boolean;
}

function createWindowWidth(): Accessor<number> {
  const [width, setWidth] = createSignal(window.innerWidth);
  const update = (): void => {
    setWidth(window.innerWidth);
  };
  window.addEventListener('resize', update);
  onCleanup(() => {
    window.removeEventListener('resize', update);
  });
  return width;
}

export function createFrame(options: FrameOptions): Frame {
  const [layout, setLayout] = createSignal(options.layout);
  // An unpinned sidebar opens on top of the page and goes away on its own.
  const [isFloatingOpen, setIsFloatingOpen] = createSignal(false);
  const windowWidth = createWindowWidth();

  const canDock = createMemo(() => windowWidth() - layout().width >= MIN_PAGE_WIDTH);
  const isDocked = createMemo(() => layout().isPinned && canDock());
  const isVisible = createMemo(() => isDocked() || isFloatingOpen());
  const hasBeenVisible = createMemo<boolean>((previous) => previous || isVisible(), false);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancelTimer = (): void => {
    clearTimeout(timer);
  };
  const schedule = (isOpen: boolean, delay: number): void => {
    cancelTimer();
    timer = setTimeout(() => setIsFloatingOpen(isOpen), delay);
  };
  onCleanup(cancelTimer);

  const update = (change: Partial<Layout>): void => {
    options.onLayoutChange(setLayout((previous) => ({ ...previous, ...change })));
  };
  const setFloatingOpen = (isOpen: boolean): void => {
    cancelTimer();
    setIsFloatingOpen(isOpen);
  };
  const togglePin = (): void => {
    const isPinned = !layout().isPinned;
    // Someone who unpins the sidebar wants to see the page.
    setFloatingOpen(isPinned && isFloatingOpen());
    update({ isPinned });
  };

  createEffect(() => {
    if (isDocked()) setFloatingOpen(false);
  });

  return {
    width: () => layout().width,
    isPinned: () => layout().isPinned,
    isDocked,
    isVisible,
    hasBeenVisible,
    open: () => {
      if (!isDocked()) setFloatingOpen(true);
    },
    close: () => {
      setFloatingOpen(false);
    },
    toggle: () => {
      if (canDock()) togglePin();
      else setFloatingOpen(!isFloatingOpen());
    },
    togglePin,
    hoverEdge: () => {
      schedule(true, OPEN_DELAY_MS);
    },
    leaveEdge: () => {
      if (!isFloatingOpen()) cancelTimer();
    },
    enter: cancelTimer,
    leave: () => {
      if (isFloatingOpen() && !options.isTyping()) schedule(false, CLOSE_DELAY_MS);
    },
    setWidth: (width) => {
      setLayout((previous) => ({ ...previous, width: clampWidth(width) }));
    },
    saveWidth: () => {
      options.onLayoutChange(layout());
    },
    applyLayout: setLayout,
  };
}
