/* A Node.js project: the package.json of a package and the folder it is in, as npm and Node.js read it (a library, a
   service, a web interface, a package of tests), with the files of the folder under it, shown wherever it is in the hierarchy as WebStorm's and Visual Studio Code's project views show
   a package.json, and opened in a designer of its package, its scripts and its dependencies, or as its text. Every change
   is written into the JSON as npm writes it, so the file stays what npm and Node.js read. Its scripts are run from the
   run configurations of the title bar and the bar of its designer, with the Node.js of the computer the program runs on
   (Peter, 2026-12-21). In the family Code, after the Node.js Solution whose workspaces hold it. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-nodejs-project',
  formerly: ['nodeproj'],
  label: 'Node.js project',
  icon: 'package',
  colour: 'green',
  /* the folder of its package.json, as WebStorm's and Visual Studio Code's views show a package: the package.json is the
     document, and the TypeScript files and folders it holds are under it */
  stored: ['./package.json'],
  takes: ['source-tscript', 'code-nodejs-project-structure'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-nodejs-project',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  /* its items are run from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  /* the TypeScript and JavaScript files of a package take breakpoints: its scripts are debugged under the inspector of
     Node.js (library-nodejs, inspector.ts) */
  debugs: ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'],
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the Node.js Solution that holds it */
export const at = 475;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-nodejs', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: Node.js, which installs (with npm, pnpm or yarn), builds, tests and runs
   the package, and the inspector of the program it debugs, at a port of the loopback */
export const io = { commands: ['node', 'npm', 'pnpm', 'yarn'], loopback: true } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set up a Node.js package: its scripts, dependencies and entry points.',
  keywords: ['Node.js', 'TypeScript', 'JavaScript', 'npm', 'package.json', 'scripts', 'project'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
