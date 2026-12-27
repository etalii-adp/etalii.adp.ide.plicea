/* Running an analysis on the computer the program runs on, step by step, as the SonarScanner for .NET asks for it:
   begin, a build it listens in on, the tests, and end, which sends what was found to the server. Each command is told
   line by line as it runs and can be stopped. The token is given to the scanner in its environment, never among its
   arguments, where any program on the computer could read it, and is taken out of every line that is told. */
import type { ConsoleOutput } from '../../../../../ide/ide-console/0.0.1/public';
import type { ToolCallIo, ToolRunIn } from '../../../../../../core/platform/service/tool-service';
import {
  diagnosticsOf,
  isTestProject,
  readCsproj,
  readSlnx,
  resultsOfTrx,
  slashed,
  type BuildDiagnostic,
  type Sdk,
  type TestResult,
} from '../../../../../libraries/library-dotnet/0.0.1/public';

const decoded = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const separatorOf = (path: string): string => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
export const folderOf = (path: string): string =>
  path.slice(0, Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')));
export const nameOf = (path: string): string => path.slice(folderOf(path).length + 1);
export const joined = (folder: string, ...parts: string[]): string => [folder, ...parts].join(separatorOf(folder));

/** A path as another program of the computer names it, with what goes up in it worked out. */
function resolved(folder: string, relative: string): string {
  const parts = slashed(folder).split('/');
  for (const part of slashed(relative).split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.join(separatorOf(folder));
}
const same = (one: string, other: string): boolean => slashed(one).toLowerCase() === slashed(other).toLowerCase();

/* the folders a walk for projects leaves out, and how far it goes */
const LEFT_OUT = new Set(['bin', 'obj', 'TestResults', 'node_modules']);
const MOST_FOLDERS = 3000;
/* the project files at or below a folder */
async function projectsBelow(io: ToolCallIo, root: string): Promise<string[]> {
  const found: string[] = [];
  const folders = [root];
  for (let at = 0; at < folders.length && at < MOST_FOLDERS; at++) {
    const folder = folders[at] ?? root;
    for (const one of await io.files.list(folder).catch(() => [])) {
      if (one.folder && !LEFT_OUT.has(one.name) && !one.name.startsWith('.')) {
        folders.push(joined(folder, one.name));
      } else if (!one.folder && one.name.toLowerCase().endsWith('.csproj')) {
        found.push(joined(folder, one.name));
      }
    }
  }
  return found;
}
/** What the tests of an item are run by: the solution itself where it has projects of tests; for a project itself where
    it is one, else the projects of tests that reference it. */
export async function testTargets(io: ToolCallIo, file: string, root: string): Promise<string[]> {
  const read = (path: string) =>
    io.files.read(path).then(
      bytes => readCsproj(decoded(bytes)),
      () => undefined,
    );
  if (/\.slnx$/i.test(file)) {
    for (const one of readSlnx(decoded(await io.files.read(file))).projects) {
      const project = await read(resolved(folderOf(file), one.path));
      if (project && isTestProject(project)) {
        return [file];
      }
    }
    return [];
  }
  const own = await read(file);
  if (own && isTestProject(own)) {
    return [file];
  }
  const targets: string[] = [];
  for (const path of await projectsBelow(io, root)) {
    const project = await read(path);
    if (
      project &&
      isTestProject(project) &&
      project.projects.some(one => same(resolved(folderOf(path), one.path), file))
    ) {
      targets.push(path);
    }
  }
  return targets;
}

/** How a command that was run line by line ended. */
export interface Ended {
  readonly code: number;
  readonly lines: readonly string[];
}
/* the lines of a command that are kept to read what it said */
const KEPT_LINES = 50_000;

/** Runs the commands of one analysis, one after another, until it is stopped. */
export class Runner {
  private readonly io: ToolCallIo;

  private readonly token: string;
  private readonly output: ConsoleOutput;
  private readonly told: (line: string) => void;

  /* what the commands write goes to an output of the console, without the token */
  constructor(io: ToolCallIo, token: string, output: ConsoleOutput, told: (line: string) => void) {
    this.token = token;
    this.output = output;
    this.told = told;

    this.io = output.io(io, { hides: token });
  }

  isStopped(): boolean {
    return this.output.stopped();
  }
  /** Runs one command to its end; what it says is told as it says it. */
  async run(command: string, words: readonly string[], within: ToolRunIn): Promise<Ended> {
    const lines: string[] = [];
    if (this.isStopped()) {
      return { code: 1, lines };
    }
    const say = (line: string): void => {
      const clean = this.token ? line.replaceAll(this.token, '***') : line;
      if (lines.length < KEPT_LINES) {
        lines.push(clean);
      }
      this.told(clean);
    };
    say(`> ${nameOf(command) || command} ${words.join(' ')}`);
    let ended: (code: number) => void = () => undefined;
    const end = new Promise<number>(done => (ended = done));
    await this.io.start(command, words, within, {
      out: say,
      exit: code => {
        ended(code);
      },
    });
    return { code: await end, lines };
  }
}

/** The environment that hands the scanner its token, as begin and end both read it. */
export const tokenIn = (token: string): Record<string, string> => ({
  SONARQUBE_SCANNER_PARAMS: JSON.stringify({ 'sonar.token': token }),
});

/* the files a build writes, which are no code of the project */
const WRITTEN = ['**/bin/**', '**/obj/**', '**/TestResults/**', '**/.sonarqube/**'];
/** The words of begin. */
export function beginWords(of: {
  readonly key: string;
  readonly name: string;
  readonly server: string;
  readonly folder: string;
  readonly exclusions: string;
  readonly results?: string;
  readonly coverage: boolean;
}): string[] {
  const left = [
    ...WRITTEN,
    ...of.exclusions
      .split(',')
      .map(one => one.trim())
      .filter(Boolean),
  ];
  return [
    'begin',
    `/k:${of.key}`,
    `/n:${of.name}`,
    `/d:sonar.host.url=${of.server}`,
    `/d:sonar.projectBaseDir=${of.folder}`,
    `/d:sonar.exclusions=${left.join(',')}`,
    ...(of.results ? [`/d:sonar.cs.vstest.reportsPaths=${of.results}/*.trx`] : []),
    ...(of.results && of.coverage
      ? [`/d:sonar.cs.opencover.reportsPaths=${of.results}/**/coverage.opencover.xml`]
      : []),
  ];
}
/** The words of a build the scanner listens in on: everything anew, as it hears nothing of what is not built. */
export const buildWords = (file: string, configuration: string): string[] => [
  'build',
  file,
  '-c',
  configuration,
  '--no-incremental',
  '-nologo',
  '-clp:NoSummary',
];
export const testWords = (file: string, configuration: string, results: string, coverage: boolean): string[] => [
  'test',
  file,
  '-c',
  configuration,
  '--no-build',
  '-nologo',
  '--logger',
  'trx;LogFilePrefix=plicea',
  '--results-directory',
  results,
  ...(coverage ? ['--collect', 'XPlat Code Coverage;Format=opencover'] : []),
];

/** What the scanner said was wrong, in its own words, without what each line starts with. */
export function scannerRefusal(lines: readonly string[]): string {
  const errors = lines.flatMap(line => /(?:^|\s)ERROR:?\s+(\S.*)$/.exec(line)?.[1] ?? []);
  return (errors[0] ?? lines.filter(line => line.trim() && !line.startsWith('>')).at(-1) ?? '').trim();
}

/** The errors of a build, with the files as paths from a folder, with forward slashes. */
export function buildErrors(lines: readonly string[], folder: string): BuildDiagnostic[] {
  const base = `${slashed(folder)}/`.toLowerCase();
  return diagnosticsOf(lines.join('\n'))
    .filter(one => one.severity === 'error')
    .map(one => {
      const file = one.file ? slashed(one.file) : undefined;
      return file?.toLowerCase().startsWith(base) ? { ...one, file: file.slice(base.length) } : one;
    });
}

/** The results the tests left in a folder. */
export async function resultsIn(io: ToolCallIo, folder: string): Promise<TestResult[]> {
  const results: TestResult[] = [];
  for (const one of await io.files.list(folder).catch(() => [])) {
    if (!one.folder && one.name.endsWith('.trx')) {
      results.push(...resultsOfTrx(decoded(await io.files.read(joined(folder, one.name)))).results);
    }
  }
  return results;
}

/** The id under which the server takes in what the scanner sent, as the scanner leaves it beside its files. */
export async function taskOf(io: ToolCallIo, folder: string): Promise<string> {
  const report = decoded(await io.files.read(joined(folder, '.sonarqube', 'out', '.sonar', 'report-task.txt')));
  const id = /^ceTaskId=(\S+)$/m.exec(report)?.[1];
  if (!id) {
    throw new Error('The scanner left no word of what it sent to SonarQube.');
  }
  return id;
}

/** How a tool runs dotnet, with what its own settings add. */
export const withinOf = (sdk: Sdk, root: string, folder: string, more: ToolRunIn['env'] = {}): ToolRunIn => ({
  root,
  cwd: folder,
  env: { ...sdk.within.env, ...more },
  ...(sdk.within.path ? { path: sdk.within.path } : {}),
});
