/* Runs Python, and finds the projects and the tests of a folder. */
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import type { ToolServiceHost, ToolCallIo } from '../../../../../../core/platform/service/tool-service';
import { folderOf, joined, slashed, fromFolder, isWhole } from '../../paths';
import { type Held, projectIn, projectsOf, type Python } from '../../environment';
import { type CodeDiagnostic, typeErrorsIn, partsOfName } from '../../results';
import { MARK } from '../../scripts';
import type { GivenProgram } from '../../programs';
import type { ConsoleOutput } from '../../../../../ide/ide-console/0.0.1/public';

/* how long compiling, checking the types or a run of tests may take before it is stopped */
export const LONG_MS = 30 * 60_000;

/* the lines of what a command wrote that are kept for a page */
const TAIL_LINES = 200;

/* the most characters of tests that are named on a command line, which Windows ends at 32,767 */
const MOST_NAMED = 24_000;

/* what pytest ends with when it found no tests */
export const NO_TESTS = 5;

export const args = (properties: AgentParameters['properties'], required: readonly string[] = []): AgentParameters => ({
  type: 'object',
  properties,
  required,
});

const NO_PROGRAMS =
  'Installing, compiling, running and testing need Plicea on your own computer with Python: the online version runs no programs.';

const NO_FILES =
  'Finding the tests needs Plicea on your own computer: the online version reads no folders of Python files.';

export const tailOf = (text: string): string => text.split(/\r?\n/).slice(-TAIL_LINES).join('\n').trim();

/* where the item's folder is and what may be run there; refused where the program runs none. The item of a project or a
   workspace is its folder, whose pyproject.toml is the file */
export function placeOf(host: ToolServiceHost, programs = true): { readonly root: string; readonly folder: string } {
  const { where, offered } = host;
  if (!where || (programs && !offered.processes)) {
    throw new Error(programs ? NO_PROGRAMS : NO_FILES);
  }
  return { root: where.root, folder: folderOf(where.file) };
}

/* the projects of an item: those of the workspace, its own among them, or the one it is */
export async function projectsIn(io: ToolCallIo, folder: string, solution: boolean): Promise<Held[]> {
  const top = await projectIn(io, folder);
  if (!top) {
    throw new Error(`${joined(folder, 'pyproject.toml')} cannot be read.`);
  }
  return solution ? projectsOf(io, top) : [top];
}

/* the folders of the other projects of an item, whose files are theirs */
export const othersOf = (all: readonly Held[], own: Held): Set<string> =>
  new Set(all.filter(one => one !== own).map(one => slashed(one.folder)));

/* what is wrong in the code as the console says it, whose place it opens */
export const writtenOf = (one: CodeDiagnostic): string =>
  `${one.file ? `${one.file}${one.line ? `:${one.line}` : ''}: ` : ''}${one.severity}: ${one.message}`;

/* what a script of the tools writes for a person, without what it tells the tools after its mark */
export const beforeMark = (line: string): string | undefined => (line.startsWith(MARK) ? undefined : line);

/** What the console calls the output of a program, of the item or of a project of it. */
export const programOutput = ({
  program,
  project,
}: Pick<GivenProgram, 'program' | 'project'>): { readonly key: string; readonly label: string } => {
  const folder = project?.replace(/(?:^|\/)pyproject\.toml$/, '');
  const name = `${folder ? `${folder} ` : ''}${program}`;
  return { key: `run ${name}`, label: `Run ${name}` };
};

/* the errors of mypy of a project that sets it up, where it is installed; what it wrote beside them */
export async function typesOf(
  { io, command, within }: Python,
  root: string,
  item: string,
  held: Held,
  output: ConsoleOutput,
): Promise<{ readonly found: CodeDiagnostic[]; readonly said: string }> {
  const shown = (line: string): string | undefined => {
    const [one] = line.startsWith('{') ? typeErrorsIn(line) : [];
    return one ? writtenOf(one) : line;
  };
  const ran = await output
    .io(io, { shown })
    .run(command, ['-m', 'mypy', '--output=json', '--no-error-summary', '--config-file', 'pyproject.toml', '.'], {
      root,
      cwd: held.folder,
      timeoutMs: LONG_MS,
      ...within,
    });
  const found = typeErrorsIn(ran.out).map(one => ({
    ...one,
    file: fromFolder(item, isWhole(one.file ?? '') ? (one.file ?? '') : joined(held.folder, one.file ?? '')),
  }));
  const rest = ran.out
    .split(/\r?\n/)
    .filter(line => line && !line.startsWith('{'))
    .join('\n');
  return { found, said: [rest, ran.err.trim()].filter(Boolean).join('\n') };
}

/* what pytest is given to run some tests of a project: each by its name, or, where those are too many for a command
   line, the files they are in, whose other tests run as well */
export function namedOf(tests: readonly string[], folder: string): string[] {
  const own = tests
    .filter(one => !folder || one.startsWith(`${folder}/`))
    .map(one => (folder ? one.slice(folder.length + 1) : one));
  return own.join(' ').length <= MOST_NAMED ? own : [...new Set(own.map(one => partsOfName(one).file))];
}
