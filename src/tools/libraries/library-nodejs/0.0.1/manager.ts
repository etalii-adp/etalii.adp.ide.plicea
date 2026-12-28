/* The package manager that installs the dependencies of a package: npm, pnpm or yarn, the one the settings name (Settings >
   Tools, Node.js), else the one the project uses, as its package.json (packageManager) or its lock file says, else npm.
   npm comes with Node.js. pnpm and yarn are found on the PATH, or as the Corepack beside Node.js brings them, and each is
   run as the script of Node.js it is, as npm is, so that nothing needs a shell on any system; one that is a program of
   its own is run as that. */
import type { ToolCallIo } from '../../../../core/platform/service/tool-service';
import { managerOf, type Manager, type Node } from './settings';
import { ignored } from '../../../../core/log';

/* the lock files, by the package manager that writes them */
const LOCKS: Readonly<Record<string, Manager>> = {
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
};
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
const above = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const same = (one: string, other: string): boolean =>
  one.replaceAll('\\', '/').replace(/\/$/, '') === other.replaceAll('\\', '/').replace(/\/$/, '');

/** The package manager a project uses: what the package.json or the lock file nearest to a folder says, up to the root. */
export async function managerUsed(io: ToolCallIo, root: string, folder: string): Promise<Manager> {
  for (let at = folder; ; at = above(at)) {
    const text = await io.files.read(at + separatorOf(at) + 'package.json').then(
      bytes => new TextDecoder().decode(bytes),
      () => '',
    );
    const said = managerOf(/"packageManager"\s*:\s*"(\w+)@/.exec(text)?.[1]);
    if (said) {
      return said;
    }
    const listed = await io.files.list(at).catch(() => []);
    const lock = Object.keys(LOCKS).find(name => listed.some(one => !one.folder && one.name === name));
    if (lock) {
      return LOCKS[lock] ?? 'npm';
    }
    if (same(at, root) || !/[\\/]/.test(at)) {
      return 'npm';
    }
  }
}

/* Says, run by node with the name of a package manager, where it is: as JSON, the script node runs it as, or the program
   it is; nothing where it is not there. npm is beside node on Windows, and in lib/node_modules of its prefix elsewhere. */
const FIND = `
const p = require('path'), f = require('fs'), name = process.argv[1], win = process.platform === 'win32';
const beside = p.dirname(process.execPath), there = file => { try { return f.statSync(file).isFile(); } catch { return false; } };
const packaged = folder => {
  try {
    const bin = JSON.parse(f.readFileSync(p.join(folder, 'package.json'), 'utf8')).bin;
    const file = p.join(folder, typeof bin === 'string' ? bin : bin[name]);
    return there(file) ? { script: file } : undefined;
  } catch { return undefined; }
};
const onPath = dir => {
  if (win) {
    if (there(p.join(dir, name + '.exe'))) return { program: p.join(dir, name + '.exe') };
    if (!there(p.join(dir, name + '.cmd'))) return undefined;
    const corepack = p.join(dir, 'node_modules', 'corepack', 'dist', name + '.js');
    return packaged(p.join(dir, 'node_modules', name)) || (there(corepack) ? { script: corepack } : undefined);
  }
  const file = p.join(dir, name);
  if (!there(file)) return undefined;
  const real = f.realpathSync(file);
  if (/\\.[cm]?js$/.test(real) || /^#!.*\\bnode\\b/.test(f.readFileSync(real).subarray(0, 200).toString('latin1'))) return { script: real };
  return { program: file };
};
const modules = [p.join(beside, 'node_modules'), p.join(beside, '..', 'lib', 'node_modules')];
let found;
if (name === 'npm') for (const one of modules) found = found || packaged(p.join(one, 'npm'));
for (const dir of (process.env.PATH || '').split(p.delimiter)) if (!found && p.isAbsolute(dir)) found = onPath(dir);
for (const one of modules) {
  const file = p.join(one, 'corepack', 'dist', name + '.js');
  if (!found && there(file)) found = { script: file };
}
console.log(JSON.stringify(found || {}));
`;
const MISSING: Readonly<Record<Manager, string>> = {
  npm: 'npm cannot be found beside node: install Node.js again from https://nodejs.org, which brings npm.',
  pnpm: 'pnpm cannot be found: install it as https://pnpm.io/installation says, or choose another package manager in Settings > Tools > Node.js.',
  yarn: 'yarn cannot be found: install it as https://yarnpkg.com/getting-started/install says, or choose another package manager in Settings > Tools > Node.js.',
};

/** How the install of a package manager is run: the command, and its arguments. */
export async function installOf(
  node: Node,
  root: string,
  name: Manager,
): Promise<{ readonly command: string; readonly words: readonly string[] }> {
  const ran = await node.io.run(node.command, ['-e', FIND, name], { root, ...node.within });
  let at: { script?: string; program?: string } = {};
  try {
    at = JSON.parse(ran.out) as typeof at;
  } catch (error) {
    /* node said nothing: it is not found below */ ignored('library-nodejs/manager')(error);
  }
  const words = name === 'npm' ? ['install', '--no-audit', '--no-fund'] : ['install'];
  if (at.script) {
    return { command: node.command, words: [at.script, ...words] };
  }
  if (at.program) {
    return { command: at.program, words };
  }
  throw new Error(MISSING[name]);
}
