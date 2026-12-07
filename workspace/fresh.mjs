/* Whether the program that was built is behind what it is built from, which the one action that starts a real
   workspace asks before it starts the program (run.mjs). It reads when files were written, and starts nothing. */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/* the program, and what it and the pages inside it are built from, from the folder of the concept */
export const PROGRAM = 'dist-workspace/adp-workspace.mjs';
export const BUILT_FROM = [
  'src',
  'workspace',
  'buf.gen.yaml',
  'build.mjs',
  'checks.mjs',
  'example.mjs',
  'frame.mjs',
  'own-files.mjs',
  'steps.mjs',
  'package.json',
  'package-lock.json',
];
/* what the build writes among those itself: it says nothing of whether the program is behind */
export const WRITTEN = ['src/storage/gen/', 'src/backend/backends/_example/gen/'];

/* when a file was last written, and nothing for one that is not there */
const writtenAt = path => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return undefined;
  }
};
/* the files of a path: the file itself, or every file under a folder; none where there is neither */
function filesOf(path) {
  try {
    if (!statSync(path).isDirectory()) return [path];
  } catch {
    return [];
  }
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name));
}

/* Why the program in a folder of the concept has to be built: it is not there, or a file it is built from was
   written after it, as a pull, a checkout or a change by hand leaves it. Nothing where it is as new as its sources.

   The examples are not asked: the program writes into the one it is started on, and what a person changes there is
   their project, not a reason to build. The build reads them whenever it runs (example.mjs). */
export function stale(root) {
  const built = writtenAt(join(root, PROGRAM));
  if (built === undefined) return 'They are not built yet.';
  for (const from of BUILT_FROM)
    for (const file of filesOf(join(root, from))) {
      const name = relative(root, file).split(sep).join('/');
      if (WRITTEN.some(folder => name.startsWith(folder))) continue;
      if ((writtenAt(file) ?? 0) > built) return `${name} changed since they were built.`;
    }
  return '';
}
