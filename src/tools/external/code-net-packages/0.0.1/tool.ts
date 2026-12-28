/* The NuGet packages of a folder of .NET projects, whose versions one file says: Directory.Packages.props, the file of
   NuGet's Central Package Management (https://learn.microsoft.com/nuget/consume-packages/central-package-management),
   opened as Rider's NuGet window shows the packages of a solution (Peter, 2026-12-21): the packages to update, those
   installed and those they bring along, a search of nuget.org, and the package that is chosen with its versions, its
   dependencies and the projects that use it, or as its text. Every change is written into the XML as a splice, so the
   file stays what Visual Studio, Rider and the dotnet CLI read. What nuget.org knows of a package is asked from the
   computer the program runs on, and the packages are restored there with its dotnet CLI. In the family Code, beside the
   .NET solution and the .NET project. */
import type { ToolDiscovery, ToolIo, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'code-net-packages',
  formerly: ['netpkgs'],
  label: '.NET package management',
  icon: 'cube',
  colour: 'blue',
  /* the one name its file has */
  stored: 'Directory.Packages.props',
  tool: 'code-net-packages',
  word: 'Designer',
  files: true,
  text: true,
  adopts: true,
  everywhere: true,
  outputs: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the .NET project, whose packages it manages */
export const at = 472;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'code-net-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dotnet', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];
/* what it reaches beyond the project's files: nuget.org, which says the versions, the dependencies and the known
   vulnerabilities of a package and searches them, and the dotnet CLI, which restores them */
export const io = {
  commands: ['dotnet'],
  hosts: ['api.nuget.org', 'azuresearch-usnc.nuget.org', 'azuresearch-ussc.nuget.org'],
} as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Keep the NuGet packages of your .NET projects at one version.',
  keywords: ['.NET', 'C#', 'NuGet', 'dependencies', 'versions', 'updates', 'packages'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, io, runsOn, discovery } satisfies ToolShared;
