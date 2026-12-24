import type { RepoPath } from '../forge/paths';
import type { DirectoryNode, TreeNode } from './node';

/** Stands in for the contents of an open directory that are not available. */
export interface PlaceholderRow {
  readonly kind: 'loading' | 'failed';
  readonly path: RepoPath;
  readonly depth: number;
}

export type TreeRow = TreeNode | PlaceholderRow;

export interface RowOptions {
  readonly isExpanded: (directory: DirectoryNode) => boolean;
  readonly findPlaceholder?: (directory: DirectoryNode) => PlaceholderRow['kind'] | undefined;
}

export const isPlaceholder = (row: TreeRow): row is PlaceholderRow =>
  row.kind === 'loading' || row.kind === 'failed';

/** Lists the visible part of a tree from top to bottom. */
export function listRows(nodes: readonly TreeNode[], options: RowOptions): TreeRow[] {
  const rows: TreeRow[] = [];
  // Appends to a shared list because spreading nested results is slow for large repositories.
  const visit = (node: TreeNode): void => {
    rows.push(node);
    if (node.kind !== 'directory' || !options.isExpanded(node)) return;

    node.children.forEach(visit);
    const placeholder = options.findPlaceholder?.(node);
    if (placeholder) rows.push({ kind: placeholder, path: node.path, depth: node.depth + 1 });
  };
  nodes.forEach(visit);
  return rows;
}
