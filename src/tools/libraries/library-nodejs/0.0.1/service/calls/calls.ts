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
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { diagnosticsOf, resultsOfJunit, runOf } from '../../results';
import { packageNameOf, readPackageJson } from '../../read-package-json';
import { namePatternOf, testsInSource } from '../../tests-source';
import { NODE_DEBUGS } from '../../debugs';
import { OUTPUTS, followed, scriptOutput } from '../../following';
import { nodeOf } from '../../settings';
import {
  MOST_RUN_S,
  RUN_S,
  builtSaid,
  debugCalls,
  ranFor,
  ranSaid,
  testedSaid,
  type DebugLauncher,
  type RanFor,
  testsSaid,
  TESTS_ASKED,
  type TestsAsked,
} from '../../../../../ide/ide-debug/0.0.1/public';
import { consoleCalls, consoled, consoledOn, stopConsoled } from '../../../../../ide/ide-console/0.0.1/public';
import {
  type Built,
  type Tested,
  type StartedRun,
  EXITED,
  type RunExited,
  type Discovered,
  type TestPackage,
  type FoundTest,
} from './results';
import {
  joined,
  folderOf,
  whereOf,
  decoded,
  installedToRun,
  missing,
  args,
  install,
  installedFirst,
  tailOf,
  ranNode,
  compilerOf,
  relativeIn,
  unlistedOf,
  capital,
  testsOf,
  fromFolder,
} from './packages';
import { inspected, scriptFileOf } from './inspected';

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
