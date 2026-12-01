/* The one action that starts a real workspace on a clone: npm run workspace -- [folder] [arguments]. It builds the
   pages and the program where they are not built yet, and starts the program with what it was given. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const program = resolve(here, 'dist-workspace/adp-workspace.mjs');
/* runs a step in the concept's folder, and stops with its words where it fails */
const step = (command, args) => {
  const ran = spawnSync(command, args, { cwd: here, stdio: 'inherit', shell: process.platform === 'win32' });
  if (ran.status !== 0) process.exit(ran.status ?? 1);
};
if (!existsSync(program)) {
  console.log('Building the pages and the program, once.');
  if (!existsSync(resolve(here, 'node_modules'))) step('npm', ['ci']);
  step('npm', ['run', 'generate']);
  step(process.execPath, ['build.mjs']);
}
/* the folder a person names is one of where they are, not of the concept's folder */
const started = spawnSync(process.execPath, [program, ...process.argv.slice(2)], {
  cwd: process.env.INIT_CWD || process.cwd(),
  stdio: 'inherit',
});
process.exit(started.status ?? 1);
