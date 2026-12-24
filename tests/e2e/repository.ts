import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);

/** A fixed identity and date make every run produce the same commits. */
const GIT_ENVIRONMENT = {
  GIT_AUTHOR_NAME: 'dev',
  GIT_AUTHOR_EMAIL: 'dev@example.com',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'dev',
  GIT_COMMITTER_EMAIL: 'dev@example.com',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
  // Keeps the configuration of the developer out of the way, for example commit signing.
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

export const SPECIAL_PATH = 'src/with space/ä ö#?%.txt';

/** Neither of these names fits into the sidebar. */
export const LONG_FILE_PATH =
  'src/components/a-file-with-a-name-that-does-not-fit-into-the-sidebar.tsx';
export const LONG_FOLDER_PATH =
  'src/components/a-folder-with-a-name-that-does-not-fit-into-the-sidebar';

const FILES = [
  '.github/workflows/ci.yml',
  'README.md',
  'Dockerfile',
  'java/com/example/app/Main.java',
  'src/components/button.tsx',
  'src/components/tree/row.tsx',
  LONG_FILE_PATH,
  `${LONG_FOLDER_PATH}/index.ts`,
  'src/index.ts',
  SPECIAL_PATH,
  'vendor/lib/a.go',
  ...Array.from({ length: 12 }, (_, index) => `many/file${index + 1}.py`),
];

/** The number of files that {@link changeFiles} touches. */
export const CHANGED_FILE_COUNT = 15;

export interface WorkingCopy {
  readonly push: (remote: string, branch: string) => Promise<void>;
  readonly remove: () => Promise<void>;
}

async function write(directory: string, path: string, contents: string): Promise<void> {
  const target = join(directory, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

/** Changes enough files to fill several pages of a diff. */
async function changeFiles(directory: string): Promise<void> {
  for (const path of FILES.filter((file) => file.startsWith('many/'))) {
    await write(directory, path, `# ${path}\nchanged\n`);
  }
  await write(directory, 'README.md', 'README.md\none\ntwo\n');
  await rename(join(directory, 'src/index.ts'), join(directory, 'src/entry.ts'));
  await rm(join(directory, 'Dockerfile'));
}

/** Creates a repository with everything that is hard to get right. */
export async function createWorkingCopy(): Promise<WorkingCopy> {
  const directory = await mkdtemp(join(tmpdir(), 'forge-file-tree-'));
  const git = async (...args: string[]): Promise<string> => {
    const environment = { ...process.env, ...GIT_ENVIRONMENT };
    const { stdout } = await execute('git', args, { cwd: directory, env: environment });
    return stdout.trim();
  };

  await git('init', '--quiet', '--initial-branch=main');
  for (const path of FILES) await write(directory, path, `${path}\n`);
  await symlink('README.md', join(directory, 'link.md'));
  await write(
    directory,
    '.gitmodules',
    '[submodule "sub"]\n\tpath = sub\n\turl = https://codeberg.org/forgejo/forgejo.git\n',
  );
  await git('add', '--all');
  await git('commit', '--quiet', '--message=Add files');
  await git('update-index', '--add', '--cacheinfo', `160000,${await git('rev-parse', 'HEAD')},sub`);
  await git('commit', '--quiet', '--message=Add submodule');
  await git('branch', 'feature/slashed/name');

  await git('checkout', '--quiet', '-b', 'changes');
  await changeFiles(directory);
  // The submodule only exists in the index. Adding everything would remove it again.
  await git('add', '--all', '--', '.', ':!sub');
  await git('commit', '--quiet', '--message=Change files');

  return {
    push: async (remote, branch) => {
      await git('push', '--quiet', remote, branch);
    },
    remove: () => rm(directory, { recursive: true }),
  };
}
