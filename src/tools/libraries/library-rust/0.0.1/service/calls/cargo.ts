/* Runs Cargo, and finds the crates and the test files of a folder. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import { PROFILES, type Cargo, type Profile } from '../../settings';
import type { ToolServiceHost, ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import type { ConsoleOutput, ConsoleShown } from '../../../../../ide/ide-console/0.0.1/public';
import {
  buildSaid,
  type BuildSaid,
  type BuildDiagnostic,
  refusalOf,
  type TestResult,
  partsOfName,
} from '../../results';
import { type CargoToml, readCargoToml } from '../../read-cargo-toml';
import { isGlob, workspaceHolds } from '../../cargo-toml';
import { type CargoTarget, docsOf } from '../../targets';

/* how long a build or a run of tests may take before it is stopped */
const LONG_MS = 30 * 60_000;

/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 200;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

export const PROFILE = {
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

export const folderOf = (path: string): string =>
  path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

export const slashed = (path: string): string => path.replaceAll('\\', '/');

/* with each .. taken with the folder before it, as a member may be beside the workspace */
export const joined = (folder: string, ...parts: string[]): string => {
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

export const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();

/* a path as a path from the folder of the item, with forward slashes, so that a page finds the item it is about; one
   outside that folder keeps its whole path */
export const fromFolder = (folder: string, path: string): string => {
  const base = `${slashed(folder).replace(/\/$/, '')}/`;
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};

const isWhole = (path: string): boolean => /^(?:[a-z]:)?[\\/]/i.test(path);

export const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* where the item's file is and what may be run there; refused where the program runs none */
export function placeOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}

/* a refusal of cargo in the words that say what to do */
export const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_CARGO) : error;

/* what a command of cargo answered, refused in words where cargo is not there */
export async function ranCargo(
  { io, command, within }: Cargo,
  root: string,
  cwd: string,
  words: readonly string[],
): ReturnType<Cargo['io']['run']> {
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
export const heard = (cargo: Cargo, output: ConsoleOutput): Cargo => ({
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
export async function seenBy(cargo: Cargo, root: string, folder: string): Promise<{ folder: string; from: string }> {
  const plain = ['locate-project', '--message-format', 'plain'];
  const own = await ranCargo(cargo, root, folder, plain);
  const top = await ranCargo(cargo, root, folder, [...plain, '--workspace']);
  const here = own.code === 0 && own.out.trim() ? folderOf(own.out.trim()) : folder;
  return { folder: here, from: top.code === 0 && top.out.trim() ? folderOf(top.out.trim()) : here };
}

/* the diagnostics of a build with each file from the item's folder, and cargo's own refusal where there are none */
export function diagnosticsIn(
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

export const profiled = (profile: Profile): string[] => (profile === 'release' ? ['--release'] : []);

/* the most files a crate is read for, so that a walk of a huge folder ends */
const MOST_FILES = 4000;

/* the files of Rust under a folder, by their whole paths */
export async function rustFilesIn(io: ToolCallIo, folder: string, found: string[] = []): Promise<string[]> {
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
export interface Held {
  readonly folder: string;
  readonly read: CargoToml;
}

/* a crate by the folder it is in; none where no Cargo.toml is there */
export async function crateIn(io: ToolCallIo, folder: string): Promise<Held | null> {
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
export async function cratesOf(io: ToolCallIo, file: string, solution: boolean): Promise<Held[]> {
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

/* the words that choose one target, and those that run only the tests named */
export const targetOf = (one: { kind: CargoTarget['kind']; name: string }): string[] =>
  one.kind === 'lib' ? ['--lib'] : [`--${one.kind}`, one.name];

export const exactly = (names: readonly string[]): string[] => (names.length ? ['--', '--exact', ...names] : []);

/* whether a result is of a test of the documentation */
export const isDocs = (one: TestResult): boolean => partsOfName(one.name).binary === docsOf(one.crate);

/* what cargo writes as errors while it builds what it will run, which is none */
const isProgress = (line: string): boolean =>
  /^\s*(?:[A-Z][a-z]+ing|Finished|Compiled|Downloaded|Locked|Fresh)\s/.test(line);

export const PROGRESS: ConsoleShown = { shown: (line, err) => ({ text: line, err: err && !isProgress(line) }) };

/* a result with the place it panicked at from the item's folder */
export function placed(result: TestResult, folder: string, from: string): TestResult {
  const place = result.place;
  return place ? { ...result, place: fromFolder(folder, isWhole(place) ? place : joined(from, place)) } : result;
}
