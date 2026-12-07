/* The one action that starts a real workspace on a clone as a service, the program that serves the pages to a
   browser: npm run service -- [folder] [arguments] (npm run workspace is the same). It builds the pages and the
   program where they are not built yet, and again where what they are built from changed since, as after a pull;
   then it starts the program with what it was given. npm run application starts the same program in the window of
   the desktop app (desktop/run.mjs). */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { built } from '../../../steps.mjs';
import { PROGRAM } from './fresh.mjs';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
built(here);
/* the folder a person names is one of where they are, not of the concept's folder */
const started = spawnSync(process.execPath, [resolve(here, PROGRAM), ...process.argv.slice(2)], {
  cwd: process.env.INIT_CWD || process.cwd(),
  stdio: 'inherit',
});
process.exit(started.status ?? 1);
