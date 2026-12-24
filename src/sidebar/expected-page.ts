import { type ForgePage, predictForgePage } from '../forge/page';
import type { Repository } from '../forge/repository';
import { readLastLocation, readLastRepository } from './session';

/** A page of a known repository whose address does not tell enough about its contents. */
export interface PendingPage {
  readonly kind: 'pending';
  readonly repository: Repository;
}

export type SidebarPage = ForgePage | PendingPage;

/**
 * Tells what a page is going to show before the browser has read it.
 *
 * This only works for the repository of the previous page in the same tab.
 */
export function expectPage(pathname: string): SidebarPage | undefined {
  const repository = readLastRepository();
  if (!repository || !`${pathname}/`.startsWith(`${repository.link}/`)) return undefined;

  const page = predictForgePage(repository, readLastLocation(repository.link), pathname);
  return page ?? { kind: 'pending', repository };
}

/** Whether the sidebar shows the same for a page as for the one that it expected. */
export function isAsExpected(expected: SidebarPage, page: ForgePage): boolean {
  if (expected.repository.link !== page.repository.link) return false;
  if (expected.kind !== 'code' || page.kind !== 'code') {
    return expected.kind === 'other' && page.kind === 'other';
  }
  const [before, after] = [expected.location, page.location];
  return (
    before.ref.type === after.ref.type &&
    before.ref.name === after.ref.name &&
    before.commit === after.commit &&
    before.path === after.path
  );
}
