/* What the pages of the Node.js tools ask their service (etalii.adp spec 119, tool calls): installing a solution's or a
   package's dependencies, building it, running its tests, and starting and stopping one of its scripts, each with the
   Node.js of the computer the program runs on, through ide-io (the tool declares node in its io.commands), as WebStorm
   and Visual Studio Code start the same commands. Scripts are started with node --run, which runs a script of a
   package.json without a shell of npm, and npm itself is run as the script of Node.js it is, so that nothing needs a
   shell on any system. What a build by tsc finds wrong comes back as its diagnostics, which the pages list in the
   Problems; what the tests came to comes back from the JUnit XML the test runner of Node.js writes; what a running script
   says is told to the pages line by line (push), with how it ended. Whatever needs the dependencies installs them first
   where no node_modules folder is there yet, as a person would.

   The online version runs no programs, and a program without Node.js cannot: both are said in words that tell a person
   what to do. Nothing here reads a disk or starts a process itself. */
import type { AgentParameters } from '../../../../core/platform/service/agent';
import { newShortGuid } from '../../../../core/platform/ids';
import type {
  ToolCall,
  ToolCallIo,
  ToolCalls,
  ToolDeclaring,
  ToolServiceHost,
} from '../../../../core/platform/service/tool-service';
import { diagnosticsOf, resultsOfJunit, runOf, type BuildDiagnostic, type TestRun } from './results';
import { packageNameOf, readPackageJson, workspaceTakes, type PackageJson } from './package-json';
import { isTestFile, namePatternOf, testsInSource, type SourceTest } from './tests-source';
import { NodeInspector, chatterOf } from './inspector';
import { NODE_DEBUGS } from './debugs';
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
} from '../../../ide/ide-debug/0.0.1/public';

/** What an install or a build came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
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
/** What the pages are told while a script runs, under the topics OUTPUT and EXITED. */
export interface RunOutput {
  readonly run: string;
  readonly line: string;
  readonly err: boolean;
}
export interface RunExited {
  readonly run: string;
  readonly code: number;
}
export const OUTPUT = 'output';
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
  'node cannot be found: install Node.js 22.18 or later from https://nodejs.org (it runs TypeScript as it is) and start Plicea again.';
const NO_NPM = 'npm cannot be found beside node: install Node.js again from https://nodejs.org, which brings npm.';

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
function placeOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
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
async function node(io: ToolCallIo, root: string, cwd: string, words: readonly string[]) {
  try {
    const ran = await io.run('node', words, { root, cwd, timeoutMs: LONG_MS });
    if (ran.code !== 0 && /ENOENT|not recognized|not found/i.test(ran.err) && !ran.out) {
      throw new Error(NO_NODE);
    }
    return ran;
  } catch (error) {
    throw missing(error);
  }
}

/* npm's own script, which comes with node: beside it on Windows, in lib/node_modules of its prefix elsewhere */
const NPM_CLI = [
  "const p=require('path'),f=require('fs'),d=p.dirname(process.execPath);",
  "console.log([p.join(d,'node_modules','npm','bin','npm-cli.js'),p.join(d,'..','lib','node_modules','npm','bin','npm-cli.js')].find(c=>f.existsSync(c))||'')",
].join('');
let npmCli: string | undefined;
async function npmOf(io: ToolCallIo, root: string): Promise<string> {
  if (!npmCli) {
    const found = (await node(io, root, root, ['-e', NPM_CLI])).out.trim();
    if (!found) {
      throw new Error(NO_NPM);
    }
    npmCli = found;
  }
  return npmCli;
}

/* whether a folder or one above it, up to the root, holds the installed dependencies */
async function installed(io: ToolCallIo, root: string, folder: string): Promise<boolean> {
  const top = slashed(root).replace(/\/$/, '');
  for (let at = folder; ; at = folderOf(at)) {
    const listed = await io.files.list(at).catch(() => []);
    if (listed.some(one => one.folder && one.name === 'node_modules')) {
      return true;
    }
    if (slashed(at).replace(/\/$/, '') === top || !/[\\/]/.test(at)) {
      return false;
    }
  }
}
/* installs the dependencies with npm install, in the folder of a package.json: npm finds the root of the workspaces a
   package is in itself */
async function install(io: ToolCallIo, root: string, folder: string): Promise<Built> {
  const ran = await node(io, root, folder, [await npmOf(io, root), 'install', '--no-audit', '--no-fund']);
  const output = `${ran.out}\n${ran.err}`;
  return { ok: ran.code === 0, code: ran.code, diagnostics: [], tail: tailOf(output) };
}
/* installs first where nothing is installed yet: what it wrote, and refused where it failed */
async function installedFirst(io: ToolCallIo, root: string, folder: string): Promise<string> {
  if (await installed(io, root, folder)) {
    return '';
  }
  const done = await install(io, root, folder);
  if (!done.ok) {
    throw new Error(`npm install failed with exit code ${done.code}: ${done.tail.split('\n').slice(-3).join(' ')}`);
  }
  return `npm install\n${done.tail}\n`;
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
  const { root, file } = placeOf(host);
  const io = host.io(tool);
  const target = scriptFileOf(file, solution, given.package);
  const folder = folderOf(target);
  const read = readPackageJson(decoded(await io.files.read(target)));
  if (!read.scripts.some(one => one.name === given.script)) {
    throw new Error(`${packageNameOf(read, target)} has no script called ${given.script}.`);
  }
  await installedFirst(io, root, folder);
  const inspector = new NodeInspector((address, told) => io.connect(address, told), telling.told);
  let first!: () => void;
  const attached = new Promise<void>(done => (first = done));
  let started: { stop: () => void };
  try {
    started = await io.start(
      'node',
      ['--run', given.script],
      { root, cwd: folder, env: { NODE_OPTIONS: '--inspect-wait=127.0.0.1:0' } },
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

/* the scripts that run, by their ids, to stop one */
const running = new Map<string, { stop: () => void }>();

/** The calls of a tool whose item is a package.json: install, build, test, run, stop and discover. */
export function nodeCalls(tool: ToolDeclaring, options: { readonly solution: boolean }): ToolCalls {
  const what = options.solution ? 'the solution' : 'the package';
  const installing: ToolCall<Record<string, never>, Built> = {
    title: `Install the dependencies of ${what}`,
    arguments: args({}),
    async run(_, host) {
      const { root, file } = placeOf(host);
      return install(host.io(tool), root, folderOf(file));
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
      const before = await installedFirst(io, root, folder);
      const ran = await node(io, root, folder, ['--run', 'build']);
      const output = `${ran.out}\n${ran.err}`;
      return {
        ok: ran.code === 0,
        code: ran.code,
        diagnostics: relativeIn(folder, folder, diagnosticsOf(output)),
        tail: tailOf(before + output),
      };
    },
    agent: {
      description: `Builds ${what} with its build script, installing its dependencies first where they are not, and says what the TypeScript compiler found wrong, by file and line.`,
      meta: {
        title: `Build ${what}`,
        effect: { does: 'changes' },
        when: 'Use it after a change to the code, to find out whether it compiles.',
      },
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
      const before = await installedFirst(io, root, folder);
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
      const ran = await node(io, root, folder, words);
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
      await installedFirst(io, root, folder);
      const id = newShortGuid();
      const words = ['--run', script];
      let started: { stop: () => void };
      try {
        started = await io.start(
          'node',
          words,
          { root, cwd: folder },
          {
            out: (line, err) => {
              host.push(OUTPUT, { run: id, line, err } satisfies RunOutput);
            },
            exit: code => {
              running.delete(id);
              host.push(EXITED, { run: id, code } satisfies RunExited);
            },
          },
        );
      } catch (error) {
        throw missing(error);
      }
      running.set(id, started);
      return { run: id, command: `node ${words.join(' ')} (${packageNameOf(read, target)})` };
    },
  };
  const stop: ToolCall<{ run: string }, { stopped: boolean }> = {
    title: 'Stop a script that runs',
    arguments: args(
      { run: { type: 'string', description: 'The id the script was started under.', minLength: 1, maxLength: 80 } },
      ['run'],
    ),
    run({ run }) {
      const one = running.get(run);
      one?.stop();
      running.delete(run);
      return { stopped: !!one };
    },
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
      await installedFirst(io, root, folder);
      try {
        return await ranFor(io, 'node', ['--run', script], { root, cwd: folder }, seconds);
      } catch (error) {
        throw missing(error);
      }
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
  const discover: ToolCall<Record<string, never>, Discovered> = {
    title: `Find the tests of ${what}`,
    arguments: args({}),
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
  };
  return {
    install: installing,
    build,
    test,
    run: start,
    stop,
    discover,
    run_program,
    ...debugCalls(tool, nodeLauncher(tool, options)),
  };
}
