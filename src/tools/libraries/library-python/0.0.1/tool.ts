/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The Python
   library is what the Python tools share (the solution, the project and the tests): pyproject.toml files read with where
   each part is written and changed by splices, the programs of a project and the tests of Python files, what compiling
   the code and a run of its tests came to, and the calls that install, compile, test, run and debug with the Python of
   the computer the program runs on. It knows no file of its own and has no kind: it cannot be placed in the hierarchy
   (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any tool. Its settings panel (Settings >
   Tools, Python) holds what all of them run with: the Python program, the environment of a project, what installs into
   it, and the environment variables (settings.ts). */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of TOML its files are read with, the icons
   its bar of actions draws, the record its runs are kept in, the settings its page reads, ide-io, which
   runs python, and ide-debug, whose sessions its programs are debugged in */
export const needs = [
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-runs', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-toml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its settings are kept under (python is the kind of a Python file), and what Settings > Tools call it */
export const named = { name: 'library-python', formerly: ['pythonenv'], label: 'Python' } as const satisfies ToolNamed;

/* what it runs itself: python, by each name it goes by, to say which one its settings lead to, and uv; each tool made of
   it declares them again */
export const io = { commands: ['python3', 'python', 'py', 'uv'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set where Python is, and what the Python tools start with.',
  keywords: ['Python', 'uv', 'pip', 'virtual environment', 'settings', 'path'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
