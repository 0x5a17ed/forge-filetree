import { encodePath } from './paths';

const REF_TYPES = ['branch', 'tag', 'commit'] as const;

/** What a visitor is looking at: the tip of a branch, a tag, or one specific commit. */
export interface GitRef {
  readonly type: (typeof REF_TYPES)[number];
  readonly name: string;
}

/** Parses the form that Forgejo uses in URLs, for example `branch/feature/login`. */
export function parseRefSubPath(subPath: string): GitRef | undefined {
  const [prefix, ...segments] = subPath.split('/');
  const type = REF_TYPES.find((candidate) => candidate === prefix);
  const name = segments.map(decodeURIComponent).join('/');
  return type && name ? { type, name } : undefined;
}

export const refSubPath = (ref: GitRef): string => `${ref.type}/${encodePath(ref.name)}`;
