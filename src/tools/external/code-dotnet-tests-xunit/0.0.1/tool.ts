/* The xUnit tests of .NET code, as Rider's unit test explorer, Visual Studio's Test Explorer and the C# Dev Kit's
   Testing view show them (Peter, 2026-12-20): a Tests view added to a .NET solution, a .NET project and a folder of the
   hierarchy, which lists the xUnit tests of every project of tests at or below it (project, class, test), runs them
   (all, the failed ones, or those chosen) and shows what each came to, with its message, stack and output. It has no
   kind of its own: it adds the way Tests to those kinds (client/client.ts), and the tests are found and run by the
   service of the solution or project they are in, with the dotnet CLI of the computer the program runs on. */
import type { ToolAddedTo, ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const needs = [
  { tool: 'code-dotnet-solution' },
  { tool: 'code-dotnet-project' },
  { tool: 'structure-group' },
  { tool: 'structure-area' },
  { tool: 'library-code-tests' },
  { tool: 'library-dotnet' },
  { tool: 'ide-hierarchy' },
  { tool: 'ide-io' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = '.NET xUnit tests';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Run the xUnit tests of your .NET projects, and see what failed.',
  keywords: ['.NET', 'C#', 'xUnit', 'testing', 'unit tests', 'results'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: '.NET xUnit tests',
  kinds: ['adp/code-dotnet-solution', 'adp/code-dotnet-project', 'adp/structure-group', 'adp/structure-area'],
} as const satisfies ToolAddedTo;

export const tool = { needs, label, runsOn, discovery, addedTo } satisfies ToolShared;
