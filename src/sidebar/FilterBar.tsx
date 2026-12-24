import Search from 'lucide-solid/icons/search';
import X from 'lucide-solid/icons/x';
import { type JSX, Show } from 'solid-js';

import type { TreeState } from './tree-state';

export interface FilterBarProps {
  readonly tree: TreeState;
  /** Opens the first match. */
  readonly onSubmit: () => void;
  /** Buttons that act on the tree below. */
  readonly children?: JSX.Element;
}

const focusTree = (field: HTMLElement): void => {
  field.closest('.panel')?.querySelector<HTMLElement>('.tree')?.focus();
};

export function FilterBar(props: FilterBarProps): JSX.Element {
  const handleKey = (event: KeyboardEvent & { currentTarget: HTMLInputElement }): void => {
    if (event.key === 'Enter') props.onSubmit();
    else if (event.key === 'ArrowDown') focusTree(event.currentTarget);
    else if (event.key === 'Escape' && props.tree.filter()) props.tree.setFilter('');
    else return;
    event.preventDefault();
    // Keeps Escape from also closing the sidebar.
    event.stopPropagation();
  };

  return (
    <div class="filter-bar">
      <div class="filter">
        <Search size={14} />
        <input
          type="text"
          class="filter-input"
          placeholder="Filter files"
          aria-label="Filter files"
          autocomplete="off"
          spellcheck={false}
          value={props.tree.filter()}
          onInput={(event) => {
            props.tree.setFilter(event.currentTarget.value);
          }}
          onKeyDown={handleKey}
        />
        <Show when={props.tree.filter()}>
          <button
            type="button"
            class="icon-button small"
            title="Clear filter"
            aria-label="Clear filter"
            onClick={() => {
              props.tree.setFilter('');
            }}
          >
            <X size={13} />
          </button>
        </Show>
      </div>
      {props.children}
    </div>
  );
}
