import ChevronsDownUp from 'lucide-solid/icons/chevrons-down-up';
import type { JSX } from 'solid-js';

import { IconButton } from './IconButton';
import type { TreeState } from './tree-state';

export interface TreeToolbarProps {
  readonly tree: TreeState;
  /** What the panel tells about the tree, followed by the buttons that only this panel has. */
  readonly children?: JSX.Element;
}

/** The row right above the tree with everything that acts on the tree as a whole. */
export const TreeToolbar = (props: TreeToolbarProps): JSX.Element => (
  <div class="toolbar">
    <div class="toolbar-status">{props.children}</div>
    <IconButton label="Collapse all folders" onClick={props.tree.collapseAll}>
      <ChevronsDownUp size={15} />
    </IconButton>
  </div>
);
