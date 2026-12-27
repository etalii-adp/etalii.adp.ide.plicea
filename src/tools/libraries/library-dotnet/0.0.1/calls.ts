/* What the pages of the .NET tools ask their service (etalii.adp spec 119, tool calls): building a solution or a
   project, running its tests, and starting and stopping the program of a project, each with the dotnet CLI of the
   computer the program runs on, through ide-io (the tool declares dotnet in its io.commands), as Rider, Visual Studio and
   the C# Dev Kit start the same commands. What a build finds wrong comes back as its diagnostics, which the pages list
   in the Problems; what the tests came to comes back from the test results file the TRX logger writes; what a running
   program says is told to the pages line by line (push), with how it ended.

   The online version runs no programs, and a program without the .NET SDK cannot: both are said in words that tell a
   person what to do. Nothing here reads a disk or starts a process itself. */
import type { AgentParameters } from '../../../../core/platform/service/agent';
import { newShortGuid } from '../../../../core/platform/ids';
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolDeclaring, ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { diagnosticsOf, resultsOfTrx, type BuildDiagnostic, type TestResult, type TestRun } from './results';
import { isTestProject, readCsproj } from './csproj';
import { projectNameOf, readSlnx } from './slnx';
import { testsInSource, type SourceTest } from './tests-source';
import { dotnetDebugCalls } from './debug-calls';
import { configurationOf, sdkOf, type Sdk } from './settings';
import {
  MOST_RUN_S,
  RUN_S,
  builtSaid,
  ranFor,
  ranSaid,
  testedSaid,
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
  type ConsoleOutput,
} from '../../../ide/ide-console/0.0.1/public';

/** What a build came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* the last lines it wrote, for what no diagnostic says */
  readonly tail: string;
}
/** What a run of tests came to: the build before it, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}
/** A project of tests and the tests its C# files hold, by the path of its project file from the item's folder. */
export interface TestProject {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}
/** A test as the source says it, with its C# file from the item's folder. */
export interface FoundTest extends SourceTest {
  readonly file: string;
}
/** What a solution or a project holds of tests. */
export interface Discovered {
  readonly projects: readonly TestProject[];
}
/** A program that was started, by the id its output is told under. */
export interface StartedRun {
  readonly run: string;
  readonly command: string;
}
/** What the pages are told once a program ended, under the topic EXITED; what it writes the Console shows. */
export interface RunExited {
  readonly run: string;
  readonly code: number;
}
export const EXITED = 'exited';

/* how long a build or a run of tests may take before it is stopped */
const BUILD_MS = 15 * 60_000;
/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 60;

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const CONFIGURATION = {
  type: 'string',
  description:
    'The build type to build in, as Debug or Release; where none is given, the default of the .NET settings.',
  minLength: 1,
  maxLength: 60,
} as const;

const PROJECT = {
  type: 'string',
  description: 'The project to run, by the path of its project file as the solution names it.',
  minLength: 1,
  maxLength: 400,
} as const;

/* the words for what cannot be done here */
const NO_PROGRAMS =
  'Building, running and testing need Plicea on your own computer with the .NET SDK: the online version runs no programs.';
const NO_FILES =
  'Finding the tests needs Plicea on your own computer: the online version reads no folders of C# files.';
const NO_SDK =
  'dotnet cannot be found: install the .NET SDK from https://dotnet.microsoft.com/download (9.0.200 or later reads .slnx files) and start Plicea again, or name where it is in Settings > Tools > .NET.';

/* the folder of a file, and a path joined to it, with the separators the path already has */
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const joined = (folder: string, ...parts: string[]): string => [folder, ...parts].join(separatorOf(folder));
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();
/* a diagnostic's file as a path from the folder of the item that was built, with forward slashes, so that a page finds
   the item it is about; one outside that folder keeps its whole path */
const fromFolder = (folder: string, path: string): string => {
  const slashed = (one: string) => one.replaceAll('\\', '/');
  const base = slashed(folder).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};
const relativeIn = (folder: string, found: readonly BuildDiagnostic[]): BuildDiagnostic[] =>
  found.map(one => (one.file ? { ...one, file: fromFolder(folder, one.file) } : one));

/* where the item's file is and what may be run there; refused where the program runs none */
function placeOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}
/* a refusal of dotnet in the words that say what to do */
const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_SDK, { cause: error }) : error;
/** What the console calls the output of the program of a project, which a solution names by its path. */
export const runOutput = (project?: string): { readonly key: string; readonly label: string } =>
  project
    ? { key: `run ${projectNameOf(project)}`, label: `Run ${projectNameOf(project)}` }
    : { key: 'run', label: 'Run' };
/* a command's answer, refused in words where dotnet is not there */
async function dotnet({ io, command, within }: Sdk, root: string, cwd: string, words: readonly string[]) {
  try {
    const ran = await io.run(command, words, { root, cwd, timeoutMs: BUILD_MS, ...within });
    if (ran.code !== 0 && /ENOENT|not recognized|not found/i.test(ran.err) && !ran.out) {
      throw new Error(NO_SDK);
    }
    return ran;
  } catch (error) {
    throw missing(error);
  }
}

/* the folders a walk for C# files leaves out: what a build writes, and what git and the IDEs keep */
const LEFT_OUT = new Set(['bin', 'obj', 'TestResults', 'node_modules', '.git', '.vs', '.idea']);
/* the most C# files a project is read for, so that a walk of a huge folder ends */
const MOST_FILES = 2000;
const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* the C# files under a folder, by their whole paths */
async function sourcesIn(io: ToolCallIo, folder: string, found: string[] = []): Promise<string[]> {
  if (found.length >= MOST_FILES) {
    return found;
  }
  const listed = await io.files.list(folder).catch(() => []);
  for (const one of listed) {
    if (one.folder) {
      if (!LEFT_OUT.has(one.name)) {
        await sourcesIn(io, joined(folder, one.name), found);
      }
    } else if (one.name.endsWith('.cs') && found.length < MOST_FILES) {
      found.push(joined(folder, one.name));
    }
  }
  return found;
}
/* the tests of a project file, where it is a project of tests: none where it is not, or cannot be read */
async function testsOf(io: ToolCallIo, file: string, from: string): Promise<TestProject | null> {
  const text = await io.files.read(file).then(decoded, () => null);
  if (text === null || !isTestProject(readCsproj(text))) {
    return null;
  }
  const tests: FoundTest[] = [];
  for (const source of await sourcesIn(io, folderOf(file))) {
    tests.push(
      ...testsInSource(await io.files.read(source).then(decoded, () => '')).map(one => ({
        ...one,
        file: fromFolder(from, source),
      })),
    );
  }
  return { path: fromFolder(from, file), name: projectNameOf(file), tests };
}

/* the SDK, whose commands write to an output of the console as well */
const heard = (sdk: Sdk, output: ConsoleOutput): Sdk => ({ ...sdk, io: output.io(sdk.io) });

/** The call that restores the NuGet packages of projects, for a tool whose item is no project itself: those named by
    their paths from the item's folder, each at or below it, or, where that folder holds one solution, the solution. */
export const restoreCall = (tool: ToolDeclaring): ToolCall<{ projects?: string[]; force?: boolean }, Built> => ({
  title: 'Restore the NuGet packages',
  arguments: args({
    projects: {
      type: 'array',
      description: "The projects to restore, by the paths of their project files from the item's folder.",
      items: { type: 'string', minLength: 1, maxLength: 400 },
      maxItems: 500,
    },
    force: { type: 'boolean', description: 'Whether what was restored already is worked out again.' },
  }),
  async run({ projects = [], force = false }, host) {
    const { root, file } = placeOf(host);
    const io = host.io(tool);
    const folder = folderOf(file);
    const solutions = (await io.files.list(folder)).filter(one => !one.folder && /\.slnx?$/i.test(one.name));
    const targets =
      solutions.length === 1
        ? solutions.map(one => joined(folder, one.name))
        : projects.map(one => joined(folder, ...partsBelow(one)));
    if (!targets.length) {
      throw new Error('There is no project to restore: add a .NET project at or below the folder of this file.');
    }
    const outputs: string[] = [];
    let code = 0;
    await consoled(host, { key: 'restore', label: 'Restore' }, async output => {
      const sdk = heard(await sdkOf(host, tool), output);
      for (const target of targets) {
        if (output.stopped()) {
          return;
        }
        const ran = await dotnet(sdk, root, folder, ['restore', target, ...(force ? ['--force'] : [])]);
        outputs.push(ran.out, ran.err);
        code ||= ran.code;
      }
    });
    const output = outputs.join('\n');
    return { ok: code === 0, code, diagnostics: relativeIn(folder, diagnosticsOf(output)), tail: tailOf(output) };
  },
});
/** The parts of a path at or below a folder; refused where it leads out of it. */
export function partsBelow(path: string): string[] {
  const parts = path.split(/[\\/]/).filter(part => part && part !== '.');
  if (!parts.length || parts.includes('..') || /^([A-Za-z]:|[\\/])/.test(path)) {
    throw new Error(`${path} is no path below the folder.`);
  }
  return parts;
}

/** The calls of a tool whose item is a solution or a project file: build, test, run, stop and debug. A solution's says
    whose setting names the debugger (debuggerOf), as it is a setting of the tool of a project. */
export function dotnetCalls(
  tool: ToolDeclaring,
  options: { readonly solution: boolean; readonly debuggerOf?: string },
): ToolCalls {
  const what = options.solution ? 'the solution' : 'the project';
  const buildOf = async (
    host: ToolServiceHost,
    root: string,
    file: string,
    configuration: string | undefined,
  ): Promise<Built> => {
    const ran = await consoled(host, { key: 'build', label: 'Build' }, async output =>
      dotnet(heard(await sdkOf(host, tool), output), root, folderOf(file), [
        'build',
        file,
        '-c',
        await configurationOf(host, configuration),
        '-nologo',
        '-clp:NoSummary',
      ]),
    );
    const output = `${ran.out}\n${ran.err}`;
    return {
      ok: ran.code === 0,
      code: ran.code,
      diagnostics: relativeIn(folderOf(file), diagnosticsOf(output)),
      tail: tailOf(output),
    };
  };
  const build: ToolCall<{ configuration?: string }, Built> = {
    title: options.solution ? 'Build the solution' : 'Build the project',
    arguments: args({ configuration: CONFIGURATION }),
    run({ configuration }, host) {
      const { root, file } = placeOf(host);
      return buildOf(host, root, file, configuration);
    },
    agent: {
      description: `Builds ${what} with the dotnet CLI, as dotnet build does, and says what the build found wrong, by file and line.`,
      meta: {
        title: `Build ${what}`,
        effect: { does: 'changes' },
        when: 'Use it after a change to the code, to find out whether it compiles.',
      },
      said: built => builtSaid(built, capital(what)),
    },
  };
  const test: ToolCall<{ configuration?: string; tests?: string[] }, Tested> = {
    title: options.solution ? 'Run the tests of the solution' : 'Run the tests of the project',
    arguments: args({
      configuration: CONFIGURATION,
      tests: {
        type: 'array',
        description: 'The full names of the tests to run (Namespace.Class.Method); every test where none is given.',
        items: { type: 'string', minLength: 1, maxLength: 400 },
        maxItems: 500,
      },
    }),
    async run({ configuration, tests = [] }, host) {
      const { root, file } = placeOf(host);
      const io = host.io(tool);
      const results = joined(folderOf(file), 'TestResults');
      const prefix = `plicea-${newShortGuid()}`;
      const words = [
        'test',
        file,
        '-c',
        await configurationOf(host, configuration),
        '-nologo',
        '--logger',
        `trx;LogFilePrefix=${prefix}`,
        '--results-directory',
        results,
      ];
      if (tests.length) {
        words.push('--filter', tests.map(name => `FullyQualifiedName=${name}`).join('|'));
      }
      const ran = await consoled(host, { key: 'test', label: 'Tests' }, async output =>
        dotnet(heard(await sdkOf(host, tool), output), root, folderOf(file), words),
      );
      const output = `${ran.out}\n${ran.err}`;
      /* each project of tests writes a file of its own, its name starting with the prefix */
      const found = await io.files.list(results).catch(() => []);
      const all: TestResult[] = [];
      for (const one of found.filter(
        entry => !entry.folder && entry.name.startsWith(prefix) && entry.name.endsWith('.trx'),
      )) {
        const bytes = await io.files.read(joined(results, one.name));
        all.push(...resultsOfTrx(new TextDecoder().decode(bytes)).results);
      }
      const run: TestRun = {
        results: all,
        passed: all.filter(one => one.outcome === 'passed').length,
        failed: all.filter(one => one.outcome === 'failed').length,
        skipped: all.filter(one => one.outcome === 'skipped').length,
      };
      const diagnostics = relativeIn(folderOf(file), diagnosticsOf(output));
      return {
        ok: ran.code === 0,
        code: ran.code,
        diagnostics,
        tail: tailOf(output),
        run,
      };
    },
    agent: {
      description: `Runs the xUnit tests of ${what} with the dotnet CLI, as dotnet test does, all of them or those named, and says how many passed and why each that failed failed.`,
      meta: {
        title: `Run the tests of ${what}`,
        effect: { does: 'changes' },
        examples: [{ tests: ['Atlas.Grid.Tests.FeederTests.LoadsAreSummed'] }],
      },
      said: tested => testedSaid(tested, what),
    },
  };
  const start: ToolCall<{ configuration?: string; project?: string; debug?: boolean }, StartedRun> = {
    title: options.solution ? 'Run a project of the solution' : 'Run the project',
    arguments: args(
      {
        configuration: CONFIGURATION,
        debug: {
          type: 'boolean',
          description: 'Whether it is started to be debugged: built in Debug, with what it writes kept in full.',
        },
        ...(options.solution
          ? {
              project: PROJECT,
            }
          : {}),
      },
      options.solution ? ['project'] : [],
    ),
    async run({ configuration, project, debug }, host) {
      const { root, file } = placeOf(host);
      const folder = folderOf(file);
      const target = options.solution ? joined(folder, ...(project ?? '').split(/[\\/]/)) : file;
      const words = ['run', '--project', target, '-c', debug ? 'Debug' : await configurationOf(host, configuration)];
      return consoledOn(host, runOutput(options.solution ? project : undefined), async (output, ended) => {
        const { io, command, within } = heard(await sdkOf(host, tool), output);
        try {
          await io.start(
            command,
            words,
            { root, cwd: folderOf(target), ...within },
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
        return { run: output.id, command: `${command} ${words.join(' ')}` };
      });
    },
  };
  const stop: ToolCall<{ run: string }, { stopped: boolean }> = {
    title: 'Stop a program that runs',
    arguments: args(
      { run: { type: 'string', description: 'The id the program was started under.', minLength: 1, maxLength: 80 } },
      ['run'],
    ),
    run: ({ run }, host) => ({ stopped: stopConsoled(host, run) }),
  };
  const run_program: ToolCall<{ configuration?: string; project?: string; seconds?: number }, RanFor> = {
    title: options.solution ? 'Run a project of the solution for the agent' : 'Run the project for the agent',
    arguments: args(
      {
        configuration: CONFIGURATION,
        seconds: {
          type: 'integer',
          description: `How long it may run before it is stopped, in seconds; ${RUN_S} where none is given.`,
          minimum: 1,
          maximum: MOST_RUN_S,
        },
        ...(options.solution
          ? {
              project: PROJECT,
            }
          : {}),
      },
      options.solution ? ['project'] : [],
    ),
    async run({ configuration, project, seconds = RUN_S }, host) {
      const { root, file } = placeOf(host);
      const target = options.solution ? joined(folderOf(file), ...(project ?? '').split(/[\\/]/)) : file;
      const words = ['run', '--project', target, '-c', await configurationOf(host, configuration)];
      return consoled(host, runOutput(options.solution ? project : undefined), async output => {
        const { io, command, within } = heard(await sdkOf(host, tool), output);
        try {
          return await ranFor(io, command, words, { root, cwd: folderOf(target), ...within }, seconds);
        } catch (error) {
          throw missing(error);
        }
      });
    },
    agent: {
      description: `Builds and runs ${options.solution ? 'a project of the solution' : 'the program of the project'} with dotnet run until it ends, or until its time is up, when it is stopped, and says what it wrote and how it ended. A program that waits for a person, as a window does, runs until its time is up.`,
      meta: {
        title: options.solution ? 'Run a project of the solution' : 'Run the program',
        effect: { does: 'changes', repeatable: false },
        examples: options.solution
          ? [{ project: 'src/Atlas.Grid.Desktop/Atlas.Grid.Desktop.csproj' }]
          : [{ seconds: 20 }],
      },
      said: (ran, given) =>
        ranSaid(ran, options.solution ? (given.project ?? 'The project') : 'The program', given.seconds ?? RUN_S),
    },
  };
  const discover: ToolCall<TestsAsked, Discovered> = {
    title: options.solution ? 'Find the tests of the solution' : 'Find the tests of the project',
    arguments: args(TESTS_ASKED),
    async run(_, host) {
      const { file } = placeOf(host, false);
      const io = host.io(tool);
      const folder = folderOf(file);
      if (!options.solution) {
        const one = await testsOf(io, file, folder);
        return { projects: one ? [one] : [] };
      }
      const solution = readSlnx(decoded(await io.files.read(file)));
      const projects: TestProject[] = [];
      for (const project of solution.projects) {
        const one = await testsOf(io, joined(folder, ...project.path.split('/')), folder);
        if (one) {
          projects.push(one);
        }
      }
      return { projects };
    },
    agent: {
      description: `Lists the xUnit tests of ${what} without running them, as the source says them, each by the name test takes, with its file and line and whether it is skipped.`,
      meta: {
        title: `List the tests of ${what}`,
        effect: { does: 'reads' },
        when: 'Use it to find the names of the tests to run, or whether something has a test at all.',
      },
      said: ({ projects }, asked) => testsSaid(projects, what, asked),
    },
  };
  /* the agent's debugging builds the project in Debug first, as the page does */
  const targetIn = (host: ToolServiceHost, project: unknown): { root: string; file: string } => {
    const { root, file } = placeOf(host);
    return {
      root,
      file: options.solution ? joined(folderOf(file), ...partsBelow(typeof project === 'string' ? project : '')) : file,
    };
  };
  const builtInDebug = async (host: ToolServiceHost, project: unknown): Promise<string | undefined> => {
    const { root, file } = targetIn(host, project);
    const built = await buildOf(host, root, file, 'Debug');
    return built.ok ? undefined : builtSaid(built, 'The project');
  };
  return {
    build,
    test,
    run: start,
    stop,
    discover,
    run_program,
    ...consoleCalls(what),
    ...dotnetDebugCalls(tool, {
      build: builtInDebug,
      target: targetIn,
      ...(options.solution ? { project: PROJECT } : {}),
      ...(options.debuggerOf ? { debuggerOf: options.debuggerOf } : {}),
    }),
  };
}
