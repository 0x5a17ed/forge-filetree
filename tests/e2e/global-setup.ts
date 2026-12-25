import type { TestProject } from 'vitest/node';

import { FORGEJO_VERSIONS, startForge } from './forge.ts';
import { createWorkingCopy } from './repository.ts';

declare module 'vitest' {
  interface ProvidedContext {
    /** The address of each forge by its version. */
    forgeUrls: Record<string, string>;
  }
}

/** Starts all forges at once and removes them after the tests. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const workingCopy = await createWorkingCopy();
  const results = await Promise.allSettled(
    FORGEJO_VERSIONS.map((version) => startForge(version, workingCopy)),
  );
  await workingCopy.remove();

  const forges = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
  const teardown = async (): Promise<void> => {
    await Promise.all(forges.map((forge) => forge.stop()));
  };
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    await teardown();
    throw failure.reason;
  }

  project.provide(
    'forgeUrls',
    Object.fromEntries(
      FORGEJO_VERSIONS.map((version, index) => [version, forges[index]?.url ?? '']),
    ),
  );
  return teardown;
}
