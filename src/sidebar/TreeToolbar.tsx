import ChevronsDownUp from 'lucide-solid/icons/chevrons-down-up';
import ChevronsUpDown from 'lucide-solid/icons/chevrons-up-down';
import type { JSX } from 'solid-js';

import { IconButton } from './IconButton';
import type { TreeState } from './tree-state';

export interface TreeToolbarProps {
  readonly tree: TreeState;
  /** Explains why the visitor cannot open all folders at the moment. */
  readonly expandObstacle?: string | undefined;
  /** What the panel tells about the tree, followed by the buttons that only this panel has. */
  readonly children?: JSX.Element;
}

/** The row right above the tree with everything that acts on the tree as a whole. */
export const TreeToolbar = (props: TreeToolbarProps): JSX.Element => (
  <div class="toolbar">
    <div class="toolbar-status">{props.children}</div>
    <IconButton
      label="Expand all folders"
      obstacle={props.expandObstacle}
      onClick={props.tree.expandAll}
    >
      <ChevronsUpDown size={15} />
    </IconButton>
    <IconButton label="Collapse all folders" onClick={props.tree.collapseAll}>
      <ChevronsDownUp size={15} />
    </IconButton>
  </div>
);
