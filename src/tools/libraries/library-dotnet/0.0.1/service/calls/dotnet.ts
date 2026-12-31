/* Runs the .NET SDK, and finds the source files and the tests of a folder. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { BuildDiagnostic } from '../../results';
import type { ToolServiceHost, ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import { projectNameOf } from '../../slnx.ts';
import type { Sdk } from '../../settings';
import type { TestProject, FoundTest } from './results';
import { isTestProject, readCsproj } from '../../csproj';
import { testsInSource } from '../../tests-source';
import type { ConsoleOutput } from '../../../../../ide/ide-console/0.0.1/public';

/* how long a build or a run of tests may take before it is stopped */
const BUILD_MS = 15 * 60_000;

/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 60;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

export const CONFIGURATION = {
  type: 'string',
  description:
    'The build type to build in, as Debug or Release; where none is given, the default of the .NET settings.',
  minLength: 1,
  maxLength: 60,
} as const;

export const PROJECT = {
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

export const folderOf = (path: string): string =>
  path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));

export const joined = (folder: string, ...parts: string[]): string => [folder, ...parts].join(separatorOf(folder));

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();

/* a diagnostic's file as a path from the folder of the item that was built, with forward slashes, so that a page finds
   the item it is about; one outside that folder keeps its whole path */
const fromFolder = (folder: string, path: string): string => {
  const slashed = (one: string) => one.replaceAll('\\', '/');
  const base = slashed(folder).replace(/\/$/, '') + '/';
  const whole = slashed(path);
  return whole.toLowerCase().startsWith(base.toLowerCase()) ? whole.slice(base.length) : whole;
};

export const relativeIn = (folder: string, found: readonly BuildDiagnostic[]): BuildDiagnostic[] =>
  found.map(one => (one.file ? { ...one, file: fromFolder(folder, one.file) } : one));

/* where the item's file is and what may be run there; refused where the program runs none */
export function placeOf(host: ToolServiceHost, programs = true): { root: string; file: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return where;
}

/* a refusal of dotnet in the words that say what to do */
export const missing = (error: unknown): unknown =>
  error instanceof Error && error.message.includes('ENOENT') ? new Error(NO_SDK, { cause: error }) : error;

/** What the console calls the output of the program of a project, which a solution names by its path. */
export const runOutput = (project?: string): { readonly key: string; readonly label: string } =>
  project
    ? { key: `run ${projectNameOf(project)}`, label: `Run ${projectNameOf(project)}` }
    : { key: 'run', label: 'Run' };

/* a command's answer, refused in words where dotnet is not there */
export async function dotnet(
  { io, command, within }: Sdk,
  root: string,
  cwd: string,
  words: readonly string[],
): ReturnType<Sdk['io']['run']> {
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

export const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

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
export async function testsOf(io: ToolCallIo, file: string, from: string): Promise<TestProject | null> {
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
export const heard = (sdk: Sdk, output: ConsoleOutput): Sdk => ({ ...sdk, io: output.io(sdk.io) });
