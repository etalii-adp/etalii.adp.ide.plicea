/* What the pages of the Node.js tools ask their service (etalii.adp spec 119, tool calls): installing a solution's or a
   package's dependencies, building it, running its tests, and starting and stopping one of its scripts, each with the
   Node.js of the computer the program runs on, through ide-io (the tool declares node in its io.commands), as WebStorm
   and Visual Studio Code start the same commands. Scripts are started with node --run, which runs a script of a
   package.json without a shell of npm, and the package manager itself is run as the script of Node.js it is (manager.ts),
   so that nothing needs a shell on any system. Which node and which package manager is the person's to set (settings.ts). What a build by tsc finds wrong comes back as its diagnostics, which the pages list in the
   Problems; what the tests came to comes back from the JUnit XML the test runner of Node.js writes; what a running script
   says shows in the Console tool window line by line (ide-console), with how it ended. Whatever needs the dependencies installs them first
   where no node_modules folder is there yet, as a person would.

   The online version runs no programs, and a program without Node.js cannot: both are said in words that tell a person
   what to do. Nothing here reads a disk or starts a process itself. */
import type { AgentParameters } from '../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolDeclaring, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { diagnosticsOf, resultsOfJunit, runOf, type BuildDiagnostic, type TestRun } from './results';
import { packageNameOf, readPackageJson } from './read-package-json';
import { workspaceTakes } from './package-json';
import type { PackageJson } from './package-shapes';
import { isTestFile, namePatternOf, testsInSource, type SourceTest } from './tests-source';
import { NodeInspector } from './node-inspector';
import { chatterOf } from './inspector';
import { NODE_DEBUGS } from './debugs';
import { OUTPUTS, followed, scriptOutput, type Following } from './following';
import { installOf, managerUsed } from './manager';
import { nodeOf, type Manager, type Node } from './settings';
import {
  MOST_RUN_S,
  RUN_S,
  builtSaid,
  debugCalls,
  ranFor,
  ranSaid,
  testedSaid,
  type DebugLauncher,
  type Debugger,
  type DebugTelling,
  type RanFor,
  testsSaid,
  TESTS_ASKED,
  type TestsAsked,
} from '../../../ide/ide-debug/0.0.1/public';
import {
  consoleCalls,
  consoled,
  consoledOn,
  stopConsoled,
  type ConsoleShown,
} from '../../../ide/ide-console/0.0.1/public';

/** What an install or a build came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* those of the diagnostics that the check of the item's files does not list too, where it has one (FolderChecks), so
     that the Problems have each once */
  readonly unlisted?: readonly BuildDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
  /* whether a person stopped it before it was done */
  readonly stopped?: boolean;
  /* the version of the TypeScript compiler that is installed for the package, which its build runs */
  readonly compiler?: string;
}
/** What a run of tests came to: the install before it where there was one, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}
/** A package with tests, and the tests its files hold, by the path of its package.json from the item's folder. */
export interface TestPackage {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}
/** A test as the source says it, with its file from the item's folder. */
export interface FoundTest extends SourceTest {
  readonly file: string;
}
/** What a solution or a package holds of tests. */
export interface Discovered {
  readonly packages: readonly TestPackage[];
}
/** A script that was started, by the id its output is told under. */
export interface StartedRun {
  readonly run: string;
  readonly command: string;
}
/** What the pages are told as a script ended, under the topic EXITED. */
export interface RunExited {
  readonly run: string;
  readonly code: number;
}
export const EXITED = 'exited';

/* how long an install, a build or a run of tests may take before it is stopped */
const LONG_MS = 15 * 60_000;
/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 60;

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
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
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const joined = (folder: string, ...parts: string[]): string =>
  [folder, ...parts.flatMap(part => part.split(/[\\/]/)).filter(Boolean)].join(separatorOf(folder));
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();
const slashed = (path: string): string => path.replaceAll('\\', '/');
/* a path as a path from the folder of the item, with forward slashes, so that a page finds the item it is about; one
   outside that folder keeps its whole path */
const fromFolder = (folder: string, path: string): string => {
  const base = slashed(folder).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};
const relativeIn = (folder: string, from: string, found: readonly BuildDiagnostic[]): BuildDiagnostic[] =>
  found.map(one =>
    one.file
      ? { ...one, file: fromFolder(folder, /^([a-z]:)?[\\/]/i.test(one.file) ? one.file : joined(from, one.file)) }
      : one,
  );
const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* where the item's file is and what may be run there; refused where the program runs none */
function whereOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}
/* a refusal of node in the words that say what to do */
const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_NODE) : error;
/* a command of node's answer, refused in words where node is not there */
async function ranNode(
  { io, command, within }: Node,
  root: string,
  cwd: string,
  words: readonly string[],
  following: Pick<Following, 'io'>,
  how?: ConsoleShown,
) {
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
async function install(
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
async function installedFirst(node: Node, root: string, folder: string, following: Following): Promise<string> {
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
async function installedToRun(host: ToolServiceHost, node: Node, root: string, folder: string): Promise<void> {
  if (!(await installed(node.io, root, folder))) {
    await consoled(host, OUTPUTS.install, output => installedFirst(node, root, folder, output));
  }
}

/* how long the check of an item's files is waited for once a build found something wrong */
const CHECK_MS = 10_000;
/* the diagnostics of a build that the check of the item's files does not list at the same place too */
async function unlistedOf(host: ToolServiceHost, found: readonly BuildDiagnostic[]): Promise<BuildDiagnostic[]> {
  const checked = found.length ? await host.checked?.(CHECK_MS) : undefined;
  const keyOf = (path = '', line = 0, column = 0, code = ''): string => [slashed(path), line, column, code].join('|');
  const listed = new Set(checked?.findings.map(one => keyOf(one.path, one.line, one.column, one.code)));
  return found.filter(one => !listed.has(keyOf(one.file, one.line, one.column, one.code)));
}

/* the version of the TypeScript compiler a build of a folder runs: that of the nearest folder above it, up to the root,
   that has one installed; none where there is none */
async function compilerOf(io: ToolCallIo, root: string, folder: string): Promise<string | undefined> {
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
async function testsOf(io: ToolCallIo, file: string, solution: boolean): Promise<Array<Held & { files: string[] }>> {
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

/* how long the program is given to wait for its debugger once it started */
const ATTACH_MS = 30_000;

/* the package.json a script is of: the item's own, or, for a solution, one of a package it names */
const scriptFileOf = (file: string, solution: boolean, of: string | undefined): string =>
  solution && of ? joined(folderOf(file), of) : file;

/* Starts a script of a package with every process of Node.js it starts waiting for a debugger (--inspect-wait, at a
   port of the loopback each), attaches to each as it says where it listens, and answers once the first is attached or
   the script ended. What the script writes is told as the protocol's output, beside what the inspector says itself. */
async function inspected(
  tool: ToolDeclaring,
  given: { readonly script: string; readonly package?: string },
  host: ToolServiceHost,
  telling: DebugTelling,
  solution: boolean,
): Promise<{ debugger: Debugger; program: string }> {
  const { root, file } = whereOf(host);
  const io = host.io(tool);
  const target = scriptFileOf(file, solution, given.package);
  const folder = folderOf(target);
  const read = readPackageJson(decoded(await io.files.read(target)));
  if (!read.scripts.some(one => one.name === given.script)) {
    throw new Error(`${packageNameOf(read, target)} has no script called ${given.script}.`);
  }
  const node = await nodeOf(host, tool);
  await installedToRun(host, node, root, folder);
  const inspector = new NodeInspector((address, told) => io.connect(address, told), telling.told);
  let first!: () => void;
  const attached = new Promise<void>(done => (first = done));
  let started: { stop: () => void };
  try {
    started = await io.start(
      node.command,
      ['--run', given.script],
      {
        root,
        cwd: folder,
        path: node.within.path,
        env: {
          ...node.within.env,
          NODE_OPTIONS: ['--inspect-wait=127.0.0.1:0', node.within.env?.NODE_OPTIONS].filter(Boolean).join(' '),
        },
      },
      {
        out: (line, err) => {
          const { chatter, address } = chatterOf(line);
          if (address) {
            inspector.attach(address).then(first, (error: unknown) => {
              telling.told('output', {
                category: 'stderr',
                output: `${error instanceof Error ? error.message : String(error)}\n`,
              });
              first();
            });
          }
          if (!chatter) {
            telling.told('output', { category: err ? 'stderr' : 'stdout', output: `${line}\n` });
          }
        },
        exit: code => {
          telling.told('exited', { exitCode: code });
          inspector.ended();
          telling.ended();
          first();
        },
      },
    );
  } catch (error) {
    throw missing(error);
  }
  const late = setTimeout(first, ATTACH_MS);
  await attached;
  clearTimeout(late);
  return {
    debugger: {
      ask: <T>(command: string, args?: object) => inspector.ask<T>(command, args as Record<string, unknown>),
      stop: () => {
        inspector.ended();
        started.stop();
      },
    },
    program: `node --run ${given.script} (${packageNameOf(read, target)})`,
  };
}

/** How a script of a package is debugged: under the inspector of Node.js, every process of Node.js it starts. */
export function nodeLauncher(tool: ToolDeclaring, options: { readonly solution: boolean }): DebugLauncher {
  return {
    what: options.solution ? 'a script of the Node.js solution' : 'a script of the Node.js package',
    takes: NODE_DEBUGS,
    arguments: {
      script: {
        type: 'string',
        description:
          'The script that runs the program, by its name in the scripts of the package.json, as start or dev.',
        minLength: 1,
        maxLength: 200,
      },
      ...(options.solution ? { package: PACKAGE } : {}),
    },
    start: (given, host, telling) =>
      inspected(tool, given as { script: string; package?: string }, host, telling, options.solution),
  };
}

/* the package of a solution a script is of */
const PACKAGE = {
  type: 'string',
  description:
    "The package whose script it is, by the path of its package.json from the solution's folder; the solution's own where none is given.",
  minLength: 1,
  maxLength: 400,
} as const;

/** How the calls of a tool are made: whether its item is a solution of packages, whether it is the folder a package.json
    is in rather than that file, what a person calls it where that is no package, and the name its functions of the agent
    begin with where the tool has no agent form (ToolCallAgent.family). */
export interface NodeCallsOf {
  readonly solution: boolean;
  readonly folder?: boolean;
  readonly what?: string;
  readonly family?: string;
}

/** The calls of a tool whose item is a package.json: install, build, test, run, stop and discover. */
export function nodeCalls(tool: ToolDeclaring, options: NodeCallsOf): ToolCalls {
  const what = options.what ?? (options.solution ? 'the solution' : 'the package');
  /* where the package.json of an item is */
  const placeOf = (host: ToolServiceHost, programs = true): { root: string; file: string } => {
    const { root, file } = whereOf(host, programs);
    return { root, file: options.folder ? joined(file, 'package.json') : file };
  };
  const installing: ToolCall<Record<string, never>, Built> = {
    title: `Install the dependencies of ${what}`,
    arguments: args({}),
    async run(_, host) {
      const { root, file } = placeOf(host);
      const node = await nodeOf(host, tool);
      const { manager: _by, ...done } = await followed(host, 'install', one =>
        install(node, root, folderOf(file), one),
      );
      host.checkAgain?.();
      return done;
    },
    agent: {
      ...(options.family ? { family: options.family } : {}),
      description: `Installs the packages ${what} depends on into node_modules, with the package manager its files say, and says what that wrote. Building, testing and running install them first where they are not there; use it after a change of the dependencies.`,
      meta: { title: `Install the dependencies of ${what}`, effect: { does: 'changes', repeatable: true } },
      said: done =>
        `${done.ok ? 'Installed.' : done.stopped ? 'The install was stopped.' : 'The install failed.'}\n${done.tail}`,
    },
  };
  const build: ToolCall<Record<string, never>, Built> = {
    title: `Build ${what}`,
    arguments: args({}),
    async run(_, host) {
      const { root, file } = placeOf(host);
      const io = host.io(tool);
      const folder = folderOf(file);
      const read = readPackageJson(decoded(await io.files.read(file)));
      if (!read.scripts.some(one => one.name === 'build')) {
        return { ok: true, code: 0, diagnostics: [], tail: 'It has no build script, so there is nothing to build.' };
      }
      const node = await nodeOf(host, tool);
      const built = await followed(host, 'build', async (one): Promise<Built> => {
        const before = await installedFirst(node, root, folder, one);
        if (one.stopped()) {
          return { ok: false, code: 1, diagnostics: [], tail: tailOf(before), stopped: true };
        }
        const ran = await ranNode(node, root, folder, ['--run', 'build'], one);
        const output = `${ran.out}\n${ran.err}`;
        const compiler = await compilerOf(io, root, folder);
        const diagnostics = relativeIn(folder, folder, diagnosticsOf(output));
        return {
          ok: ran.code === 0 && !one.stopped(),
          code: ran.code,
          diagnostics,
          unlisted: await unlistedOf(host, diagnostics),
          tail: tailOf(before + output),
          ...(one.stopped() ? { stopped: true } : {}),
          ...(compiler ? { compiler } : {}),
        };
      });
      host.checkAgain?.();
      return built;
    },
    agent: {
      description: `Builds ${what} with its build script, installing its dependencies first where they are not, and says what the TypeScript compiler found wrong, by file and line.`,
      meta: {
        title: `Build ${what}`,
        effect: { does: 'changes' },
        when: 'Use it after a change to the code, to find out whether it compiles.',
      },
      ...(options.family ? { family: options.family } : {}),
      said: built => builtSaid(built, capital(what)),
    },
  };
  const test: ToolCall<{ tests?: string[] }, Tested> = {
    title: `Run the tests of ${what}`,
    arguments: args({
      tests: {
        type: 'array',
        description:
          'The full names of the tests to run (their suites and their own, joined by " > "); every test where none is given.',
        items: { type: 'string', minLength: 1, maxLength: 400 },
        maxItems: 500,
      },
    }),
    async run({ tests = [] }, host) {
      const { root, file } = placeOf(host);
      const io = host.io(tool);
      const folder = folderOf(file);
      const files = (await testsOf(io, file, options.solution)).flatMap(one => one.files);
      if (!files.length) {
        return { ok: true, code: 0, diagnostics: [], tail: 'It holds no files of tests.', run: runOf([]) };
      }
      const node = await nodeOf(host, tool);
      /* the JUnit XML goes to what it writes out, read back below, and what a person reads to what it writes as errors */
      const words = [
        '--test',
        '--test-reporter=junit',
        '--test-reporter-destination=stdout',
        '--test-reporter=spec',
        '--test-reporter-destination=stderr',
        ...tests.map(name => `--test-name-pattern=${namePatternOf(name)}`),
        ...files,
      ];
      const { before, ran } = await consoled(host, OUTPUTS.test, async output => ({
        before: await installedFirst(node, root, folder, output),
        ran: await ranNode(node, root, folder, words, output, {
          called: `node --test ${tests.length ? `(${tests.length} named tests)` : `(${files.length} files)`}`,
          shown: (line, err) => (err ? { text: line, err: /^\s*[✖✗]/.test(line) } : undefined),
        }),
      }));
      const xml = /<\?xml[\s\S]*<\/testsuites>|<testsuites[\s\S]*<\/testsuites>/.exec(ran.out)?.[0] ?? '';
      const output = `${ran.out.replace(xml, '')}\n${ran.err}`;
      return {
        ok: ran.code === 0,
        code: ran.code,
        diagnostics: [],
        tail: tailOf(before + output),
        run: resultsOfJunit(xml),
      };
    },
    agent: {
      description: `Runs the tests of ${what} with the test runner of Node.js (node --test), all of them or those named, and says how many passed and why each that failed failed.`,
      meta: {
        title: `Run the tests of ${what}`,
        effect: { does: 'changes' },
        examples: [{ tests: ['outage summary > counts the customers'] }],
      },
      said: tested => testedSaid(tested, what),
    },
  };
  const start: ToolCall<{ script: string; package?: string }, StartedRun> = {
    title: options.solution ? 'Run a script of the solution or of one of its packages' : 'Run a script of the package',
    arguments: args(
      {
        script: {
          type: 'string',
          description: 'The script to run, by its name in the scripts of the package.json, as start or dev.',
          minLength: 1,
          maxLength: 200,
        },
        ...(options.solution ? { package: PACKAGE } : {}),
      },
      ['script'],
    ),
    async run({ script, package: of }, host) {
      const { root, file } = placeOf(host);
      const io = host.io(tool);
      const target = scriptFileOf(file, options.solution, of);
      const folder = folderOf(target);
      const read = readPackageJson(decoded(await io.files.read(target)));
      if (!read.scripts.some(one => one.name === script)) {
        throw new Error(`${packageNameOf(read, target)} has no script called ${script}.`);
      }
      const node = await nodeOf(host, tool);
      await installedToRun(host, node, root, folder);
      const words = ['--run', script];
      return consoledOn(host, scriptOutput(script, of), async (output, ended) => {
        try {
          await output.io(io).start(
            node.command,
            words,
            { root, cwd: folder, ...node.within },
            {
              out: () => undefined,
              exit: code => {
                ended(code);
                host.push(EXITED, { run: output.id, code } satisfies RunExited);
              },
            },
          );
        } catch (error) {
          throw missing(error);
        }
        return { run: output.id, command: `${node.command} ${words.join(' ')} (${packageNameOf(read, target)})` };
      });
    },
  };
  const stop: ToolCall<{ run: string }, { stopped: boolean }> = {
    title: 'Stop what runs',
    arguments: args(
      {
        run: {
          type: 'string',
          description: 'The id the script, the installation or the build was started under.',
          minLength: 1,
          maxLength: 80,
        },
      },
      ['run'],
    ),
    run: ({ run }, host) => ({ stopped: stopConsoled(host, run) }),
  };
  const run_program: ToolCall<{ script: string; package?: string; seconds?: number }, RanFor> = {
    title: options.solution
      ? 'Run a script of the solution for the agent'
      : 'Run a script of the package for the agent',
    arguments: args(
      {
        script: {
          type: 'string',
          description: 'The script to run, by its name in the scripts of the package.json, as start or dev.',
          minLength: 1,
          maxLength: 200,
        },
        seconds: {
          type: 'integer',
          description: `How long it may run before it is stopped, in seconds; ${RUN_S} where none is given.`,
          minimum: 1,
          maximum: MOST_RUN_S,
        },
        ...(options.solution ? { package: PACKAGE } : {}),
      },
      ['script'],
    ),
    async run({ script, package: of, seconds = RUN_S }, host) {
      const { root, file } = placeOf(host);
      const io = host.io(tool);
      const target = scriptFileOf(file, options.solution, of);
      const folder = folderOf(target);
      const read = readPackageJson(decoded(await io.files.read(target)));
      if (!read.scripts.some(one => one.name === script)) {
        throw new Error(`${packageNameOf(read, target)} has no script called ${script}.`);
      }
      const node = await nodeOf(host, tool);
      await installedToRun(host, node, root, folder);
      return consoled(host, scriptOutput(script, of), async output => {
        try {
          const within = { root, cwd: folder, ...node.within };
          return await ranFor(output.io(io), node.command, ['--run', script], within, seconds);
        } catch (error) {
          throw missing(error);
        }
      });
    },
    agent: {
      description: `Runs a script of ${what} with node --run until it ends, or until its time is up, when it is stopped, and says what it wrote and how it ended. A server runs until its time is up.`,
      meta: {
        title: options.solution ? 'Run a script of the solution' : 'Run a script of the package',
        effect: { does: 'changes', repeatable: false },
        examples: [{ script: 'start', seconds: 10 }],
      },
      said: (ran, given) => ranSaid(ran, `The script ${given.script}`, given.seconds ?? RUN_S),
    },
  };
  const discover: ToolCall<TestsAsked, Discovered> = {
    title: `Find the tests of ${what}`,
    arguments: args(TESTS_ASKED),
    async run(_, host) {
      const { file } = placeOf(host, false);
      const io = host.io(tool);
      const folder = folderOf(file);
      const packages: TestPackage[] = [];
      for (const one of await testsOf(io, file, options.solution)) {
        const tests: FoundTest[] = [];
        for (const source of one.files) {
          const text = await io.files.read(source).then(decoded, () => '');
          tests.push(...testsInSource(text).map(test => ({ ...test, file: fromFolder(folder, source) })));
        }
        if (one.files.length) {
          const path = fromFolder(folder, joined(one.folder, 'package.json'));
          packages.push({ path, name: packageNameOf(one.read, path), tests });
        }
      }
      return { packages };
    },
    agent: {
      description: `Lists the tests of ${what} without running them, as the source says them, each by the name test takes, with its file and line and whether it is skipped.`,
      meta: {
        title: `List the tests of ${what}`,
        effect: { does: 'reads' },
        when: 'Use it to find the names of the tests to run, or whether something has a test at all.',
      },
      said: ({ packages }, asked) => testsSaid(packages, what, asked),
    },
  };
  return {
    install: installing,
    build,
    test,
    run: start,
    stop,
    discover,
    run_program,
    ...consoleCalls(what, options.family),
    ...debugCalls(tool, nodeLauncher(tool, options)),
  };
}
