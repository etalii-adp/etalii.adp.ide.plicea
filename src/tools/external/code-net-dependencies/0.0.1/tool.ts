/* How a C# program is put together with dependency injection (Peter, 2026-12-24): which class answers for which interface,
   what each takes by its constructor, a property or a field, how long it lives, and which of it is never used together,
   since the program chooses. A person adds it to a folder, a .NET solution or project, or a C# file (Add Tool in its
   context menu, kept in the .adp under tools), and only there it adds the view Dependencies. It has no kind of its own.
   The source is read with Roslyn, the compiler of the .NET SDK, on the computer the program is on (service/), and
   what was read is kept beside the item in a .dependencies.adp, which the online version shows. The diagram is that of
   library-dependencies, which the other languages share. Nothing here changes a C# file. */
import type {
  ToolAddedTo,
  ToolDiscovery,
  ToolIo,
  ToolNamed,
  ToolNeed,
  ToolPlace,
  ToolShared,
} from '../../../../core/platform/kind';

/* what its functions of the agent begin with, what Settings > Tools call it, and the file it keeps of each item */
export const named = {
  name: 'code-net-dependencies',
  formerly: ['netdependencies'],
  label: '.NET C# dependencies',
  keeps: '.dependencies.adp',
} as const satisfies ToolNamed;

/* the kinds it adds its view to, the library whose diagram it is, and the one that runs the .NET SDK */
export const needs = [
  { tool: 'source-csharp', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-net-solution', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-net-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-group', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-area', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dotnet', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dependencies', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* the commands it runs (src/core/platform/kind.ts, ToolIo): the compiler of the SDK, and the reader it compiled */
export const io = { commands: ['dotnet'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'See what a C# program injects where, how long it lives, and what is never used together.',
  keywords: ['.NET', 'C#', 'dependency injection', 'IoC', 'container', 'Roslyn', 'lifetime', 'Autofac'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): the online version shows what was read last */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: '.NET C# dependencies',
  kinds: [
    'adp/code-net-solution',
    'adp/code-net-project',
    'adp/structure-group',
    'adp/structure-area',
    'adp/source-csharp',
  ],
} as const satisfies ToolAddedTo;

export const tool = { named, needs, io, runsOn, discovery, addedTo } satisfies ToolShared;
