/* Which files of a folder are the repository's, for the build that reads the examples and the tests that copy them:
   node scripts/example.mjs, test/unit/on-disk.ts, test/e2e/program.mjs. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { textOrder } from './order.mjs';

/* The files under a folder that are the repository's, by their paths from there with / between their parts, in the
   order of the paths: what git has and what it would take, and so nothing git ignores. An example is opened and built
   where it lies, and that leaves files in it that are nobody's example: a .user.adp and a preview.cache of the program,
   and the bin and obj an IDE writes beside a project file the moment it sees one. Where the folder is in no
   repository, as in a copy without its .git, they are all the files under it. */
export async function ownFiles(folder) {
  const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '.'], {
    cwd: folder,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (listed.status === 0)
    return listed.stdout
      .split('\0')
      .filter(path => path && existsSync(join(folder, path)))
      .sort(textOrder);
  return (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort(textOrder);
}
/* a copy of those files in another folder, as a clone of the repository has them */
export async function copyOwn(folder, to) {
  await mkdir(to, { recursive: true });
  for (const path of await ownFiles(folder)) {
    await mkdir(dirname(join(to, path)), { recursive: true });
    await cp(join(folder, path), join(to, path));
  }
}
