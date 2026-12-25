import { For, type JSX, Show } from 'solid-js';

import { type FilterTerms, splitMatches } from '../tree/filter';

export interface RowNameProps {
  readonly name: string;
  readonly terms: FilterTerms;
  /** Receives the element, so that others can find out whether the name fits. */
  readonly ref?: (element: HTMLElement) => void;
}

/** The name of a file or directory with the matches of the filter highlighted. */
export const RowName = (props: RowNameProps): JSX.Element => (
  <span ref={(element) => props.ref?.(element)} class="row-label">
    <For each={splitMatches(props.name, props.terms)}>
      {(segment) => (
        <Show when={segment.isMatch} fallback={segment.text}>
          <mark>{segment.text}</mark>
        </Show>
      )}
    </For>
  </span>
);

export interface FullNameProps extends Omit<RowNameProps, 'ref'> {
  /** The distance from the left edge of the sidebar to the name. */
  readonly start: number;
  /** The distance from the top of the tree to the row. */
  readonly top: number;
  readonly isCurrent: boolean;
}

/**
 * Shows a name that does not fit into its row in full, across the edge of the sidebar.
 *
 * It only covers the row and lets the pointer through. The row itself keeps handling clicks, and
 * its buttons stay within reach.
 */
export const FullName = (props: FullNameProps): JSX.Element => (
  <div
    class="full-name"
    classList={{ current: props.isCurrent }}
    style={{ '--start': `${props.start}px`, top: `${props.top}px` }}
    aria-hidden="true"
  >
    <RowName name={props.name} terms={props.terms} />
  </div>
);

/** Returns where a name starts if the pointer is on it and the row cuts it off. */
export function findCutName(name: HTMLElement, pointerX: number): number | undefined {
  const { left, right } = name.getBoundingClientRect();
  const isPointedAt = pointerX >= left && pointerX <= right;
  const isCut = name.scrollWidth > name.clientWidth;
  return isPointedAt && isCut ? name.offsetLeft : undefined;
}
