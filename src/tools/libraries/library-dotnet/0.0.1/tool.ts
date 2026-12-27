/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The .NET
   library is what the .NET tools share (the solution, the project and the xUnit tests): .slnx and .csproj files read and
   changed as Visual Studio and Rider leave them, the xUnit tests of C# source, the diagnostics of a build and the results
   of a run of tests, and the calls that build, test and run with the dotnet CLI. It knows no file of its own and has no
   kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any
   tool. Its settings panel (Settings > Tools, .NET) holds what all of them run with: the dotnet program, the build type
   and the environment variables (settings.ts). */
import type { ToolDiscovery, ToolIo, ToolNamed, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of XML its files are read with, the icons its
   bar of actions draws, the faces of the page its runs report through, the settings its defaults are read of, and ide-io,
   which runs dotnet */
export const needs = [
  { tool: 'library-code-designer', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-console', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what its settings are kept under, and what Settings > Tools call it */
export const named = { name: 'dotnet', label: '.NET' } as const satisfies ToolNamed;

/* what it runs itself: dotnet, to say which one its settings lead to; each tool made of it declares it again */
export const io = { commands: ['dotnet'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Set where .NET is, and what its tools start with.',
  keywords: ['.NET', 'C#', 'SDK', 'dotnet', 'settings', 'path'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { named, needs, io, runsOn, discovery } satisfies ToolShared;
