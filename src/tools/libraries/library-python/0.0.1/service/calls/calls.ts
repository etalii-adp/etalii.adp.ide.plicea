/* What the pages of the Python tools ask their service (etalii.adp spec 119, tool calls): installing a project or a
   workspace into its virtual environment (environment.ts), compiling its code, finding and running its tests with
   pytest, and starting and stopping one of its programs, each with the Python of the computer the program runs on,
   through ide-io, as PyCharm and Visual Studio Code start the same. Which Python that is, is the person's to set
   (settings.ts). Whatever runs code of the project installs it first where it is not, as a person would.

   Python has no build: compiling finds what cannot run at all, by the compiler of Python itself, and, for a project that
   sets up mypy ([tool.mypy]) and has it installed, what its types say is wrong. What is found comes back as diagnostics,
   which the pages list in the Problems; what a running program writes shows in the Console tool window line by line
   (ide-console), with how it ended.

   The online version runs no programs, and a program without Python cannot: both are said in words that tell a person
   what to do. Nothing here reads a disk or starts a process itself. */
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import {
  MOST_RUN_S,
  RUN_S,
  builtSaid,
  debugCalls,
  ranFor,
  ranSaid,
  testedSaid,
  type RanFor,
  testsSaid,
  TESTS_ASKED,
  type TestsAsked,
} from '../../../../../ide/ide-debug/0.0.1/public';
import {
  consoleCalls,
  consoled,
  consoledOn,
  stopConsoled,
  type ConsoleOutput,
} from '../../../../../ide/ide-console/0.0.1/public';
import { pythonLauncher } from '../../debugging/debug';
import { having, installed, pythonFor, type Python } from '../../environment';
import { filesIn, programArguments, programIn, type GivenProgram } from '../../programs';
import { fromFolder, joined, textAt } from '../../paths';
import { projectNameOf } from '../../pyproject';
import {
  fullNameOf,
  partsOfName,
  resultsOf,
  runOf,
  testOfCase,
  toldIn,
  type CodeDiagnostic,
  type TestResult,
  type ToldTests,
} from '../../results';
import { COMPILE, HAS, TEST } from '../../scripts';
import { settledFor } from '../../settings';
import { wordsOfProgram } from '../../targets';
import { isTestFile, testsInSource } from '../../tests-source';
import {
  type Built,
  type Tested,
  type StartedRun,
  EXITED,
  type RunExited,
  type Discovered,
  type TestProject,
  type FoundTest,
} from './results';
import {
  args,
  placeOf,
  tailOf,
  beforeMark,
  LONG_MS,
  writtenOf,
  projectsIn,
  typesOf,
  othersOf,
  namedOf,
  NO_TESTS,
  programOutput,
} from './python';

/** The calls of a tool whose item is a pyproject.toml: install, compile, test, run, stop, discover, and debugging. */
export function pythonCalls(tool: ToolDeclaring, options: { readonly solution: boolean }): ToolCalls {
  const { solution } = options;
  const what = solution ? 'the Python solution' : 'the Python project';
  const install: ToolCall<Record<string, never>, Built> = {
    title: `Install ${what}`,
    arguments: args({}),
    async run(_, host) {
      const { root, folder } = placeOf(host);
      const settled = await settledFor(host, tool);
      const done = await consoled(host, { key: 'install', label: 'Install' }, output =>
        installed(settled, root, folder, output),
      );
      return { ok: done.ok, code: done.code, diagnostics: [], tail: tailOf(done.output) };
    },
    agent: {
      description: `Installs ${what} and what it depends on into its virtual environment (.venv), with uv or pip, and says what they wrote. Compiling, testing and running do this first where there is no .venv yet; use it after a change of the dependencies.`,
      meta: { title: `Install ${what}`, effect: { does: 'changes', repeatable: true } },
      said: built => (built.ok ? `Installed.\n${built.tail}` : `The install failed.\n${built.tail}`),
    },
  };
  /* compiles the code, and checks its types where the project sets that up, which write to one output of the console */
  const compiled = async (host: ToolServiceHost, output: ConsoleOutput): Promise<Built> => {
    const { root, folder } = placeOf(host);
    const python = await pythonFor(host, tool, root, folder, output);
    const { io, command, within } = python;
    const ran = await output
      .io(io, { shown: beforeMark, called: 'python (compiles every Python file)' })
      .run(command, ['-c', COMPILE], { root, cwd: folder, timeoutMs: LONG_MS, ...within });
    const { told: answer, rest } = toldIn(ran.out);
    const told = answer as { files: number; diagnostics: CodeDiagnostic[] } | undefined;
    if (!told) {
      throw new Error(`Python did not compile the code: ${tailOf(`${ran.out}\n${ran.err}`)}`);
    }
    const diagnostics = [...told.diagnostics];
    for (const one of diagnostics) {
      output.write(writtenOf(one), one.severity === 'error');
    }
    output.write(`Compiled ${told.files} Python files.`);
    const said = [python.said, rest.trim(), ran.err.trim(), `Compiled ${told.files} Python files.`];
    /* the types are read once the code can be */
    const typed = told.diagnostics.some(one => one.severity === 'error')
      ? []
      : (await projectsIn(io, folder, solution)).filter(one => one.read.typed);
    if (typed.length && (await io.run(command, ['-c', HAS, 'mypy'], { root, ...within })).code === 0) {
      const checked = await Promise.all(typed.map(one => typesOf(python, root, folder, one, output)));
      for (const one of checked.flatMap(each => each.found)) {
        /* a project beside the one it is of reads the same files */
        if (
          !diagnostics.some(
            other => other.file === one.file && other.line === one.line && other.message === one.message,
          )
        ) {
          diagnostics.push(one);
        }
      }
      said.push(...checked.map(one => one.said), 'Checked the types with mypy.');
    }
    const failed = diagnostics.some(one => one.severity === 'error');
    return { ok: !failed, code: failed ? 1 : 0, diagnostics, tail: tailOf(said.filter(Boolean).join('\n')) };
  };
  const compile: ToolCall<Record<string, never>, Built> = {
    title: `Compile ${what}`,
    arguments: args({}),
    run: (_, host) => consoled(host, { key: 'compile', label: 'Compile' }, output => compiled(host, output)),
    agent: {
      description: `Compiles every Python file of ${what} without running it, and checks its types with mypy where its pyproject.toml sets that up, and says what is wrong, by file and line.`,
      meta: {
        title: `Compile ${what}`,
        effect: { does: 'changes', repeatable: true },
        when: 'Use it after a change to the code, to find out whether it can run.',
      },
      said: built => builtSaid(built, what.charAt(0).toUpperCase() + what.slice(1)),
    },
  };
  /* runs the tests of each project, whose pytest writes to one output of the console */
  const tested = async (tests: readonly string[], host: ToolServiceHost, output: ConsoleOutput): Promise<Tested> => {
    const { root, folder } = placeOf(host);
    const io = host.io(tool);
    const all = await projectsIn(io, folder, solution);
    const results: TestResult[] = [];
    const diagnostics: CodeDiagnostic[] = [];
    const said: string[] = [];
    let python: Python | undefined;
    let code = 0;
    for (const held of all) {
      const below = fromFolder(folder, held.folder);
      const files = (await filesIn(io, held.folder, othersOf(all, held))).filter(path =>
        isTestFile(path.slice(path.lastIndexOf('/') + 1)),
      );
      const chosen = tests.length ? namedOf(tests, below).filter(one => files.includes(partsOfName(one).file)) : files;
      if (!chosen.length || output.stopped()) {
        continue;
      }
      if (!python) {
        python = await having(host, tool, await pythonFor(host, tool, root, folder, output), root, 'pytest', output);
        said.push(python.said);
      }
      /* every test is found by pytest itself, by the settings of the project, in the folder of the project */
      const words = tests.length || (solution && held === all[0] && all.length > 1) ? chosen : [];
      const ran = await output
        .io(python.io, {
          shown: beforeMark,
          called: `pytest ${below || '.'}${tests.length ? ` (${words.length} named)` : ''}`,
        })
        .run(python.command, ['-c', TEST, '--rootdir', held.folder, '--color=no', ...words], {
          root,
          cwd: held.folder,
          timeoutMs: LONG_MS,
          ...python.within,
        });
      const { told: answer, rest } = toldIn(ran.out);
      const told = answer as ToldTests | undefined;
      said.push(rest.trim(), ran.err.trim());
      const fileOf = (path: string): string => fromFolder(folder, path);
      const names = new Set(tests);
      const mine = told ? resultsOf(told, below, fileOf) : [];
      results.push(...mine.filter(one => !tests.length || names.has(one.name) || names.has(testOfCase(one.name))));
      diagnostics.push(
        ...(told?.errors ?? []).map(one => ({
          severity: 'error' as const,
          code: 'pytest',
          message: `The tests cannot be read: ${one.message.trim().split('\n').at(-1) ?? ''}`,
          file: fileOf(one.file),
          line: Math.max(1, one.line),
        })),
      );
      if (ran.code !== 0 && ran.code !== NO_TESTS) {
        code = ran.code;
      }
    }
    if (!python) {
      said.push(tests.length ? 'None of those tests is there.' : 'It holds no files of tests (test_*.py).');
      output.write(said.at(-1) ?? '');
    }
    return {
      ok: code === 0,
      code,
      diagnostics,
      tail: tailOf(said.filter(Boolean).join('\n')),
      run: runOf(results),
    };
  };
  const test: ToolCall<{ tests?: string[] }, Tested> = {
    title: `Run the tests of ${what}`,
    arguments: args({
      tests: {
        type: 'array',
        description:
          'The full names of the tests to run, each its file from the folder of the item and its path there, joined by ::, as tests/test_readings.py::test_refuses_a_gap; every test where none is given.',
        items: { type: 'string', minLength: 1, maxLength: 1000 },
        maxItems: 2000,
      },
    }),
    run: ({ tests = [] }, host) =>
      consoled(host, { key: 'test', label: 'Tests' }, output => tested(tests, host, output)),
    agent: {
      description: `Runs the tests of ${what} with pytest, all of them or those named, and says how many passed and why each that failed failed.`,
      meta: {
        title: `Run the tests of ${what}`,
        effect: { does: 'changes' },
        examples: [{ tests: ['tests/test_readings.py::test_refuses_a_gap'] }],
      },
      said: done => testedSaid(done, what),
    },
  };
  /* a program ready to start: the Python of its project, and what it is given */
  const ready = async (given: GivenProgram, host: ToolServiceHost, output: ConsoleOutput) => {
    const { root, folder } = placeOf(host);
    const { held, program } = await programIn(host.io(tool), folder, given);
    const python = await pythonFor(host, tool, root, held.folder, output);
    return {
      python,
      words: [...wordsOfProgram(program), ...(given.arguments ?? [])],
      within: { root, cwd: held.folder, ...python.within },
      command: `${[program.name, ...(given.arguments ?? [])].join(' ')} (${projectNameOf(held.read, held.folder)}, ${python.command})`,
    };
  };
  const run: ToolCall<GivenProgram, StartedRun> = {
    title: solution ? 'Run a program of the solution or of one of its projects' : 'Run a program of the project',
    arguments: args(programArguments(solution), ['program']),
    run: (given, host) =>
      consoledOn(host, programOutput(given), async (output, ended) => {
        const { python, words, within, command } = await ready(given, host, output);
        await output.io(python.io).start(python.command, words, within, {
          out: () => undefined,
          exit: code => {
            ended(code);
            host.push(EXITED, { run: output.id, code } satisfies RunExited);
          },
        });
        return { run: output.id, command };
      }),
  };
  const stop: ToolCall<{ run: string }, { stopped: boolean }> = {
    title: 'Stop a program that runs',
    arguments: args(
      { run: { type: 'string', description: 'The id the program was started under.', minLength: 1, maxLength: 80 } },
      ['run'],
    ),
    run: ({ run: id }, host) => ({ stopped: stopConsoled(host, id) }),
  };
  const run_program: ToolCall<GivenProgram & { seconds?: number }, RanFor> = {
    title: solution ? 'Run a program of the solution for the agent' : 'Run a program of the project for the agent',
    arguments: args(
      {
        ...programArguments(solution),
        seconds: {
          type: 'integer',
          description: `How long it may run before it is stopped, in seconds; ${RUN_S} where none is given.`,
          minimum: 1,
          maximum: MOST_RUN_S,
        },
      },
      ['program'],
    ),
    run: ({ seconds = RUN_S, ...given }, host) =>
      consoled(host, programOutput(given), async output => {
        const { python, words, within } = await ready(given, host, output);
        return ranFor(output.io(python.io), python.command, words, within, seconds);
      }),
    agent: {
      description: `Runs a program of ${what} until it ends, or until its time is up, when it is stopped, and says what it wrote and how it ended. A server runs until its time is up.`,
      meta: {
        title: solution ? 'Run a program of the Python solution' : 'Run a program of the Python project',
        effect: { does: 'changes', repeatable: false },
        examples: [{ program: 'main.py', arguments: ['--help'], seconds: 10 }],
      },
      said: (ran, given) => ranSaid(ran, `The program ${given.program}`, given.seconds ?? RUN_S),
    },
  };
  const discover: ToolCall<TestsAsked, Discovered> = {
    title: `Find the tests of ${what}`,
    arguments: args(TESTS_ASKED),
    async run(_, host) {
      const { folder } = placeOf(host, false);
      const io = host.io(tool);
      const all = await projectsIn(io, folder, solution);
      const projects: TestProject[] = [];
      for (const held of all) {
        const below = fromFolder(folder, held.folder);
        const tests: FoundTest[] = [];
        const files = await filesIn(io, held.folder, othersOf(all, held));
        for (const path of files.filter(one => isTestFile(one.slice(one.lastIndexOf('/') + 1)))) {
          const file = fullNameOf(below, path);
          const text = (await textAt(io, joined(held.folder, path))) ?? '';
          tests.push(
            ...testsInSource(text).map(one => ({ ...one, file, fullName: fullNameOf(below, `${path}::${one.name}`) })),
          );
        }
        if (tests.length) {
          const path = below ? `${below}/pyproject.toml` : 'pyproject.toml';
          projects.push({ path, name: projectNameOf(held.read, held.folder), tests });
        }
      }
      return { projects };
    },
    agent: {
      description: `Lists the tests of ${what} without running them, as the source says them, each by the name test takes, with its file and line and whether it is skipped.`,
      meta: {
        title: `List the tests of ${what}`,
        effect: { does: 'reads' },
        when: 'Use it to find the names of the tests to run, or whether something has a test at all.',
      },
      said: ({ projects }, asked) => testsSaid(projects, what, asked),
    },
  };
  return {
    install,
    compile,
    test,
    run,
    stop,
    discover,
    run_program,
    ...consoleCalls(what),
    ...debugCalls(tool, pythonLauncher(tool, solution)),
  };
}
