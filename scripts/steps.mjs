/* What runs a step of making the pages and the program: the build, which writes what is generated first (build.mjs),
   and the one action that starts a real workspace (src/service/run.mjs). */
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { runProgram } from './programs.mjs';
import { stale } from '../src/service/fresh.mjs';

/* What runs the steps of making the program in a folder, each stopping this process with the words and the code of a
   step that fails. Node is started by its full path and never through a command shell: on Windows that path has a
   space in it (C:\Program Files\nodejs), where a shell cuts it in two. npm is a script of Node's: started with npm
   run, this is told where it is, and else it is looked for (programs.mjs). */
export function steps(here) {
  const node = args => {
    const ran = spawnSync(process.execPath, args, { cwd: here, stdio: 'inherit' });
    if (ran.status !== 0) {
      process.exit(ran.status ?? 1);
    }
  };
  const npm = args => {
    const script = process.env.npm_execpath;
    if (script && /\.[cm]?js$/.test(script)) {
      node([script, ...args]);
      return;
    }
    const ran = runProgram('npm', args, { cwd: here, stdio: 'inherit' });
    if (ran.error) {
      console.error(ran.error.message);
    }
    if (ran.status !== 0) {
      process.exit(ran.status ?? 1);
    }
  };
  return { node, npm };
}

/* Whether the packages of a folder are not installed, or are older than what its package-lock.json asks for, as after
   a pull that brought a new package: npm writes node_modules/.package-lock.json at every installation. */
export function behind(folder) {
  const installed = resolve(folder, 'node_modules', '.package-lock.json');
  if (!existsSync(installed)) {
    return true;
  }
  return statSync(resolve(folder, 'package-lock.json')).mtimeMs > statSync(installed).mtimeMs;
}

/* Builds the pages and the program where they are not built yet, or are behind what they are built from, as after a
   pull: what npm run service and npm run application do before they start anything. */
export function built(here) {
  const { node, npm } = steps(here);
  const why = stale(here);
  if (!why) {
    return;
  }
  console.log(`Building the pages and the program. ${why}`);
  if (behind(here)) {
    npm(['ci']);
  }
  /* the build writes what it generates again itself, so the pages never carry what an earlier state left */
  node(['scripts/build.mjs']);
}
