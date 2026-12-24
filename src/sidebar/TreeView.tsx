import ChevronRight from 'lucide-solid/icons/chevron-right';
import Copy from 'lucide-solid/icons/copy';
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  type JSX,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from 'solid-js';

import type { RepoPath } from '../forge/paths';
import type { FilterTerms } from '../tree/filter';
import type { DirectoryNode, TreeNode } from '../tree/node';
import { isPlaceholder, type PlaceholderRow, type TreeRow } from '../tree/rows';
import { copyText } from '../ui/clipboard';
import { FileIcon } from './FileIcon';
import { findCutName, FullName, RowName } from './RowName';

/** Has to match `--row-height` in the style sheet. */
const ROW_HEIGHT = 26;

/** Rows beyond the visible part that keep fast scrolling from showing gaps. */
const OVERSCAN = 8;

export interface TreeViewProps {
  readonly label: string;
  readonly rows: readonly TreeRow[];
  /** The file that the page shows. */
  readonly currentPath: RepoPath | undefined;
  readonly terms: FilterTerms;
  readonly isColoured: boolean;
  readonly isLight: boolean;
  /** Shows a name that does not fit in full while the visitor points at it. */
  readonly showsFullNames: boolean;
  readonly initialScroll?: number | undefined;
  readonly isExpanded: (directory: DirectoryNode) => boolean;
  readonly onToggle: (directory: DirectoryNode) => void;
  readonly linkTo: (node: TreeNode) => string | undefined;
  /** Handles a file instead of following its link. */
  readonly onOpen?: ((node: TreeNode) => void) | undefined;
  readonly onRetry?: () => void;
  readonly onScroll?: (scroll: number) => void;
  readonly onRowsShown?: (rows: readonly TreeRow[]) => void;
  /** Describes a node beyond its path, for example the former name of a file. */
  readonly describe?: (node: TreeNode) => string | undefined;
  /** Receives an accessor, so that a changed node updates the details instead of replacing them. */
  readonly renderDetails?: (node: Accessor<TreeNode>) => JSX.Element;
}

/** Identifies a row. Paths have no empty segments, so placeholders cannot clash with files. */
const rowKey = (row: TreeRow): string =>
  isPlaceholder(row) ? `${row.path}//${row.kind}` : row.path;

const asPlaceholder = (row: TreeRow | undefined): PlaceholderRow | undefined =>
  row && isPlaceholder(row) ? row : undefined;

const asNode = (row: TreeRow | undefined): TreeNode | undefined =>
  row && !isPlaceholder(row) ? row : undefined;

interface CutName {
  readonly key: string;
  /** The distance from the left edge of the sidebar to the name. */
  readonly start: number;
}

/** Whether a click asks for a new tab or window. The browser handles those best. */
const isPlainClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;

/**
 * Shows a tree as a scrollable list of rows.
 *
 * Only the rows within the visible part exist in the document. Repositories with a hundred
 * thousand files would bring the browser to its knees otherwise.
 */
export function TreeView(props: TreeViewProps): JSX.Element {
  const id = createUniqueId();
  const [scroll, setScroll] = createSignal(0);
  const [height, setHeight] = createSignal(0);
  const [activeKey, setActiveKey] = createSignal<string>();
  let container!: HTMLDivElement;

  const shownCount = createMemo(() => Math.ceil(height() / ROW_HEIGHT) + 2 * OVERSCAN);
  const firstShown = createMemo(() => {
    const first = Math.floor(scroll() / ROW_HEIGHT) - OVERSCAN;
    // The browser reports a list that became shorter one frame late. Without this limit, the tree
    // would be empty for that long.
    const last = props.rows.length - shownCount();
    return Math.max(Math.min(first, last), 0);
  });
  const shownRows = createMemo(() => props.rows.slice(firstShown(), firstShown() + shownCount()));
  // Every change of the entries creates new nodes. Following the keys instead keeps the elements in
  // the document, so that clicks and the focus survive.
  const shownKeys = createMemo(() => shownRows().map(rowKey));
  const shownRowsByKey = createMemo(() => new Map(shownRows().map((row) => [rowKey(row), row])));
  const activeIndex = createMemo(() => {
    const key = activeKey();
    return key === undefined ? -1 : props.rows.findIndex((row) => rowKey(row) === key);
  });

  // The row whose name the visitor points at, if the name does not fit.
  const [cutName, setCutName] = createSignal<CutName | undefined>(undefined, {
    equals: (previous, next) => previous?.key === next?.key && previous?.start === next?.start,
  });
  const cutRow = createMemo(() => {
    const name = cutName();
    const node = name && asNode(shownRowsByKey().get(name.key));
    if (!node) return undefined;
    const index = firstShown() + shownKeys().indexOf(name.key);
    return { node, start: name.start, top: index * ROW_HEIGHT - scroll() };
  });

  const moveTo = (top: number): void => {
    container.scrollTop = top;
    // The browser reports the new position one frame late. The rows would be missing until then.
    setScroll(container.scrollTop);
  };

  const scrollToRow = (index: number): void => {
    const top = index * ROW_HEIGHT;
    const isAbove = top < container.scrollTop;
    const isBelow = top + ROW_HEIGHT > container.scrollTop + container.clientHeight;
    // Leaves some rows around the target so that its surroundings are visible.
    if (isAbove) moveTo(top - 2 * ROW_HEIGHT);
    else if (isBelow) moveTo(top - container.clientHeight + 3 * ROW_HEIGHT);
  };

  const activate = (index: number): void => {
    const row = props.rows[Math.min(Math.max(index, 0), props.rows.length - 1)];
    if (!row) return;
    setActiveKey(rowKey(row));
    scrollToRow(props.rows.indexOf(row));
  };

  onMount(() => {
    const observer = new ResizeObserver(() => setHeight(container.clientHeight));
    observer.observe(container);
    onCleanup(() => {
      observer.disconnect();
    });
    // Asking for a size makes the browser lay out the page. Firefox would paint it right away, and
    // there is nothing to see yet. The observer reports the size before the browser paints.
    if (document.readyState !== 'loading') setHeight(container.clientHeight);
  });

  const currentIndex = createMemo(() =>
    props.currentPath === undefined
      ? -1
      : props.rows.findIndex((row) => !isPlaceholder(row) && row.path === props.currentPath),
  );
  const isLaidOut = createMemo(() => height() > 0);
  // An element without a size cannot scroll.
  createEffect((isRestored: boolean) => {
    if (!isRestored && isLaidOut()) moveTo(props.initialScroll ?? 0);
    return isRestored || isLaidOut();
  }, false);
  // Whether the tree still has to move to the current file, which may not be in the list yet.
  const [isFollowing, setIsFollowing] = createSignal(false);
  createEffect(
    on([() => props.currentPath, () => props.terms, isLaidOut], () => setIsFollowing(true)),
  );
  // Moves only once. The position of the file also changes with every folder that opens above it,
  // and the visitor should not lose sight of that folder.
  createEffect(() => {
    if (!isFollowing() || !isLaidOut() || currentIndex() === -1) return;
    setIsFollowing(false);
    scrollToRow(currentIndex());
  });
  createEffect(() => props.onRowsShown?.(shownRows()));

  const toggle = (directory: DirectoryNode): void => {
    // The visitor looks at this directory now, even if the current file turns up in it.
    setIsFollowing(false);
    props.onToggle(directory);
  };

  const handleClick = (node: TreeNode, event: MouseEvent): void => {
    setActiveKey(rowKey(node));
    if (!isPlainClick(event)) return;
    if (node.kind === 'directory') {
      event.preventDefault();
      toggle(node);
    } else if (props.onOpen) {
      event.preventDefault();
      props.onOpen(node);
    }
  };

  const findParentIndex = (index: number): number => {
    const depth = props.rows[index]?.depth ?? 0;
    const above = props.rows.slice(0, index);
    return depth === 0 ? index : above.findLastIndex((row) => row.depth < depth);
  };

  const pressArrow = (index: number, direction: 'in' | 'out'): void => {
    const row = props.rows[index];
    if (!row) return;
    const isOpen = row.kind === 'directory' && props.isExpanded(row);
    if (direction === 'out' && !isOpen) activate(findParentIndex(index));
    else if (direction === 'in' && isOpen) activate(index + 1);
    else if (row.kind === 'directory') toggle(row);
  };

  const pressEnter = (index: number): void => {
    container.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${index}`)} .row-link`)?.click();
  };

  const copyPath = (index: number): boolean => {
    const row = props.rows[index];
    if (!row || isPlaceholder(row)) return false;
    void copyText(row.path);
    return true;
  };

  const handleKey = (event: KeyboardEvent): void => {
    const index = activeIndex();
    const pageSize = Math.max(Math.floor(height() / ROW_HEIGHT) - 1, 1);
    const actions: Readonly<Record<string, () => void>> = {
      ArrowDown: () => {
        activate(index + 1);
      },
      ArrowUp: () => {
        activate(index === -1 ? 0 : index - 1);
      },
      PageDown: () => {
        activate(index + pageSize);
      },
      PageUp: () => {
        activate(index - pageSize);
      },
      Home: () => {
        activate(0);
      },
      End: () => {
        activate(props.rows.length - 1);
      },
      ArrowRight: () => {
        pressArrow(index, 'in');
      },
      ArrowLeft: () => {
        pressArrow(index, 'out');
      },
      Enter: () => {
        pressEnter(index);
      },
    };

    const isCopy = event.key === 'c' && (event.ctrlKey || event.metaKey);
    if (isCopy ? copyPath(index) : Object.hasOwn(actions, event.key)) event.preventDefault();
    if (!isCopy) actions[event.key]?.();
  };

  return (
    <div class="tree-frame">
      <div
        ref={container}
        class="tree"
        role="tree"
        aria-label={props.label}
        aria-activedescendant={activeIndex() === -1 ? undefined : `${id}-${activeIndex()}`}
        tabindex="0"
        onKeyDown={handleKey}
        onFocus={() => {
          if (activeIndex() === -1) activate(Math.max(currentIndex(), 0));
        }}
        onScroll={() => {
          setScroll(container.scrollTop);
          // The pointer is on another row now. The browser reports which one it is.
          setCutName(undefined);
          props.onScroll?.(container.scrollTop);
        }}
      >
        <div class="tree-canvas" style={{ height: `${props.rows.length * ROW_HEIGHT}px` }}>
          <div style={{ transform: `translateY(${firstShown() * ROW_HEIGHT}px)` }}>
            <For each={shownKeys()}>
              {(key, index) => {
                // A row that is about to go away keeps its last state.
                const row = createMemo<TreeRow | undefined>(
                  (previous) => shownRowsByKey().get(key) ?? previous,
                );
                return (
                  <Switch>
                    <Match when={asPlaceholder(row())}>
                      {(placeholder) => (
                        <PlaceholderItem row={placeholder()} onRetry={props.onRetry} />
                      )}
                    </Match>
                    <Match when={asNode(row())}>
                      {(node) => (
                        <TreeItem
                          id={`${id}-${firstShown() + index()}`}
                          node={node()}
                          tree={props}
                          isActive={activeKey() === key}
                          onClick={handleClick}
                          onCutName={(start) => {
                            setCutName(start === undefined ? undefined : { key, start });
                          }}
                        />
                      )}
                    </Match>
                  </Switch>
                );
              }}
            </For>
          </div>
        </div>
      </div>
      <Show when={props.showsFullNames && cutRow()}>
        {(row) => (
          <FullName
            name={row().node.label}
            terms={props.terms}
            start={row().start}
            top={row().top}
            isCurrent={row().node.path === props.currentPath}
          />
        )}
      </Show>
    </div>
  );
}

function PlaceholderItem(props: {
  readonly row: PlaceholderRow;
  readonly onRetry: (() => void) | undefined;
}): JSX.Element {
  return (
    <div class="row placeholder" style={{ '--depth': props.row.depth }}>
      <Show when={props.row.kind === 'failed'} fallback={<span class="row-label">Loading…</span>}>
        <span class="row-label">Some files are missing.</span>
        <button type="button" class="text-button" onClick={() => props.onRetry?.()}>
          Try again
        </button>
      </Show>
    </div>
  );
}

function TreeItem(props: {
  readonly id: string;
  readonly node: TreeNode;
  readonly tree: TreeViewProps;
  readonly isActive: boolean;
  readonly onClick: (node: TreeNode, event: MouseEvent) => void;
  /** Reports where the name starts while the visitor points at it and it does not fit. */
  readonly onCutName: (start: number | undefined) => void;
}): JSX.Element {
  let name!: HTMLElement;
  const isOpen = (): boolean =>
    props.node.kind === 'directory' && props.tree.isExpanded(props.node);
  const isCurrent = (): boolean => props.node.path === props.tree.currentPath;
  const checkName = (event: PointerEvent): void => {
    props.onCutName(findCutName(name, event.clientX));
  };

  return (
    <div
      id={props.id}
      class="row"
      classList={{ current: isCurrent(), active: props.isActive }}
      style={{ '--depth': props.node.depth }}
      role="treeitem"
      aria-level={props.node.depth + 1}
      aria-selected={isCurrent()}
      aria-expanded={props.node.kind === 'directory' ? isOpen() : undefined}
      title={props.tree.describe?.(props.node) ?? props.node.path}
      data-path={props.node.path}
      onPointerEnter={checkName}
      onPointerMove={checkName}
      onPointerLeave={() => {
        props.onCutName(undefined);
      }}
    >
      <span class="twisty" classList={{ open: isOpen() }} aria-hidden="true">
        <Show when={props.node.kind === 'directory'}>
          <ChevronRight size={14} />
        </Show>
      </span>
      <FileIcon
        node={props.node}
        isOpen={isOpen()}
        isColoured={props.tree.isColoured}
        isLight={props.tree.isLight}
      />
      <a
        class="row-link"
        href={props.tree.linkTo(props.node)}
        tabindex="-1"
        draggable={false}
        onClick={(event) => {
          props.onClick(props.node, event);
        }}
      >
        <RowName
          ref={(element) => {
            name = element;
          }}
          name={props.node.label}
          terms={props.tree.terms}
        />
      </a>
      <button
        type="button"
        class="row-action"
        tabindex="-1"
        title="Copy path"
        aria-label={`Copy path of ${props.node.label}`}
        onClick={() => void copyText(props.node.path)}
      >
        <Copy size={13} />
      </button>
      {/* Comes last, so that it stays in place when the button above appears. */}
      {props.tree.renderDetails?.(() => props.node)}
    </div>
  );
}
