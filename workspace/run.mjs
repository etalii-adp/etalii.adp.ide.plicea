/* The one action that starts a real workspace on a clone: npm run workspace -- [folder] [arguments]. It builds the
   pages and the program where they are not built yet, and starts the program with what it was given. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const program = resolve(here, 'dist-workspace/adp-workspace.mjs');
/* Runs a step in the concept's folder with Node, and stops with its words where it fails. Node is started by its
   full path and never through a command shell: on Windows that path has a space in it (C:\Program Files\nodejs),
   where a shell cuts it in two. */
const node = args => {
  const ran = spawnSync(process.execPath, args, { cwd: here, stdio: 'inherit' });
  if (ran.status !== 0) process.exit(ran.status ?? 1);
};
/* npm is a script of Node's: started with npm run, this is told where it is, and else it is asked for by its name,
   which on Windows only a command shell finds */
const npm = args => {
  const script = process.env.npm_execpath;
  if (script && /\.[cm]?js$/.test(script)) return node([script, ...args]);
  const ran = spawnSync('npm', args, { cwd: here, stdio: 'inherit', shell: process.platform === 'win32' });
  if (ran.status !== 0) process.exit(ran.status ?? 1);
};
if (!existsSync(program)) {
  console.log('Building the pages and the program, once.');
  if (!existsSync(resolve(here, 'node_modules'))) npm(['ci']);
  npm(['run', 'generate']);
  node(['build.mjs']);
}
/* the folder a person names is one of where they are, not of the concept's folder */
const started = spawnSync(process.execPath, [program, ...process.argv.slice(2)], {
  cwd: process.env.INIT_CWD || process.cwd(),
  stdio: 'inherit',
});
process.exit(started.status ?? 1);
