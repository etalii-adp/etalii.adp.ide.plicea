#!/usr/bin/env node
/* The command of the npm package @etalii/adp-plicea-desktop: npx @etalii/adp-plicea-desktop [folder]. It starts the
   desktop app (main.cjs, beside it in the package) in Electron, which the package depends on, on the folder it was
   given, or on the one the app was started on last.

   Electron's own program is fetched by Electron's install script, which npm 12 no longer runs for a package that is
   installed (allowScripts). Where it is missing, this command runs that script once itself, before it starts the app;
   it fetches Electron of the version the package names, from Electron's releases on GitHub, as npm would have.

   --where fetches Electron where it is missing and prints where it and the app are, as JSON, and starts nothing: what
   the check of the package starts the app with (test/npm/smoke.mjs). */
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(app, 'package.json'));

/* The path of Electron's program, fetched first where Electron's install script has not run. */
export function electron() {
  const folder = dirname(require.resolve('electron/package.json'));
  if (!existsSync(join(folder, 'path.txt'))) {
    console.error('Fetching Electron for Plicea, once.');
    const fetched = spawnSync(process.execPath, [join(folder, 'install.js')], { cwd: folder, stdio: 'inherit' });
    if (fetched.status !== 0) {
      console.error('Electron could not be fetched. Plicea is also published as an installer: https://plicea.net/');
      process.exit(fetched.status ?? 1);
    }
  }
  return require('electron');
}

/* Starts the app with the arguments it was given, a folder named relative to where the command was started, and ends
   with the app's own exit code. */
export function start(argv = process.argv.slice(2)) {
  const executable = electron();
  if (argv.includes('--where')) {
    console.log(JSON.stringify({ electron: executable, app }));
    return;
  }
  const where = process.env.INIT_CWD || process.cwd();
  const named = argv.map(argument => (argument.startsWith('-') ? argument : resolve(where, argument)));
  /* the sandbox of Chromium cannot start as root on Linux, as in a container */
  const root = process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  const env = { ...process.env };
  /* started from a terminal that runs Node for npm, Electron must not take itself for Node */
  delete env.ELECTRON_RUN_AS_NODE;
  const started = spawnSync(executable, [app, ...named, ...root], { cwd: app, stdio: 'inherit', env });
  process.exit(started.status ?? 1);
}

/* started as the command itself, through the link npm makes for it, rather than imported by @etalii/plicea */
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  start();
}
