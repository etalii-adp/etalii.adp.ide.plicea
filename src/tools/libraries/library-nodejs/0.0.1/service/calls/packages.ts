/* The packages, scripts and test files of a folder, and the program that runs them. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { BuildDiagnostic } from '../../results';
import type { ToolServiceHost, ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import type { Node, Manager } from '../../settings';
import { type Following, OUTPUTS } from '../../following';
import { type ConsoleShown, consoled } from '../../../../../ide/ide-console/0.0.1/public';
import type { Built } from './results';
import { managerUsed, installOf } from '../../manager';
import { isTestFile } from '../../tests-source';
import type { PackageJson } from '../../package-shapes';
import { readPackageJson } from '../../read-package-json';
import { workspaceTakes } from '../../package-json';

/* how long an install, a build or a run of tests may take before it is stopped */
const LONG_MS = 15 * 60_000;

/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 60;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

/* the words for what cannot be done here */
const NO_PROGRAMS =
  'Installing, building, running and testing need Plicea on your own computer with Node.js: the online version runs no programs.';

const NO_FILES =
  'Finding the tests needs Plicea on your own computer: the online version reads no folders of TypeScript files.';

const NO_NODE =
  'node cannot be found: install Node.js 22.18 or later from https://nodejs.org (it runs TypeScript as it is) and start Plicea again, or name where it is in Settings > Tools > Node.js.';

/* the folder of a file, and a path joined to it, with the separators the path already has */
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');

export const folderOf = (path: string): string =>
  path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

export const joined = (folder: string, ...parts: string[]): string =>
  [folder, ...parts.flatMap(part => part.split(/[\\/]/)).filter(Boolean)].join(separatorOf(folder));

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();

const slashed = (path: string): string => path.replaceAll('\\', '/');

/* a path as a path from the folder of the item, with forward slashes, so that a page finds the item it is about; one
   outside that folder keeps its whole path */
export const fromFolder = (folder: string, path: string): string => {
  const base = slashed(folder).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};

export const relativeIn = (folder: string, from: string, found: readonly BuildDiagnostic[]): BuildDiagnostic[] =>
  found.map(one =>
    one.file
      ? { ...one, file: fromFolder(folder, /^([a-z]:)?[\\/]/i.test(one.file) ? one.file : joined(from, one.file)) }
      : one,
  );

export const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* where the item's file is and what may be run there; refused where the program runs none */
export function whereOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}

/* a refusal of node in the words that say what to do */
export const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_NODE) : error;

/* a command of node's answer, refused in words where node is not there */
export async function ranNode(
  { io, command, within }: Node,
  root: string,
  cwd: string,
  words: readonly string[],
  following: Pick<Following, 'io'>,
  how?: ConsoleShown,
): ReturnType<Node['io']['run']> {
  try {
    const ran = await following.io(io, how).run(command, words, { root, cwd, timeoutMs: LONG_MS, ...within });
    if (ran.code !== 0 && /ENOENT|not recognized|not found/i.test(ran.err) && !ran.out) {
      throw new Error(NO_NODE);
    }
    return ran;
  } catch (error) {
    throw missing(error);
  }
}

/* whether a folder or one above it, up to the root, holds the installed dependencies */
async function installed(io: ToolCallIo, root: string, folder: string): Promise<boolean> {
  const top = slashed(root).replace(/\/$/, '');
  for (let at = folder; ; at = folderOf(at)) {
    const listed = await io.files.list(at).catch(() => []);
    if (listed.some(one => (one.folder ? one.name === 'node_modules' : one.name === '.pnp.cjs'))) {
      return true;
    }
    if (slashed(at).replace(/\/$/, '') === top || !/[\\/]/.test(at)) {
      return false;
    }
  }
}

/* installs the dependencies with the package manager of the settings or the project, in the folder of a package.json: each
   finds the root of the workspaces a package is in itself */
export async function install(
  node: Node,
  root: string,
  folder: string,
  following: Following,
): Promise<Built & { readonly manager: Manager }> {
  const manager = node.manager ?? (await managerUsed(node.io, root, folder));
  const { command, words } = await installOf(node, root, manager);
  const within = {
    root,
    cwd: folder,
    timeoutMs: LONG_MS,
    path: node.within.path,
    /* the Corepack that brings pnpm or yarn asks nobody whether it may */
    env: { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0', ...node.within.env },
  };
  const ran = await following.io(node.io, { called: `${manager} install` }).run(command, words, within);
  const output = `${ran.out}\n${ran.err}`;
  return {
    ok: ran.code === 0 && !following.stopped(),
    code: ran.code,
    diagnostics: [],
    tail: tailOf(output),
    stopped: following.stopped(),
    manager,
  };
}

/* installs first where nothing is installed yet: what it wrote, and refused where it failed */
export async function installedFirst(node: Node, root: string, folder: string, following: Following): Promise<string> {
  if (await installed(node.io, root, folder)) {
    return '';
  }
  const done = await install(node, root, folder, following);
  if (!done.ok && !done.stopped) {
    throw new Error(
      `${done.manager} install failed with exit code ${done.code}: ${done.tail.split('\n').slice(-3).join(' ')}`,
    );
  }
  return `${done.manager} install\n${done.tail}\n`;
}

/* the same before a script starts, which has an output of its own: what the installation writes is in another */
export async function installedToRun(host: ToolServiceHost, node: Node, root: string, folder: string): Promise<void> {
  if (!(await installed(node.io, root, folder))) {
    await consoled(host, OUTPUTS.install, output => installedFirst(node, root, folder, output));
  }
}

/* how long the check of an item's files is waited for once a build found something wrong */
const CHECK_MS = 10_000;

/* the diagnostics of a build that the check of the item's files does not list at the same place too */
export async function unlistedOf(host: ToolServiceHost, found: readonly BuildDiagnostic[]): Promise<BuildDiagnostic[]> {
  const checked = found.length ? await host.checked?.(CHECK_MS) : undefined;
  const keyOf = (path = '', line = 0, column = 0, code = ''): string => [slashed(path), line, column, code].join('|');
  const listed = new Set(checked?.findings.map(one => keyOf(one.path, one.line, one.column, one.code)));
  return found.filter(one => !listed.has(keyOf(one.file, one.line, one.column, one.code)));
}

/* the version of the TypeScript compiler a build of a folder runs: that of the nearest folder above it, up to the root,
   that has one installed; none where there is none */
export async function compilerOf(io: ToolCallIo, root: string, folder: string): Promise<string | undefined> {
  const top = slashed(root).replace(/\/$/, '');
  for (let at = folder; ; at = folderOf(at)) {
    const text = await io.files.read(joined(at, 'node_modules', 'typescript', 'package.json')).then(decoded, () => '');
    const version = /"version"\s*:\s*"([^"]+)"/.exec(text)?.[1];
    if (version || slashed(at).replace(/\/$/, '') === top || !/[\\/]/.test(at)) {
      return version;
    }
  }
}

/* the folders a walk for tests leaves out: what is installed and built, and what git and the IDEs keep */
const LEFT_OUT = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'test-results', '.git', '.vs', '.idea']);

/* the most files a package is read for, so that a walk of a huge folder ends */
const MOST_FILES = 2000;

/* the files of tests under a folder, by their whole paths, leaving out the folders of other packages */
async function testFilesIn(
  io: ToolCallIo,
  folder: string,
  others: ReadonlySet<string>,
  found: string[] = [],
): Promise<string[]> {
  const listed = await io.files.list(folder).catch(() => []);
  for (const one of listed) {
    if (found.length >= MOST_FILES) {
      return found;
    }
    const path = joined(folder, one.name);
    if (one.folder) {
      if (!LEFT_OUT.has(one.name) && !others.has(slashed(path))) {
        await testFilesIn(io, path, others, found);
      }
    } else if (isTestFile(one.name)) {
      found.push(path);
    }
  }
  return found;
}

/** A package of a solution: the folder of its package.json, and what that holds. */
interface Held {
  readonly folder: string;
  readonly read: PackageJson;
}

/* a package.json by the folder it is in; none where it is not there */
async function packageIn(io: ToolCallIo, folder: string): Promise<Held | null> {
  const text = await io.files.read(joined(folder, 'package.json')).then(decoded, () => null);
  return text === null ? null : { folder, read: readPackageJson(text) };
}

/* the packages of the workspaces of a package, as npm finds them: each folder a workspace names, or each in the folder
   before a * that it takes */
async function workspacesOf(io: ToolCallIo, held: Held): Promise<Held[]> {
  const found: Held[] = [];
  for (const workspace of held.read.workspaces) {
    const path = workspace.path.replace(/^\.\//, '').replace(/(?<!\/)\/+$/, '');
    const parts = path.split('/');
    const fixed = parts.slice(
      0,
      parts.findIndex(part => part.includes('*')),
    );
    const candidates = path.includes('*')
      ? (await io.files.list(joined(held.folder, ...fixed)).catch(() => []))
          .filter(one => one.folder && workspaceTakes(path, [...fixed, one.name].join('/')))
          .map(one => joined(held.folder, ...fixed, one.name))
      : [joined(held.folder, path)];
    for (const folder of candidates) {
      const one = await packageIn(io, folder);
      if (one && !found.some(other => other.folder === one.folder)) {
        found.push(one);
      }
    }
  }
  return found;
}

/* the packages of an item and the files of tests of each: a solution's own and those of its workspaces, or a package's */
export async function testsOf(
  io: ToolCallIo,
  file: string,
  solution: boolean,
): Promise<Array<Held & { files: string[] }>> {
  const top = await packageIn(io, folderOf(file));
  if (!top) {
    throw new Error(`${file} cannot be read.`);
  }
  const packages = solution ? [top, ...(await workspacesOf(io, top))] : [top];
  const others = new Set(packages.slice(1).map(one => slashed(one.folder)));
  const withFiles: Array<Held & { files: string[] }> = [];
  for (const one of packages) {
    const files = await testFilesIn(io, one.folder, one === top ? others : new Set());
    withFiles.push({ ...one, files });
  }
  return withFiles;
}
