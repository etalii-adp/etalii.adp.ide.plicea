/* The one action that starts a real workspace on a clone: npm run workspace -- [folder] [arguments]. It builds the
   pages and the program where they are not built yet, and again where what they are built from changed since, as
   after a pull; then it starts the program with what it was given. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { steps } from '../../../steps.mjs';
import { PROGRAM, stale } from './fresh.mjs';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const { node, npm } = steps(here);
const why = stale(here);
if (why) {
  console.log(`Building the pages and the program. ${why}`);
  if (!existsSync(resolve(here, 'node_modules'))) npm(['ci']);
  /* the build writes what it generates again itself, so the pages never carry what an earlier state left */
  node(['build.mjs']);
}
/* the folder a person names is one of where they are, not of the concept's folder */
const started = spawnSync(process.execPath, [resolve(here, PROGRAM), ...process.argv.slice(2)], {
  cwd: process.env.INIT_CWD || process.cwd(),
  stdio: 'inherit',
});
process.exit(started.status ?? 1);
