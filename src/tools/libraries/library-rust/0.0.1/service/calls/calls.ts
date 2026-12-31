/* What the pages of the Rust tools ask their service (etalii.adp spec 119, tool calls): building and checking a
   workspace or a crate, running its tests, and starting and stopping one of its programs, each with the cargo of the
   computer the program runs on, through ide-io (the tool declares cargo in its io.commands), as RustRover and
   rust-analyzer start the same commands. What the compiler finds wrong comes back as its diagnostics, which the pages list
   in the Problems; what the tests came to comes back from what the test harness of Rust writes, target by target, so
   that each result is known to be of its crate; what a running program says shows in the Console tool window line by
   line (ide-console), with how it ended. The agent a person set builds, checks and tests with the same calls, and runs a program until it
   ends or its time is up (run_program).

   The online version runs no programs, and a program without Rust cannot: both are said in words that tell a person
   what to do. Nothing here reads a disk or starts a process itself. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import type { ToolDeclaring, ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import {
  MOST_RUN_S,
  RUN_S,
  ranFor,
  ranSaid,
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
import { crateNameOf } from '../../cargo-toml';
import {
  blocksOf,
  buildSaid,
  cameToEnd,
  fullNameOf,
  partsOfName,
  resultsIn,
  runOf,
  type TestResult,
} from '../../results';
import { binaryOf, docsOf } from '../../targets';
import { cargoOf, profileFor, type Profile } from '../../settings';
import { type Tested, type StartedRun, EXITED, type RunExited, type Discovered, type TestCrate } from './results';
import {
  joined,
  fromFolder,
  PROFILE,
  args,
  placeOf,
  profiled,
  seenBy,
  folderOf,
  ranCargo,
  heard,
  diagnosticsIn,
  tailOf,
  placed,
  crateIn,
  exactly,
  targetOf,
  slashed,
  isDocs,
  programOutput,
  PROGRESS,
  missing,
  cratesOf,
  decoded,
} from './cargo';
import { saidOf, type GivenProgram, testsOfCrate } from './tests';
import { targetsIn } from './targets-in';
import { makingOf } from './making';

export { PROFILES, type Profile } from '../../settings';

/** The calls of a tool whose item is a Cargo.toml: build, check, test, run, stop and discover, and running a program for
    the agent. */
export function cargoCalls(tool: ToolDeclaring, options: { readonly solution: boolean }): ToolCalls {
  const what = options.solution ? 'the workspace' : 'the crate';
  const What = options.solution ? 'The workspace' : 'The crate';
  const every = options.solution ? ['--workspace'] : [];
  const PROGRAM: AgentParameters['properties'] = {
    program: {
      type: 'string',
      description: 'The program to run, by the name of its target, as the crate for its src/main.rs.',
      minLength: 1,
      maxLength: 200,
    },
    profile: PROFILE,
    ...(options.solution
      ? {
          crate: {
            type: 'string',
            description:
              "The crate whose program it is, by the path of its Cargo.toml from the workspace's folder; the workspace's own package where none is given.",
            minLength: 1,
            maxLength: 400,
          },
        }
      : {}),
  };
  const making = makingOf(tool, { what, What, every });
  /* runs the tests, whose commands write to one output of the console */
  const tested = async (
    { tests, profile }: { readonly tests: readonly string[]; readonly profile?: Profile | undefined },
    host: ToolServiceHost,
    output: ConsoleOutput,
  ): Promise<Tested> => {
    const { root, file } = placeOf(host);
    const cargo = await cargoOf(host, tool);
    const { io } = cargo;
    const release = profiled(await profileFor(host, profile));
    const { folder, from } = await seenBy(cargo, root, folderOf(file));
    /* built first, so that what does not compile is told as a build's, and the targets with tests are known */
    const built = await ranCargo(heard(cargo, output), root, folder, [
      'test',
      '--no-run',
      ...every,
      ...release,
      '--message-format=json',
    ]);
    const said = buildSaid(built.out);
    const diagnostics = diagnosticsIn(folder, from, said, built);
    const wrote = [said.rendered, built.err];
    if (built.code !== 0) {
      return { ok: false, code: built.code, diagnostics, tail: tailOf(wrote.join('\n')), run: runOf([]) };
    }
    const asked = new Map<string, string[]>();
    for (const name of tests) {
      const { binary, test: one } = partsOfName(name);
      asked.set(binary, [...(asked.get(binary) ?? []), one]);
    }
    const results: TestResult[] = [];
    let ms = 0;
    let code = 0;
    const came = (wrote: string, of: { binary: string; path: string; crate: string }): void => {
      const run = resultsIn(wrote, of);
      results.push(...run.results.map(result => placed(result, folder, from)));
      ms += run.ms;
    };
    /* a program of tests that ended before it told its results says why in what it wrote as errors */
    const ended = (binary: string): void => {
      diagnostics.push({
        severity: 'error',
        code: '',
        message: `The tests of ${binary} ended before they were done; the output says why.`,
      });
    };
    const ran = async (words: readonly string[], cwd = folder) => {
      if (output.stopped()) {
        return { code: 1, out: '', err: '' };
      }
      const one = await ranCargo(heard(cargo, output), root, cwd, ['test', ...words]);
      code ||= one.code;
      wrote.push(one.out.trim(), ...(one.code === 0 ? [] : [one.err.trim()]));
      return one;
    };
    /* the crate of each Cargo.toml, by its path from the item's folder and its name */
    const crates = new Map<string, { path: string; crate: string }>();
    for (const manifest of new Set([...said.tests.map(one => one.manifest), ...said.documented])) {
      const cwd = folderOf(manifest);
      const crate = crateNameOf((await crateIn(io, cwd))?.read ?? {}, cwd);
      crates.set(manifest, { path: fromFolder(folder, joined(cwd, 'Cargo.toml')), crate });
    }
    const ofManifest = (manifest: string) => crates.get(manifest) ?? { path: manifest, crate: '' };
    const targets = said.tests.map(one => {
      const of = ofManifest(one.manifest);
      return { ...one, ...of, binary: binaryOf(of.crate, one) };
    });
    const chosen = targets.filter(one => !tests.length || asked.has(one.binary));
    if (chosen.length) {
      /* all of them at once, so that each is built with the features the workspace has together; those of the name of
           one that is asked for in another crate run too, and are left out */
      const names = [...new Set(chosen.flatMap(one => asked.get(one.binary) ?? []))];
      const all = await ran([...every, '--tests', ...release, '--no-fail-fast', ...exactly(names)]);
      const blocks = blocksOf(all.out, all.err);
      for (const one of chosen) {
        const block = blocks
          ? blocks.find(other => other.program === one.program)?.output
          : (await ran([...targetOf(one), ...release, ...exactly(asked.get(one.binary) ?? [])], folderOf(one.manifest)))
              .out;
        came(block ?? '', one);
        if (block !== undefined && !cameToEnd(block) && /^running \d+ test/m.test(block)) {
          ended(one.binary);
        }
      }
    }
    /* the tests of the documentation, whose names hold the file they are in from the root of the workspace; cargo hands
         a name with spaces on as several, so all of them run where one is asked for */
    const documented = said.documented.map(manifest => ({ manifest, ...ofManifest(manifest) }));
    if (documented.some(one => !tests.length || asked.has(docsOf(one.crate)))) {
      const { out } = await ran([...every, '--doc', ...release, '--no-fail-fast']);
      const { results: found, ms: took } = resultsIn(out, { binary: '', path: '', crate: '' });
      ms += took;
      for (const result of found) {
        const { test: name } = partsOfName(result.name);
        const file = joined(from, name.replace(/ - .*$/, ''));
        const of = documented
          .filter(one => slashed(file).startsWith(`${slashed(folderOf(one.manifest))}/`))
          .sort((a, b) => b.manifest.length - a.manifest.length)
          .at(0);
        if (of) {
          const { path, crate } = of;
          results.push(placed({ ...result, name: fullNameOf(docsOf(crate), name), path, crate }, folder, from));
        }
      }
    }
    const wanted = new Set(tests);
    const kept = tests.length ? results.filter(one => wanted.has(one.name) || isDocs(one)) : results;
    return { ok: code === 0, code, diagnostics, tail: tailOf(wrote.join('\n')), run: runOf(kept, ms) };
  };
  const test: ToolCall<{ tests?: string[]; profile?: Profile }, Tested> = {
    title: `Run the tests of ${what}`,
    arguments: args({
      tests: {
        type: 'array',
        description:
          'The full names of the tests to run, each its target and its path with a space between; every test where none is given.',
        items: { type: 'string', minLength: 1, maxLength: 400 },
        maxItems: 500,
      },
      profile: PROFILE,
    }),
    run: ({ tests = [], profile }, host) =>
      consoled(host, { key: 'test', label: 'Tests' }, output => tested({ tests, profile }, host, output)),
    agent: {
      description: `Runs the tests of ${what} with cargo test, all of them or those named, and says how many passed and why each that failed failed.`,
      meta: { title: `Run the tests of ${what}`, effect: { does: 'changes' } },
      said: done => saidOf(done, what),
    },
  };
  /* a program ready to start: the cargo that builds and runs it, in the folder of its crate */
  const ready = async (given: GivenProgram, host: ToolServiceHost) => {
    const { root, file } = placeOf(host);
    const folder = options.solution && given.crate ? folderOf(joined(folderOf(file), given.crate)) : folderOf(file);
    const io = host.io(tool);
    const held = await crateIn(io, folder);
    if (!held) {
      throw new Error(`${folder} has no Cargo.toml.`);
    }
    const programs = (await targetsIn(io, held)).targets.filter(one => one.kind === 'bin').map(one => one.name);
    if (!programs.includes(given.program)) {
      throw new Error(
        `${crateNameOf(held.read, folder)} has no program called ${given.program}. ${programs.length ? `Its programs are: ${programs.join(', ')}.` : 'It has no programs.'}`,
      );
    }
    const cargo = await cargoOf(host, tool);
    const words = ['run', '--bin', given.program, ...profiled(await profileFor(host, given.profile))];
    const own = given.arguments ?? [];
    return {
      io,
      cargo,
      words: own.length ? [...words, '--', ...own] : words,
      within: { root, cwd: folder, ...cargo.within },
      command: `${cargo.command} ${words.join(' ')} (${crateNameOf(held.read, folder)})`,
    };
  };
  const start: ToolCall<GivenProgram, StartedRun> = {
    title: options.solution ? 'Run a program of the workspace' : 'Run a program of the crate',
    arguments: args(PROGRAM, ['program']),
    async run(given, host) {
      const { io, cargo, words, within, command } = await ready(given, host);
      return consoledOn(host, programOutput(given.program, given.crate), async (output, ended) => {
        try {
          await output.io(io, PROGRESS).start(cargo.command, words, within, {
            out: () => undefined,
            exit: code => {
              ended(code);
              host.push(EXITED, { run: output.id, code } satisfies RunExited);
            },
          });
        } catch (error) {
          throw missing(error);
        }
        return { run: output.id, command };
      });
    },
  };
  const run_program: ToolCall<GivenProgram & { readonly seconds?: number }, RanFor> = {
    title: options.solution ? 'Run a program of the workspace and wait' : 'Run a program of the crate and wait',
    arguments: args(
      {
        ...PROGRAM,
        arguments: {
          type: 'array',
          description: 'What the program is given on its command line, one text for each word.',
          items: { type: 'string', maxLength: 1000 },
          maxItems: 100,
        },
        seconds: {
          type: 'integer',
          description: `How long it may run, building it included, before it is stopped: ${RUN_S} seconds where none is given.`,
          minimum: 1,
          maximum: MOST_RUN_S,
        },
      },
      ['program'],
    ),
    async run({ seconds = RUN_S, ...given }, host) {
      const { io, cargo, words, within } = await ready(given, host);
      return consoled(host, programOutput(given.program, given.crate), async output => {
        try {
          return await ranFor(output.io(io, PROGRESS), cargo.command, words, within, seconds);
        } catch (error) {
          throw missing(error);
        }
      });
    },
    agent: {
      description: `Builds a program of ${what} and runs it until it ends, or until its time is up, when it is stopped, and says what it wrote and how it ended. A server runs until its time is up.`,
      meta: {
        title: `Run a program of ${what}`,
        effect: { does: 'changes', repeatable: false },
        when: 'Build first where the program was not built yet, so that building does not take its time.',
        examples: [{ program: 'service', arguments: ['--help'], seconds: 10 }],
      },
      said: (ran, given) => ranSaid(ran, `The program ${given.program}`, given.seconds ?? RUN_S),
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
  const discover: ToolCall<TestsAsked, Discovered> = {
    title: `Find the tests of ${what}`,
    arguments: args(TESTS_ASKED),
    async run(_, host) {
      const { file } = placeOf(host, false);
      const io = host.io(tool);
      const folder = folderOf(file);
      const crates: TestCrate[] = [];
      for (const one of await cratesOf(io, file, options.solution)) {
        const texts = new Map<string, string>();
        for (const source of (await targetsIn(io, one)).files) {
          texts.set(source, await io.files.read(joined(one.folder, source)).then(decoded, () => ''));
        }
        const tests = testsOfCrate(one.read, one.folder, texts, source =>
          fromFolder(folder, joined(one.folder, source)),
        );
        if (tests.length) {
          const path = fromFolder(folder, joined(one.folder, 'Cargo.toml'));
          crates.push({ path, name: crateNameOf(one.read, one.folder), tests });
        }
      }
      return { crates };
    },
    agent: {
      description: `Lists the tests of ${what} without running them, as the source says them, each by the name test takes, with its file and line and whether it is skipped.`,
      meta: {
        title: `List the tests of ${what}`,
        effect: { does: 'reads' },
        when: 'Use it to find the names of the tests to run, or whether something has a test at all.',
      },
      said: ({ crates }, asked) => testsSaid(crates, what, asked),
    },
  };
  return {
    build: making('build', 'Build'),
    check: making('check', 'Check'),
    test,
    run: start,
    stop,
    discover,
    run_program,
    ...consoleCalls(what),
  };
}
