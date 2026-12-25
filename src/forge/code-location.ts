import { type GitRef, parseRefSubPath } from './git-ref';
import { type CommitId, parseCommitId, type RepoPath, toRepoPath } from './paths';

/** The place in a repository that a code page shows. */
export interface CodeLocation {
  readonly ref: GitRef;
  /** The commit that the ref pointed to when the server rendered the page. */
  readonly commit: CommitId;
  readonly path: RepoPath;
}

/** Marks the inline script that carries the data of the branch selector. */
const BRANCH_SELECTOR_MARKER = 'branchDropdownDataList';

const JSON_STRING = String.raw`"(?:[^"\\]|\\.)*"`;

/** Reads one string property from the object literal in the branch selector script. */
function readProperty(script: string, name: string): string | undefined {
  const match = new RegExp(`'${name}': (${JSON_STRING})`).exec(script);
  return match?.[1] === undefined ? undefined : (JSON.parse(match[1]) as string);
}

/**
 * Reads the location from the branch selector that every code page contains.
 *
 * The URL alone is not enough. Branch names may contain slashes, so `src/branch/a/b/c` does not
 * reveal where the branch name ends and where the path starts. It also lacks the commit.
 */
export function readCodeLocation(page: Document): CodeLocation | undefined {
  const script = [...page.scripts]
    .map((element) => element.textContent)
    .find((text) => text.includes(BRANCH_SELECTOR_MARKER));
  if (script === undefined) return undefined;

  const ref = parseRefSubPath(readProperty(script, 'branchNameSubURL') ?? '');
  const commit = parseCommitId(readProperty(script, 'commitIdShort') ?? '');
  if (!ref || !commit) return undefined;

  return { ref, commit, path: toRepoPath(readProperty(script, 'treePath') ?? '') };
}
