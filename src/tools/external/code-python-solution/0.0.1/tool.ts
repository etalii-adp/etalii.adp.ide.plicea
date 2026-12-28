/* A Python solution: the pyproject.toml of a workspace as uv reads it ([tool.uv.workspace]) and the folder it is in, shown
   wherever it is in the hierarchy with the projects, folders and files of the folder under it, and opened in a designer of
   its members and its dependencies, or as its text. Every change is written into the TOML in place, so the file stays
   what uv and a person wrote. The projects of it are installed, compiled and tested together, and one of their programs
   is run and debugged, from the run configurations of the title bar and the bar of its designer, with the Python of the
   computer the program runs on (Peter, 2026-12-22). In the family Code, after the Rust tools. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-python-solution',
  formerly: ['pysln'],
  label: 'Python solution',
  icon: 'layers',
  colour: 'blue',
  /* the folder of its pyproject.toml: the pyproject.toml is the document, and the projects, folders and files the folder
     holds are under it */
  stored: ['./pyproject.toml'],
  takes: ['code-python-project', 'source-python'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-python-solution',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  /* its programs are run from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  /* the files a breakpoint of its programs stands in, debugged with debugpy (library-python, debug.ts) */
  debugs: ['.py'],
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: before the Python project it holds */
export const at = 482;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-python', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: Python, by each name it goes by and that of the virtual environment, and
   uv, which install, compile, test, run and debug the projects of the solution */
export const io = { commands: ['python3', 'python', 'py', 'uv'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Manage a Python workspace and the projects in it.',
  keywords: ['Python', 'uv', 'pyproject.toml', 'workspace', 'solution', 'debug'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
