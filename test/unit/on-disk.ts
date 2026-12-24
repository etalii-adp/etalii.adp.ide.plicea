/* A project on disk for a test: a folder of its own under the system's folder for what is passing, files written into
   it as a list, and git run in it as a person would run it in a terminal. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, realpath, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// @ts-expect-error a script of the build, without types of its own
import { copyOwn } from '../../scripts/own-files.mjs';

export const tempFolder = async (name: string): Promise<string> =>
  realpath(await mkdtemp(join(tmpdir(), `adp-${name}-`)));

/* writes files into a folder, by their path with / between its folders; a text, or bytes as they are */
export async function write(folder: string, files: Record<string, string | Uint8Array>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const file = join(folder, ...path.split('/'));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}
/* git in a folder, as somebody who is nobody in particular */
export const gitIn =
  (folder: string) =>
  (...args: string[]): string =>
    execFileSync(
      'git',
      ['-c', 'user.name=A test', '-c', 'user.email=test@example.test', '-c', 'core.autocrlf=false', ...args],
      { cwd: folder, encoding: 'utf8' },
    );
/* makes a folder a clone with everything in it committed on main */
export function commit(folder: string): (...args: string[]) => string {
  const git = gitIn(folder);
  git('init', '--quiet', '--initial-branch=main');
  git('add', '.');
  git('commit', '--quiet', '-m', 'As it was written');
  return git;
}
/* the .adp of a folder element: its id, name and kind, and the lines of its children and its canvas */
export const adp = (
  id: string,
  name: string,
  kind: string,
  children: string[] = [],
  more: string[] = [],
  canvas: string[] = [],
): string =>
  [
    `id: ${id}`,
    `name: "${name}"`,
    `kind: adp/${kind}@0.0.1`,
    ...more,
    ...(children.length ? ['children:', ...children.map(line => `  - { ${line} }`)] : []),
    ...(canvas.length ? ['canvas:', ...canvas.map(line => `  - { ${line} }`)] : []),
    '',
  ].join('\n');

/* a copy of one of the examples of the repository, as a clone of its own */
export async function cloneOfExample(name: string): Promise<{ folder: string; git: (...args: string[]) => string }> {
  const folder = join(await tempFolder('example'), name);
  /* the files the repository has of it, and not what opening or building it where it lies left beside them */
  await copyOwn(join('examples', name), folder);
  return { folder, git: commit(folder) };
}

/* where the examples are in the repository they are in: a link of an example names its project by that path */
export const EXAMPLES = 'examples';
/* A copy of the examples as the repository has them, in a clone of its own on develop: the one that is named is the
   project, and the others are where its links find them, as in a clone of the repository itself. */
export async function cloneOfExamples(
  name: string,
): Promise<{ repository: string; folder: string; git: (...args: string[]) => string }> {
  const repository = await tempFolder('examples');
  await copyOwn('examples', join(repository, ...EXAMPLES.split('/')));
  const git = gitIn(repository);
  git('init', '--quiet', '--initial-branch=develop');
  git('add', '.');
  git('commit', '--quiet', '-m', 'As it was written');
  return { repository, folder: join(repository, ...EXAMPLES.split('/'), name), git };
}

/* every file and folder under a folder with the moment it was last changed, by its path */
export async function moments(folder: string, under = ''): Promise<Record<string, number>> {
  const found: Record<string, number> = {};
  for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
    if (entry.name === '.git') {
      continue;
    }
    const path = under ? `${under}/${entry.name}` : entry.name;
    found[path] = (await stat(join(folder, path))).mtimeMs;
    if (entry.isDirectory()) {
      Object.assign(found, await moments(folder, path));
    }
  }
  return found;
}
