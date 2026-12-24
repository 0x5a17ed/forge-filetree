import type { RepoPath } from '../forge/paths';

/**
 * Remembers which directories are open.
 *
 * It only stores the exceptions from the default. This way directories that show up later, for
 * example after loading more files, start out like all the others.
 */
export interface Expansion {
  readonly isOpenByDefault: boolean;
  readonly exceptions: ReadonlySet<RepoPath>;
}

export const createExpansion = (
  isOpenByDefault: boolean,
  exceptions: Iterable<RepoPath> = [],
): Expansion => ({ isOpenByDefault, exceptions: new Set(exceptions) });

export const isExpanded = (expansion: Expansion, path: RepoPath): boolean =>
  expansion.isOpenByDefault !== expansion.exceptions.has(path);

export function toggleExpansion(expansion: Expansion, path: RepoPath): Expansion {
  const exceptions = new Set(expansion.exceptions);
  if (!exceptions.delete(path)) exceptions.add(path);
  return { ...expansion, exceptions };
}

/** Opens all given directories and leaves the others alone. */
export const expandAll = (expansion: Expansion, paths: readonly RepoPath[]): Expansion =>
  paths
    .filter((path) => !isExpanded(expansion, path))
    .reduce((current, path) => toggleExpansion(current, path), expansion);
