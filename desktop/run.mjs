/* Starts Plicea as an application on a clone: npm run application -- [folder]. The pages and the program are built
   where they are behind (steps.mjs, as npm run service does), Electron is installed in this folder the first time,
   and the desktop app starts the program on the folder that was named, or on the one it was started on last, in a
   window of its own (main.cjs). Closing the window stops the program. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { built, steps } from '../steps.mjs';

const desktop = dirname(fileURLToPath(import.meta.url));
const here = resolve(desktop, '..');
built(here);
if (!existsSync(resolve(desktop, 'node_modules', 'electron'))) {
  console.log('Installing Electron for the desktop app.');
  steps(here).npm(['ci', '--prefix', 'desktop']);
}
/* the folder a person names is one of where they are, not of this folder */
const where = process.env.INIT_CWD || process.cwd();
const folders = process.argv.slice(2).map(argument => (argument.startsWith('-') ? argument : resolve(where, argument)));
/* the path of Electron's own program, as its package gives it */
const electron = createRequire(resolve(desktop, 'package.json'))('electron');
const env = { ...process.env };
/* started from a terminal that runs Node for npm, Electron must not take itself for Node */
delete env.ELECTRON_RUN_AS_NODE;
const started = spawnSync(electron, [desktop, ...folders], { cwd: desktop, stdio: 'inherit', env });
process.exit(started.status ?? 1);
