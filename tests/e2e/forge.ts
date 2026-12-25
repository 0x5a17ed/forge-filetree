import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { promisify } from 'node:util';

import { BROWSER_NAMES } from './browser.ts';
import type { WorkingCopy } from './repository.ts';

const execute = promisify(execFile);

/** The oldest and the newest supported version. */
export const FORGEJO_VERSIONS = ['15.0.15', '17.0.5'] as const;

export type ForgejoVersion = (typeof FORGEJO_VERSIONS)[number];

const OWNER = 'dev';
export const PASSWORD = 'correct-horse-battery';

const START_TIMEOUT_MS = 30_000;

/** Small pages make sure that the tests have to load more files. */
const FILES_PER_DIFF_PAGE = 5;

const SETTINGS = {
  FORGEJO__security__INSTALL_LOCK: 'true',
  FORGEJO__database__DB_TYPE: 'sqlite3',
  FORGEJO__server__OFFLINE_MODE: 'true',
  FORGEJO__log__LEVEL: 'Error',
  FORGEJO__ui__DIFF_PAGING_NUM: String(FILES_PER_DIFF_PAGE),
  // The name of the setting above in older versions.
  FORGEJO__git__MAX_GIT_DIFF_FILES: String(FILES_PER_DIFF_PAGE),
};

export interface Forge {
  readonly url: string;
  readonly stop: () => Promise<void>;
}

const wait = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Repeats an attempt until it succeeds. The last error explains what went wrong. */
async function retry<T>(attempt: () => Promise<T>): Promise<T> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    try {
      return await attempt();
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await wait(200);
    }
  }
}

const findFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === 'object') resolve(address.port);
        else reject(new Error('find free port'));
      });
    });
  });

async function findContainerEngine(): Promise<string> {
  const candidates = process.env.CONTAINER_ENGINE
    ? [process.env.CONTAINER_ENGINE]
    : ['podman', 'docker'];
  for (const engine of candidates) {
    try {
      await execute(engine, ['--version']);
      return engine;
    } catch {
      // The next one may be installed.
    }
  }
  throw new Error(`find container engine: tried ${candidates.join(', ')}`);
}

async function callApi(url: string, path: string, body: object): Promise<void> {
  const response = await fetch(`${url}/api/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${OWNER}:${PASSWORD}`)}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`call ${path}: ${response.status} ${await response.text()}`);
}

/** Fills a forge with a public, a private and an empty repository. */
async function seed(url: string, workingCopy: WorkingCopy): Promise<void> {
  const remote = url.replace('://', `://${OWNER}:${PASSWORD}@`);
  await callApi(url, '/user/repos', { name: 'demo', default_branch: 'main' });
  await callApi(url, '/user/repos', { name: 'secret', default_branch: 'main', private: true });
  await callApi(url, '/user/repos', { name: 'empty' });

  for (const branch of ['main', 'feature/slashed/name', 'changes']) {
    await workingCopy.push(`${remote}/${OWNER}/demo.git`, branch);
  }
  await workingCopy.push(`${remote}/${OWNER}/secret.git`, 'main');

  // Forgejo learns about pushed branches in the background.
  await retry(() =>
    callApi(url, `/repos/${OWNER}/demo/pulls`, {
      title: 'Change <files> & more',
      head: 'changes',
      base: 'main',
    }),
  );
}

/** Starts a disposable forge in a container. */
export async function startForge(
  version: ForgejoVersion,
  workingCopy: WorkingCopy,
): Promise<Forge> {
  const engine = await findContainerEngine();
  const name = `forge-file-tree-${randomUUID()}`;
  const port = await findFreePort();
  const url = `http://localhost:${port}`;
  const settings = { ...SETTINGS, FORGEJO__server__ROOT_URL: `${url}/` };
  const stop = async (): Promise<void> => {
    await execute(engine, ['rm', '--force', '--volumes', name]);
  };

  await execute(engine, [
    'run',
    '--detach',
    `--name=${name}`,
    `--publish=127.0.0.1:${port}:3000`,
    ...Object.entries(settings).map(([key, value]) => `--env=${key}=${value}`),
    `codeberg.org/forgejo/forgejo:${version}-rootless`,
  ]);

  try {
    await retry(async () => {
      const response = await fetch(`${url}/api/healthz`);
      if (!response.ok) throw new Error(`start Forgejo ${version}: ${response.status}`);
    });
    // Every browser signs in as someone else, because viewed files belong to the user.
    for (const user of [OWNER, ...BROWSER_NAMES]) {
      await execute(engine, [
        ...['exec', name, 'forgejo', 'admin', 'user', 'create', '--admin'],
        ...[`--username=${user}`, `--password=${PASSWORD}`, `--email=${user}@example.com`],
        '--must-change-password=false',
      ]);
    }
    await seed(url, workingCopy);
  } catch (error) {
    await stop();
    throw error;
  }
  return { url, stop };
}
