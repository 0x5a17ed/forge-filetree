/**
 * Adjusts the page to make room for the sidebar.
 *
 * All changes are inline styles or a single style element. Removing them restores the page.
 */

const DIFF_TREE_STYLE_ID = 'forge-file-tree-page-style';

/** Hides the file tree of Forgejo together with the button that toggles it. */
const HIDE_DIFF_TREE_CSS = `
  #diff-file-tree,
  .diff-toggle-file-tree-button {
    display: none !important;
  }
`;

/** Moves the whole page to the right. A width of zero moves it back. */
export function reservePageSpace(width: number): void {
  const { style } = document.documentElement;
  if (width > 0) style.setProperty('margin-left', `${width}px`, 'important');
  else style.removeProperty('margin-left');
}

export function hideDiffTree(isHidden: boolean): void {
  const existing = document.getElementById(DIFF_TREE_STYLE_ID);
  if (!isHidden) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const style = document.createElement('style');
  style.id = DIFF_TREE_STYLE_ID;
  style.textContent = HIDE_DIFF_TREE_CSS;
  document.head.append(style);
}
