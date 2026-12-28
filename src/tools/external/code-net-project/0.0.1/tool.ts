/* A .NET project: a project file of MSBuild in the SDK style (.csproj) and the folder it is in, shown wherever it is in
   the hierarchy as a Solution Explorer shows it, with the files of the folder under it, and opened in a designer of its properties as Visual Studio's property pages and Rider's
   project properties open one (Application, Build, Package, References), or as its text. Every change is written into
   the XML as a splice, so the file stays what Visual Studio, Rider and the dotnet CLI read. A project that starts a
   program (a console or a Windows application) is built, run and debugged from the run configurations of the title
   bar, with the dotnet CLI of the computer the program runs on (Peter, 2026-12-20). The first of the family Code. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-net-project',
  formerly: ['netproj'],
  label: '.NET project',
  icon: 'filecode',
  colour: 'purple',
  /* the folder of its project file, as a Solution Explorer shows a project: the project file is named after the
     folder (Atlas.Grid/Atlas.Grid.csproj) and is the document, and the C# files and folders it holds are under it */
  stored: ['*.csproj'],
  /* its C# files, and the canvases of its structure (code-net-project-structure) */
  takes: ['source-csharp', 'code-net-project-structure'],
  holdsFiles: true,
  holdsGroups: true,
  tool: 'code-net-project',
  word: 'Designer',
  files: true,
  text: true,
  everywhere: true,
  areas: ['Applications'],
  /* its items are run, built and tested from the run widget of the title bar (client/runs.ts) */
  run: 'started',
  /* the C# files of a project take breakpoints: its program is debugged with netcoredbg (client/debug.ts) */
  debugs: ['.cs'],
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the music, chemistry and math of the sciences */
export const at = 471;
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
/* what it reaches beyond the project's files: the dotnet CLI, which builds, tests and runs the project, netcoredbg,
   the debugger its program is debugged with, and curl and tar, which download and unpack netcoredbg where a person
   asks for it in the settings */
export const io = { commands: ['dotnet', 'netcoredbg', 'curl', 'tar'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set up a .NET project: its framework, packages and references.',
  keywords: ['.NET', 'C#', 'csproj', 'NuGet', 'build', 'run', 'project'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
