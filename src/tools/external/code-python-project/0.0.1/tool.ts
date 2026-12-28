/* A Python project: a pyproject.toml and the folder it is in, as pip and uv read it (a library, an application, or both),
   with the files of the folder under it, shown wherever it is in the hierarchy as PyCharm's project view shows one, and
   opened in a designer of its fields, its dependencies and its programs, or as its text. Every change is written into the
   TOML in place, so the file stays what uv and a person wrote. It is installed and compiled, and its programs are run and
   debugged, from the run configurations of the title bar and the bar of its designer, with the Python of the computer the
   program runs on (Peter, 2026-12-22). In the family Code, after the Python solution whose members hold it. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-python-project',
  formerly: ['pyproj'],
  label: 'Python project',
  icon: 'package',
  colour: 'blue',
  /* the folder of its pyproject.toml, as PyCharm's project view shows a project: the pyproject.toml is the document, and
     the Python files and folders it holds are under it */
  stored: ['./pyproject.toml'],
  takes: ['source-python'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-python-project',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  areas: ['Applications'],
  /* its programs are run from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  /* the files a breakpoint of its programs stands in, debugged with debugpy (library-python, debug.ts) */
  debugs: ['.py'],
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Python solution that holds it */
export const at = 483;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-python', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: Python, by each name it goes by and that of the virtual environment, and
   uv, which install, compile, test, run and debug the project */
export const io = { commands: ['python3', 'python', 'py', 'uv'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set up a Python project: its packages and programs, run and debugged.',
  keywords: ['Python', 'pyproject.toml', 'uv', 'pip', 'packages', 'run', 'debug', 'project'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
