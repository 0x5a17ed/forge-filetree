import { type CodeLocation, readCodeLocation } from './code-location';
import { toRepoPath } from './paths';
import type { Repository, RepositoryLink } from './repository';

export interface PullRequest {
  readonly number: number;
  readonly title: string;
  readonly link: string;
}

/** A page of a repository, described by what the sidebar can offer on it. */
export type ForgePage = { readonly repository: Repository } & (
  | { readonly kind: 'code'; readonly location: CodeLocation }
  | { readonly kind: 'pull'; readonly pull: PullRequest }
  /** A commit or a comparison of two refs. */
  | { readonly kind: 'comparison' }
  /** Any other page, for example issues, releases or settings. */
  | { readonly kind: 'other' }
);

export type PullPage = Extract<ForgePage, { kind: 'pull' }>;

/** Recognizes a forge by the configuration object that Forgejo writes into every page. */
export const isForgeDocument = (page: Document): boolean =>
  [...page.head.querySelectorAll('script:not([src])')].some(
    ({ textContent }) =>
      textContent.includes('appSubUrl:') && textContent.includes('assetUrlPrefix:'),
  );

/** Whether the browser has read the beginning of a page, which is the bar at the top. */
export const hasStarted = (page: Document): boolean => page.getElementById('navbar') !== null;

function readRepository(page: Document): Repository | undefined {
  const [ownerLink, repositoryLink] = page.querySelectorAll('.repo-header .flex-item-title a');
  const link = repositoryLink?.getAttribute('href');
  if (!ownerLink || !repositoryLink || !link) return undefined;

  return {
    link: link as RepositoryLink,
    owner: ownerLink.textContent.trim(),
    name: repositoryLink.textContent.trim(),
  };
}

/**
 * Returns the URL segments below the repository.
 *
 * Forgejo treats owner and repository names as case-insensitive, so this counts segments instead
 * of comparing the prefix.
 */
const segmentsBelowRepository = (repository: Repository, pathname: string): string[] =>
  pathname.split('/').slice(repository.link.split('/').length).filter(Boolean);

function readPullRequest(
  page: Document,
  repository: Repository,
  segments: readonly string[],
): PullRequest | undefined {
  const [section, index] = segments;
  if (section !== 'pulls' || !index || !/^\d+$/.test(index)) return undefined;

  const heading = page.querySelector('#issue-title-display h1');
  const suffix = heading?.querySelector('.index')?.textContent ?? '';
  const title = (heading?.textContent ?? '').replace(suffix, '').trim();
  return { number: Number(index), title, link: `${repository.link}/pulls/${index}` };
}

const CODE_SECTIONS: readonly (string | undefined)[] = [undefined, 'src', 'blame', 'commits'];
const COMPARISON_SECTIONS: readonly (string | undefined)[] = ['commit', 'compare'];

/** Describes the page, or returns nothing when the page does not belong to a repository. */
export function readForgePage(page: Document, pathname: string): ForgePage | undefined {
  const repository = readRepository(page);
  if (!repository) return undefined;

  const segments = segmentsBelowRepository(repository, pathname);
  const pull = readPullRequest(page, repository, segments);
  if (pull) return { kind: 'pull', repository, pull };
  if (COMPARISON_SECTIONS.includes(segments[0])) return { kind: 'comparison', repository };

  const location = CODE_SECTIONS.includes(segments[0]) ? readCodeLocation(page) : undefined;
  return location ? { kind: 'code', repository, location } : { kind: 'other', repository };
}

/** Undoes the escaping of an address. Returns nothing if the address is malformed. */
function decodeAddress(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
}

/** Finds the path in the address of a code page that shows the same branch, tag or commit. */
function predictLocation(
  repository: Repository,
  section: string,
  last: CodeLocation,
  pathname: string,
): CodeLocation | undefined {
  const root = `${repository.link}/${section}/${last.ref.type}/${last.ref.name}/`;
  const address = `${decodeAddress(pathname) ?? ''}/`;
  return address.startsWith(root)
    ? { ...last, path: toRepoPath(address.slice(root.length)) }
    : undefined;
}

/**
 * Describes a page by its address alone, before the browser has read it.
 *
 * This needs to know what the visitor saw last in the repository. Returns nothing when only the
 * page itself can tell, for example for pull requests. The page may still turn out differently.
 */
export function predictForgePage(
  repository: Repository,
  last: CodeLocation | undefined,
  pathname: string,
): ForgePage | undefined {
  const [section, detail] = segmentsBelowRepository(repository, pathname);
  if (COMPARISON_SECTIONS.includes(section) || (section === 'pulls' && detail)) return undefined;
  if (!CODE_SECTIONS.includes(section)) return { kind: 'other', repository };
  if (!last) return undefined;

  const location =
    section === undefined
      ? { ...last, path: toRepoPath('') }
      : predictLocation(repository, section, last, pathname);
  return location && { kind: 'code', repository, location };
}
