/* Which git, npm, tar and ffmpeg the scripts of the build run, found as the program finds its git
   (src/core/git/program/executable.ts): the path an environment variable says (PLICEA_GIT, PLICEA_NPM, PLICEA_TAR and
   PLICEA_FFMPEG), or else the one in a fixed place of the system, or else the one on the PATH, or else the one where
   its installer puts it. Each is started by its whole path, never through a command shell: so nothing that lies in the
   folder a script runs in, or in one the PATH names without its root, is taken for it. npm is a script of Node's, and
   is run by the node that runs this. */
import { spawnSync } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { posix, win32 } from 'node:path';
import { readTextNow } from './files.mjs';

/* where a program is on every computer of a system that has it there: looked at before the PATH */
const fixedOf = (name, { platform, env }) => {
  if (name !== 'tar') {
    return [];
  }
  return platform === 'win32'
    ? [win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')]
    : ['/usr/bin/tar', '/bin/tar'];
};
/* where the installers put a program that is not on the PATH */
const placesOf = (name, { platform, env }) => {
  if (platform === 'darwin') {
    return ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'].map(at => `${at}/${name}`);
  }
  if (platform !== 'win32' || name !== 'git') {
    return [];
  }
  return [env.ProgramFiles, env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs')]
    .filter(Boolean)
    .map(folder => win32.join(folder, 'Git', 'cmd', 'git.exe'));
};

const isFile = (file, windows) => {
  try {
    const about = statSync(file);
    return about.isFile() && (windows || (about.mode & 0o111) !== 0);
  } catch {
    return false;
  }
};
/* the script of npm in a folder of packages */
const npmIn = modules => {
  try {
    const { join } = modules.includes('\\') ? win32 : posix;
    const { bin } = JSON.parse(readTextNow(join(modules, 'npm', 'package.json')));
    return join(modules, 'npm', typeof bin === 'string' ? bin : bin.npm);
  } catch {
    return undefined;
  }
};
const isScript = file => /\.[cm]?js$/.test(file);

/* What runs a program: its whole path and the arguments that come before its own; undefined where it is not found, and
   refused in words where a variable names one that is not there. */
export function programOf(name, { platform = process.platform, env = process.env, node = process.execPath } = {}) {
  const windows = platform === 'win32';
  const { delimiter, dirname, isAbsolute, join } = windows ? win32 : posix;
  const started = file => (isScript(file) ? { command: node, before: [file] } : { command: file, before: [] });

  const variable = `PLICEA_${name.toUpperCase()}`;
  const said = env[variable]?.trim();
  if (said) {
    /* a script that node runs need not be marked as a program */
    if (isAbsolute(said) && isFile(said, windows || isScript(said))) {
      return started(said);
    }
    throw new Error(`${variable} says ${said}, which is no whole path to a program.`);
  }

  const folders = (env.PATH ?? env.Path ?? '')
    .split(delimiter)
    .map(folder => folder.replace(/^"(.*)"$/, '$1'))
    .filter(isAbsolute);
  if (name === 'npm') {
    for (const folder of folders) {
      const file = join(folder, windows ? 'npm.cmd' : 'npm');
      if (!isFile(file, windows)) {
        continue;
      }
      const script = windows ? npmIn(join(folder, 'node_modules')) : realpathSync(file);
      if (script && isScript(script)) {
        return started(script);
      }
    }
    /* npm comes with node: beside it on Windows, and in lib/node_modules of its prefix elsewhere */
    const script = npmIn(join(dirname(node), ...(windows ? [] : ['..', 'lib']), 'node_modules'));
    return script && started(script);
  }
  const onPath = folders.flatMap(folder => (windows ? ['.com', '.exe'] : ['']).map(end => join(folder, name + end)));
  const found = [...fixedOf(name, { platform, env }), ...onPath, ...placesOf(name, { platform, env })].find(file =>
    isFile(file, windows),
  );
  return found && started(found);
}

/* Runs a program to its end, as spawnSync does; one that is not found gives no status, and says so as its error. */
export function runProgram(name, args, options = {}) {
  const program = programOf(name);
  if (!program) {
    const error = new Error(`${name} is not found on this computer. PLICEA_${name.toUpperCase()} can say where it is.`);
    return { status: null, stdout: null, stderr: null, error };
  }
  return spawnSync(program.command, [...program.before, ...args], { windowsHide: true, ...options });
}
