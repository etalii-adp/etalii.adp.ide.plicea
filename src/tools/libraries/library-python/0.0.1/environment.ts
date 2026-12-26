/* The virtual environment a Python project runs in, as uv and PyCharm keep one: the folder .venv beside the
   pyproject.toml of the project, or of the workspace the project is in, with the project installed in it so that its
   code is read from where it is written (editable). Where there is none yet it is made first, with uv where uv is there
   (https://docs.astral.sh/uv), which writes and keeps the uv.lock, else with the venv and the pip Python comes with. Git
   leaves a .venv out by the file it holds itself.

   pytest and debugpy, which the tools run a project's tests and debug its programs with, are installed into the .venv
   where the project does not name them; nothing is ever installed into a Python program of the computer. */
import type {
  ToolCallIo,
  ToolDeclaring,
  ToolRunIn,
  ToolServiceHost,
} from '../../../../core/platform/service/tool-service';
import type { ConsoleOutput } from '../../../ide/ide-console/0.0.1/public';
import { folderOf, joined, slashed, textAt } from './paths';
import { isGlob, readPyproject, workspaceHolds } from './pyproject';
import type { Pyproject } from './pyproject/reading';
import { HAS } from './scripts';
import { isOfWindows, settledFor, type Settled } from './settings';

/** A project: the folder of its pyproject.toml, and what that holds. */
export interface Held {
  readonly folder: string;
  readonly read: Pyproject;
}
/** A Python that is ready to run the code of a project. */
export interface Python {
  readonly io: ToolCallIo;
  readonly command: string;
  readonly within: Pick<ToolRunIn, 'env' | 'path'>;
  /* the folder of its virtual environment; none where it is the Python program itself */
  readonly venv?: string;
  /* what was written while it was made; empty where it was there */
  readonly said: string;
}
/** What an install came to. */
export interface Installed {
  readonly ok: boolean;
  readonly code: number;
  readonly output: string;
}

/* how long an install may take before it is stopped */
const LONG_MS = 15 * 60_000;
export const NO_PYTHON =
  'Python cannot be found: install it from https://www.python.org/downloads (or uv from https://docs.astral.sh/uv, which brings Python) and start Plicea again, or name where it is in Settings > Tools > Python.';
const NO_UV =
  'uv cannot be found: install it as https://docs.astral.sh/uv/getting-started/installation says, or choose pip in Settings > Tools > Python.';

const there = async (io: ToolCallIo, path: string): Promise<boolean> =>
  (await io.files.readFrom(path, 0, 1).catch(() => new Uint8Array())).length > 0;
/** The project in a folder; none where no pyproject.toml is there. */
export async function projectIn(io: ToolCallIo, folder: string): Promise<Held | null> {
  const text = await textAt(io, joined(folder, 'pyproject.toml'));
  return text === null ? null : { folder, read: readPyproject(text) };
}
/* the folders from one up to the root of the opened project */
function upFrom(root: string, folder: string): string[] {
  const top = slashed(root).replace(/\/$/, '');
  const found = [folder];
  while (slashed(found.at(-1) ?? '').replace(/\/$/, '') !== top && found.length < 60) {
    const above = folderOf(found.at(-1) ?? '');
    if (!slashed(above).startsWith(top)) {
      break;
    }
    found.push(above);
  }
  return found;
}
/* a python of a .venv in a folder: under Scripts on Windows, under bin elsewhere */
const pythonOf = (folder: string): string =>
  isOfWindows(folder) ? joined(folder, '.venv', 'Scripts', 'python.exe') : joined(folder, '.venv', 'bin', 'python');
/* the nearest folder with a .venv, from one up to the root */
async function venvAt(io: ToolCallIo, root: string, folder: string): Promise<string | undefined> {
  for (const at of upFrom(root, folder)) {
    if (await there(io, pythonOf(at))) {
      return at;
    }
  }
  return undefined;
}
/** The folder a project is installed from: that of the workspace that holds it, else its own. */
export async function topOf(io: ToolCallIo, root: string, folder: string): Promise<string> {
  for (const at of upFrom(root, folder)) {
    const held = await projectIn(io, at);
    const { workspace } = held?.read ?? {};
    if (workspace && (at === folder || workspaceHolds(workspace, slashed(folder).slice(slashed(at).length + 1)))) {
      return at;
    }
  }
  return folder;
}

/* the folders a glob of members may stand for: each below the part before its first *, as deep as it is */
async function foldersOf(io: ToolCallIo, folder: string, path: string): Promise<string[]> {
  let folders = [''];
  for (const part of path.split('/')) {
    if (!isGlob(part)) {
      folders = folders.map(one => (one ? `${one}/${part}` : part));
      continue;
    }
    const below = await Promise.all(
      folders.map(async one => {
        const listed = await io.files.list(joined(folder, one)).catch(() => []);
        return listed.filter(entry => entry.folder).map(entry => (one ? `${one}/${entry.name}` : entry.name));
      }),
    );
    folders = below.flat();
  }
  return folders;
}
/** The projects of a workspace, its own first, in the order its members name them. */
export async function projectsOf(io: ToolCallIo, top: Held): Promise<Held[]> {
  const found = [top];
  const { workspace } = top.read;
  if (!workspace) {
    return found;
  }
  const folders = await Promise.all(workspace.members.map(one => foldersOf(io, top.folder, one.path)));
  for (const path of new Set(folders.flat())) {
    const one = workspaceHolds(workspace, path) ? await projectIn(io, joined(top.folder, path)) : null;
    if (one && !found.some(other => other.folder === one.folder)) {
      found.push(one);
    }
  }
  return found;
}

/* uv where it is: on the PATH, or where its installer puts it, which a program that was started before is not told */
async function uvOf(io: ToolCallIo): Promise<string | undefined> {
  if (await io.locate('uv')) {
    return 'uv';
  }
  const own = isOfWindows(io.home) ? 'uv.exe' : 'uv';
  for (const folder of ['.local', '.cargo']) {
    const path = joined(io.home, folder, 'bin', own);
    if (await there(io, path)) {
      return path;
    }
  }
  return undefined;
}
/* the uv that installs, by the settings; none where pip does */
async function installerOf({ io, installer }: Settled): Promise<string | undefined> {
  if (installer === 'pip') {
    return undefined;
  }
  const uv = await uvOf(io);
  if (!uv && installer === 'uv') {
    throw new Error(NO_UV);
  }
  return uv;
}
/* runs one command of an install after another, until one fails; what they write goes to an output of the console too */
async function each(
  { io, within }: Pick<Settled, 'io' | 'within'>,
  root: string,
  cwd: string,
  commands: ReadonlyArray<readonly [command: string, words: readonly string[]]>,
  written?: ConsoleOutput,
): Promise<Installed> {
  /* uv and pip write as errors how far they are */
  const through = written
    ? written.io(io, { shown: (line, err) => ({ text: line, err: err && /^\s*error\b/i.test(line) }) })
    : io;
  let output = '';
  for (const [command, words] of commands) {
    const ran = await through.run(command, words, { root, cwd, timeoutMs: LONG_MS, ...within });
    output +=
      [`$ ${[command, ...words].join(' ')}`, ran.out.trim(), ran.err.trim(), ''].filter(Boolean).join('\n') + '\n';
    if (ran.code !== 0) {
      return { ok: false, code: ran.code, output };
    }
  }
  return { ok: true, code: 0, output };
}
/* the dependencies pip is given of a project: itself where it is a package, else those it needs to run; and those of its
   group dev, as uv installs that one */
const pipWords = ({ folder, read }: Held): string[] => [
  ...(read.packaged
    ? ['-e', folder]
    : read.dependencies.filter(one => one.use === 'run' && one.source === 'index').map(one => one.text)),
  ...read.dependencies.filter(one => one.use === 'group:dev' && one.source === 'index').map(one => one.text),
];

/** Installs a project, or every project of the workspace it is in, with what they depend on into the .venv there, which
    is made where there is none. */
export async function installed(
  settled: Settled,
  root: string,
  folder: string,
  written?: ConsoleOutput,
): Promise<Installed> {
  const { io, command, named } = settled;
  const top = await topOf(io, root, folder);
  const held = await projectIn(io, top);
  if (!held) {
    throw new Error(`${top} has no pyproject.toml.`);
  }
  const uv = await installerOf(settled);
  if (uv) {
    /* what is installed beside what the project names, as debugpy, stays (--inexact) */
    const words = [
      'sync',
      '--inexact',
      ...(held.read.workspace ? ['--all-packages'] : []),
      ...(named && command ? ['--python', command] : []),
    ];
    return each(settled, root, top, [[uv, words]], written);
  }
  if (!command) {
    throw new Error(NO_PYTHON);
  }
  const words = (await projectsOf(io, held)).flatMap(pipWords);
  const python = pythonOf(top);
  const commands = [
    ...((await there(io, python)) ? [] : [[command, ['-m', 'venv', '.venv']] as const]),
    ...(words.length ? [[python, ['-m', 'pip', 'install', '--disable-pip-version-check', ...words]] as const] : []),
  ];
  return each(settled, root, top, commands, written);
}

/* the last lines an install that failed wrote, as one sentence */
const refusalIn = (output: string): string => output.trim().split(/\r?\n/).slice(-4).join(' ').slice(-800);

/** The Python a project runs in: that of its .venv, installed first where there is none, or, where the settings say so,
    the Python program itself. */
export async function pythonFor(
  host: ToolServiceHost,
  tool: ToolDeclaring,
  root: string,
  folder: string,
  written?: ConsoleOutput,
): Promise<Python> {
  const settled = await settledFor(host, tool);
  const { io, command, within } = settled;
  if (settled.environment === 'program') {
    if (!command) {
      throw new Error(NO_PYTHON);
    }
    return { io, command, within, said: '' };
  }
  let venv = await venvAt(io, root, folder);
  let said = '';
  if (venv === undefined) {
    const done = await installed(settled, root, folder, written);
    if (!done.ok) {
      throw new Error(`The project could not be installed (exit code ${done.code}): ${refusalIn(done.output)}`);
    }
    said = done.output;
    venv = await topOf(io, root, folder);
  }
  const python = pythonOf(venv);
  return {
    io,
    command: python,
    /* its folder comes first on the PATH, and its place is told, as an activated environment has them */
    within: { path: [folderOf(python)], env: { ...within.env, VIRTUAL_ENV: joined(venv, '.venv') } },
    venv,
    said,
  };
}

/** Holds that a module the tools run is there, as pytest: it is installed into a .venv that lacks it, and asked for in
    words where the Python program itself is what runs. */
export async function having(
  host: ToolServiceHost,
  tool: ToolDeclaring,
  python: Python,
  root: string,
  module: string,
  written?: ConsoleOutput,
): Promise<Python> {
  const { io, command, within, venv } = python;
  const has = async (): Promise<boolean> =>
    (await io.run(command, ['-c', HAS, module], { root, ...within })).code === 0;
  if (await has()) {
    return python;
  }
  if (venv === undefined) {
    throw new Error(
      `${module} is not installed in the Python that runs this: run ${command} -m pip install ${module}.`,
    );
  }
  const settled = await settledFor(host, tool);
  const uv = await uvOf(io);
  const done = await each(
    { io, within: settled.within },
    root,
    venv,
    uv
      ? [[uv, ['pip', 'install', '--python', command, module]]]
      : [[command, ['-m', 'pip', 'install', '--disable-pip-version-check', module]]],
    written,
  );
  if (!done.ok) {
    throw new Error(
      `${module} is not in the environment of the project and could not be installed: ${refusalIn(done.output)}`,
    );
  }
  return { ...python, said: python.said + done.output };
}
