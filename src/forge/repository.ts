import { type GitRef, refSubPath } from './git-ref';
import { type CommitId, encodePath, type RepoPath, ROOT_PATH } from './paths';

/** The URL path of a repository. It includes the prefix of forges that live in a sub-path. */
export type RepositoryLink = string & { readonly __brand: 'RepositoryLink' };

export interface Repository {
  readonly link: RepositoryLink;
  readonly owner: string;
  readonly name: string;
}

/** Links to the page that shows a file or lists a directory. */
export const sourceLink = (link: RepositoryLink, ref: GitRef, path: RepoPath): string =>
  [link, 'src', refSubPath(ref), ...(path === ROOT_PATH ? [] : [encodePath(path)])].join('/');

/** Links to the JSON list of file paths that backs Forgejo's own file finder. */
export const fileListLink = (link: RepositoryLink, commit: CommitId): string =>
  `${link}/tree-list/commit/${commit}`;
