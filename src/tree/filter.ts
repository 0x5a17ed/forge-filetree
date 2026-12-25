import type { RepoPath } from '../forge/paths';
import type { TreeEntry } from './entry';
import type { TreeNode } from './node';

/** The lower-case words of a filter. A path has to contain all of them. */
export type FilterTerms = readonly string[];

export const parseFilter = (text: string): FilterTerms =>
  text.toLowerCase().split(/\s+/).filter(Boolean);

export function matchesFilter(path: RepoPath, terms: FilterTerms): boolean {
  const text = path.toLowerCase();
  return terms.every((term) => text.includes(term));
}

export const filterEntries = <T extends Pick<TreeEntry, 'path'>>(
  entries: readonly T[],
  terms: FilterTerms,
): readonly T[] =>
  terms.length === 0 ? entries : entries.filter(({ path }) => matchesFilter(path, terms));

export interface TextSegment {
  readonly text: string;
  readonly isMatch: boolean;
}

/** Marks which characters of a label belong to a term. */
function markMatches(label: string, terms: FilterTerms): boolean[] {
  const text = label.toLowerCase();
  const marks = new Array<boolean>(label.length).fill(false);
  // Some characters change their length in lower case. The positions would be off then.
  if (text.length !== label.length) return marks;

  for (const term of terms) {
    // A term with a slash can match across rows. Each row then highlights its own part.
    for (const part of term.split('/').filter(Boolean)) {
      for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + 1)) {
        marks.fill(true, at, at + part.length);
      }
    }
  }
  return marks;
}

/** Splits a label into matching and other parts for highlighting. */
export function splitMatches(label: string, terms: FilterTerms): TextSegment[] {
  if (terms.length === 0) return [{ text: label, isMatch: false }];

  const marks = markMatches(label, terms);
  const starts = marks.flatMap((mark, at) => (at === 0 || mark !== marks[at - 1] ? [at] : []));
  return starts.map((start, index) => ({
    text: label.slice(start, starts[index + 1]),
    isMatch: marks[start] ?? false,
  }));
}

/** Returns the first file from top to bottom. */
export function findFirstFile(nodes: readonly TreeNode[]): TreeNode | undefined {
  for (const node of nodes) {
    const file = node.kind === 'directory' ? findFirstFile(node.children) : node;
    if (file) return file;
  }
  return undefined;
}
