import FileOutline from 'lucide-solid/icons/file';
import FileSymlink from 'lucide-solid/icons/file-symlink';
import Folder from 'lucide-solid/icons/folder';
import FolderGit from 'lucide-solid/icons/folder-git-2';
import FolderOpen from 'lucide-solid/icons/folder-open';
import { type JSX, Match, Switch } from 'solid-js';
import { browser } from 'wxt/browser';

import { type FileIconPath, resolveDirectoryIcon, resolveFileIcon } from '../file-icons/resolve';
import { baseName } from '../forge/paths';
import type { TreeNode } from '../tree/node';

const ICON_SIZE = 16;

export interface FileIconProps {
  readonly node: TreeNode;
  readonly isOpen: boolean;
  readonly isColoured: boolean;
  readonly isLight: boolean;
}

/** The icon in front of a row. Links and submodules always use outlines to stand out. */
export function FileIcon(props: FileIconProps): JSX.Element {
  const colouredIcon = (): FileIconPath | undefined => {
    if (!props.isColoured) return undefined;
    const name = baseName(props.node.path);
    if (props.node.kind === 'directory') return resolveDirectoryIcon(name, props);
    return props.node.kind === 'file' ? resolveFileIcon(name, props) : undefined;
  };

  return (
    <span class="row-icon" aria-hidden="true">
      <Switch fallback={<FileOutline size={ICON_SIZE} />}>
        <Match when={colouredIcon()}>
          {(path) => (
            <img src={browser.runtime.getURL(path())} width={ICON_SIZE} height={ICON_SIZE} alt="" />
          )}
        </Match>
        <Match when={props.node.kind === 'symlink'}>
          <FileSymlink size={ICON_SIZE} />
        </Match>
        <Match when={props.node.kind === 'submodule'}>
          <FolderGit size={ICON_SIZE} />
        </Match>
        <Match when={props.node.kind === 'directory' && props.isOpen}>
          <FolderOpen size={ICON_SIZE} />
        </Match>
        <Match when={props.node.kind === 'directory'}>
          <Folder size={ICON_SIZE} />
        </Match>
      </Switch>
    </span>
  );
}
