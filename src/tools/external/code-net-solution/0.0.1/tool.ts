/* A .NET solution: a solution file in the XML form Visual Studio 2022 17.13, Rider and the dotnet CLI 9.0.200 read
   (.slnx) and the folder it is in, shown wherever it is in the hierarchy as a Solution Explorer shows it, with the
   projects, folders and files of the folder under it (Peter, 2026-12-22), and opened in a designer of its
   projects, solution folders and configurations as Visual Studio's solution properties and Rider's solution
   configurations show them, or as its text. Every change is written into the XML as a splice, so the file stays what
   those programs read. The solution is built and its tests run, and one of its projects is run and debugged, from the
   run configurations of the title bar, with the dotnet CLI of the computer the program runs on (Peter, 2026-12-20). In
   the family Code, beside the .NET project. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-net-solution',
  formerly: ['netsln'],
  label: '.NET solution',
  icon: 'layers',
  colour: 'purple',
  /* the folder of its solution file, as a Solution Explorer shows a solution: the solution file is named after the
     folder (Atlas.Grid/Atlas.Grid.slnx), as `dotnet new sln` names it, and is the document, and the projects, folders
     and files the folder holds are under it */
  stored: ['*.slnx'],
  takes: ['code-net-project', 'code-net-packages'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-net-solution',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  /* its items are run, built and tested from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: before the .NET project it holds */
export const at = 469;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dotnet', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: the dotnet CLI, which builds, tests and runs the solution, and
   netcoredbg, the debugger a project of it is debugged with */
export const io = { commands: ['dotnet', 'netcoredbg'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Manage a .NET solution and the projects in it.',
  keywords: ['.NET', 'C#', 'Visual Studio', 'Rider', 'slnx', 'build', 'solution'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
