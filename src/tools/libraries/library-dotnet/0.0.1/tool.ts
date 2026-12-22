/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The .NET
   library is what the .NET tools share (the solution, the project and the xUnit tests): .slnx and .csproj files read and
   changed as Visual Studio and Rider leave them, the xUnit tests of C# source, the diagnostics of a build and the results
   of a run of tests, and the calls that build, test and run with the dotnet CLI. It knows no file of its own and has no
   kind: it cannot be placed in the hierarchy (etalii.adp spec 113, FR-007). The tools that use it depend on it as on any
   tool. */
import type { ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the reader of XML its files are read with, the icons its
   bar of actions draws, the faces of the page its runs report through, and ide-io, which runs dotnet */
export const needs = [
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-io', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-debug', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = '.NET library';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn } satisfies ToolShared;
