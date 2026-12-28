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
import type { AgentParameters } from '../../../../core/platform/service/agent';
import type { ToolCall, ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolCallIo, ToolDeclaring, ToolServiceHost } from '../../../../core/platform/service/tool-service';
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
  type ConsoleShown,
} from '../../../ide/ide-console/0.0.1/public';
import { crateNameOf, isGlob, workspaceHolds } from './cargo-toml';
import { readCargoToml, type CargoToml } from './read-cargo-toml';
import {
  blocksOf,
  buildSaid,
  cameToEnd,
  fullNameOf,
  partsOfName,
  refusalOf,
  resultsIn,
  runOf,
  type BuildDiagnostic,
  type BuildSaid,
  type TestResult,
  type TestRun,
} from './results';
import { binaryOf, docsOf, moduleOf, targetsOf, type CargoTarget } from './targets';
import { cargoOf, profileFor, PROFILES, type Cargo, type Profile } from './settings';
import { testsInSource, type SourceTest } from './tests-source';

export { PROFILES, type Profile } from './settings';

/** What a build or a check came to. */
export interface Built {
  readonly ok: boolean;
  readonly code: number;
  readonly diagnostics: readonly BuildDiagnostic[];
  /* what it wrote for a person, its last lines */
  readonly tail: string;
}
/** What a run of tests came to: the build before it, and the results. */
export interface Tested extends Built {
  readonly run: TestRun;
}
/** A crate with tests, and the tests its files hold, by the path of its Cargo.toml from the item's folder. */
export interface TestCrate {
  readonly path: string;
  readonly name: string;
  readonly tests: readonly FoundTest[];
}
/** A test as the source says it, with its file from the item's folder. */
export interface FoundTest extends SourceTest {
  /* the target it is of and its path there, as its result is read back under (results.ts, fullNameOf) */
  readonly fullName: string;
  readonly file: string;
}
/** What a workspace or a crate holds of tests. */
export interface Discovered {
  readonly crates: readonly TestCrate[];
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
const LONG_MS = 30 * 60_000;
/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 200;

const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});
const PROFILE = {
  type: 'string',
  enum: [...PROFILES],
  description:
    'The profile it is built in: debug, which builds fast, or release, which runs fast; where none is given, the default of the Rust settings.',
} as const;

/* the words for what cannot be done here */
const NO_PROGRAMS =
  'Building, running and testing need Plicea on your own computer with Rust: the online version runs no programs.';
const NO_FILES =
  'Finding the tests needs Plicea on your own computer: the online version reads no folders of Rust files.';
const NO_CARGO =
  'cargo cannot be found: install Rust from https://rustup.rs and start Plicea again, or name where it is in Settings > Tools > Rust.';

/* the folder of a file, and a path joined to it, with the separators the path already has */
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
const slashed = (path: string): string => path.replaceAll('\\', '/');
/* with each .. taken with the folder before it, as a member may be beside the workspace */
const joined = (folder: string, ...parts: string[]): string => {
  const whole = slashed(folder).split('/');
  for (const part of parts.flatMap(one => slashed(one).split('/'))) {
    if (part === '..') {
      whole.pop();
    } else if (part && part !== '.') {
      whole.push(part);
    }
  }
  return whole.join(separatorOf(folder));
};
const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();
/* a path as a path from the folder of the item, with forward slashes, so that a page finds the item it is about; one
   outside that folder keeps its whole path */
const fromFolder = (folder: string, path: string): string => {
  const base = `${slashed(folder).replace(/\/$/, '')}/`;
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};
const isWhole = (path: string): boolean => /^(?:[a-z]:)?[\\/]/i.test(path);
const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* where the item's file is and what may be run there; refused where the program runs none */
function placeOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}
/* a refusal of cargo in the words that say what to do */
const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_CARGO) : error;
/* what a command of cargo answered, refused in words where cargo is not there */
async function ranCargo({ io, command, within }: Cargo, root: string, cwd: string, words: readonly string[]) {
  try {
    const ran = await io.run(command, words, { root, cwd, timeoutMs: LONG_MS, ...within });
    if (ran.code !== 0 && /ENOENT|not recognized/i.test(ran.err) && !ran.out) {
      throw new Error(NO_CARGO);
    }
    return ran;
  } catch (error) {
    throw missing(error);
  }
}
/* cargo, whose commands write to an output of the console as well: of what it writes for a program to read what the
   compiler says in it for a person, and what it writes as errors while it builds as none */
const heard = (cargo: Cargo, output: ConsoleOutput): Cargo => ({
  ...cargo,
  io: output.io(cargo.io, {
    shown: (line, err) => {
      if (err) {
        return { text: line, err: /^\s*error\b/.test(line) };
      }
      return line.startsWith('{"reason":') ? buildSaid(line).rendered.trimEnd() || undefined : line;
    },
  }),
});
/** What the console calls the output of a program, of the item or of a crate of it by the path of its Cargo.toml. */
export const programOutput = (program: string, crate?: string): { readonly key: string; readonly label: string } => {
  const folder = crate?.replace(/[\\/]?Cargo\.toml$/, '');
  return { key: `run ${folder ? `${folder} ` : ''}${program}`, label: `Run ${program}` };
};
/* the folder of the item as cargo names it, with every link followed, and the one the compiler names files from: that of
   the workspace the item is in, which may be above it */
async function seenBy(cargo: Cargo, root: string, folder: string): Promise<{ folder: string; from: string }> {
  const plain = ['locate-project', '--message-format', 'plain'];
  const own = await ranCargo(cargo, root, folder, plain);
  const top = await ranCargo(cargo, root, folder, [...plain, '--workspace']);
  const here = own.code === 0 && own.out.trim() ? folderOf(own.out.trim()) : folder;
  return { folder: here, from: top.code === 0 && top.out.trim() ? folderOf(top.out.trim()) : here };
}
/* the diagnostics of a build with each file from the item's folder, and cargo's own refusal where there are none */
function diagnosticsIn(
  folder: string,
  from: string,
  said: BuildSaid,
  ran: { code: number; err: string },
): BuildDiagnostic[] {
  const found = said.diagnostics.map(one =>
    one.file ? { ...one, file: fromFolder(folder, isWhole(one.file) ? one.file : joined(from, one.file)) } : one,
  );
  const refused = ran.code !== 0 && !found.some(one => one.severity === 'error') ? refusalOf(ran.err) : null;
  return refused ? [...found, refused] : found;
}
const profiled = (profile: Profile): string[] => (profile === 'release' ? ['--release'] : []);

/* the most files a crate is read for, so that a walk of a huge folder ends */
const MOST_FILES = 4000;
/* the files of Rust under a folder, by their whole paths */
async function rustFilesIn(io: ToolCallIo, folder: string, found: string[] = []): Promise<string[]> {
  for (const one of await io.files.list(folder).catch(() => [])) {
    if (found.length >= MOST_FILES) {
      return found;
    }
    if (one.folder) {
      await rustFilesIn(io, joined(folder, one.name), found);
    } else if (one.name.endsWith('.rs')) {
      found.push(joined(folder, one.name));
    }
  }
  return found;
}

/** A crate of an item: the folder of its Cargo.toml, and what that holds. */
interface Held {
  readonly folder: string;
  readonly read: CargoToml;
}
/* a crate by the folder it is in; none where no Cargo.toml is there */
async function crateIn(io: ToolCallIo, folder: string): Promise<Held | null> {
  const text = await io.files.read(joined(folder, 'Cargo.toml')).then(decoded, () => null);
  return text === null ? null : { folder, read: readCargoToml(text) };
}
/* the folders a glob of members may stand for: each below the part before its first *, as deep as it is */
async function foldersOf(io: ToolCallIo, folder: string, path: string): Promise<string[]> {
  if (!isGlob(path)) {
    return [path];
  }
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
/* the crates of an item: the package of its own Cargo.toml and, of a workspace, those of its members */
async function cratesOf(io: ToolCallIo, file: string, solution: boolean): Promise<Held[]> {
  const top = await crateIn(io, folderOf(file));
  if (!top) {
    throw new Error(`${file} cannot be read.`);
  }
  const found = top.read.package ? [top] : [];
  const { workspace } = top.read;
  if (!solution || !workspace) {
    return found;
  }
  const folders = await Promise.all(workspace.members.map(one => foldersOf(io, top.folder, one.path)));
  for (const path of new Set(folders.flat())) {
    const one = workspaceHolds(workspace, path) ? await crateIn(io, joined(top.folder, path)) : null;
    if (one?.read.package && !found.some(other => other.folder === one.folder)) {
      found.push(one);
    }
  }
  return found;
}
/* the targets of a crate and the files of Rust they are made of, by their paths from its folder */
async function targetsIn(io: ToolCallIo, held: Held): Promise<{ targets: CargoTarget[]; files: string[] }> {
  const folders = await Promise.all(['src', 'tests'].map(one => rustFilesIn(io, joined(held.folder, one))));
  const files = folders.flat().map(one => fromFolder(held.folder, one));
  return { targets: targetsOf(held.read, files, held.folder), files };
}

/** The tests of a crate as its files say them, by the text of each file from the crate's folder: the crate of the
    service, which reads the folder, and that of a page, which reads the hierarchy. */
export function testsOfCrate(
  read: CargoToml,
  path: string,
  texts: ReadonlyMap<string, string>,
  toItem: (file: string) => string,
): FoundTest[] {
  const name = crateNameOf(read, path);
  const targets = targetsOf(read, [...texts.keys()], path);
  return [...texts].flatMap(([file, text]) => {
    const at = moduleOf(targets, file);
    return at
      ? testsInSource(text).map(one => {
          const test = [...at.modules, one.name].join('::');
          return { ...one, name: test, fullName: fullNameOf(binaryOf(name, at.target), test), file: toItem(file) };
        })
      : [];
  });
}

/* the words that choose one target, and those that run only the tests named */
const targetOf = (one: { kind: CargoTarget['kind']; name: string }): string[] =>
  one.kind === 'lib' ? ['--lib'] : [`--${one.kind}`, one.name];
const exactly = (names: readonly string[]): string[] => (names.length ? ['--', '--exact', ...names] : []);
/* whether a result is of a test of the documentation */
const isDocs = (one: TestResult): boolean => partsOfName(one.name).binary === docsOf(one.crate);

/* a program to start, as the pages and the agent name it */
interface GivenProgram {
  readonly program: string;
  readonly crate?: string;
  readonly profile?: Profile;
  readonly arguments?: readonly string[];
}
/* what the agent is told of a run of tests: of one that failed, what it wrote with its panic */
const saidOf = (tested: Tested, what: string): string =>
  testedSaid(
    {
      ...tested,
      run: { ...tested.run, results: tested.run.results.map(one => ({ ...one, stack: one.output ?? one.place })) },
    },
    what,
  );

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
  const making = (word: 'build' | 'check', title: string): ToolCall<{ profile?: Profile }, Built> => ({
    title: `${title} ${what}`,
    arguments: args({ profile: PROFILE }),
    async run({ profile }, host) {
      const { root, file } = placeOf(host);
      const cargo = await cargoOf(host, tool);
      const release = profiled(await profileFor(host, profile));
      const { folder, from } = await seenBy(cargo, root, folderOf(file));
      const words = [word, ...every, ...release, '--message-format=json'];
      const ran = await consoled(host, { key: word, label: title }, output =>
        ranCargo(heard(cargo, output), root, folder, words),
      );
      const said = buildSaid(ran.out);
      return {
        ok: ran.code === 0,
        code: ran.code,
        diagnostics: diagnosticsIn(folder, from, said, ran),
        tail: tailOf(`${said.rendered}\n${ran.err}`),
      };
    },
    agent: {
      description:
        word === 'build'
          ? `Builds ${what} with cargo build and says what the compiler found wrong, by file and line.`
          : `Checks ${what} with cargo check, which finds what a build would without making the programs, and says what is wrong, by file and line.`,
      meta: {
        title: `${title} ${what}`,
        effect: { does: 'changes', repeatable: true },
        when:
          word === 'build'
            ? 'Use it where the programs themselves are needed; to find out whether a change compiles, check is faster.'
            : 'Use it after a change to the code, to find out whether it compiles.',
      },
      said: built =>
        word === 'check' && built.ok && !built.diagnostics.length
          ? `${What} compiles: nothing is wrong.`
          : builtSaid(built, What),
    },
  });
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

/* what cargo writes as errors while it builds what it will run, which is none */
const isProgress = (line: string): boolean =>
  /^\s*(?:[A-Z][a-z]+ing|Finished|Compiled|Downloaded|Locked|Fresh)\s/.test(line);
const PROGRESS: ConsoleShown = { shown: (line, err) => ({ text: line, err: err && !isProgress(line) }) };
/* a result with the place it panicked at from the item's folder */
function placed(result: TestResult, folder: string, from: string): TestResult {
  const place = result.place;
  return place ? { ...result, place: fromFolder(folder, isWhole(place) ? place : joined(from, place)) } : result;
}
