/* How a Python program is put together with dependency injection (Peter, 2026-12-24): which class answers for which
   interface, what each takes by its constructor or a property, how long it lives, and which of it is never used together,
   since the program chooses. A person adds it to a folder, a Python solution or project, or a Python file (Add Tool
   in its context menu, kept in the .adp under tools), and only there it adds the view Dependencies. It has no kind of its
   own. The source is parsed by the Python of the computer the program is on and followed there (service/), and what was read is kept beside
   the item in a .dependencies.adp, which the online version shows. The diagram, and how a program is followed, is that of
   library-dependencies, which the other languages share. Nothing here runs or changes the source. */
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
  name: 'code-python-dependencies',
  formerly: ['pythondependencies'],
  label: 'Python dependencies',
  keeps: '.dependencies.adp',
} as const satisfies ToolNamed;

/* the kinds it adds its view to, and the library whose diagram it is */
export const needs = [
  { tool: 'source-python', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-python-solution', range: '>=0.0.1 <1.0.0' },
  { tool: 'code-python-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-group', range: '>=0.0.1 <1.0.0' },
  { tool: 'structure-area', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-python', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dependencies', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what it reaches beyond the project's files: Python, by each name it goes by and that of the virtual environment, whose own
   parser says the form of the source */
export const io = { commands: ['python3', 'python', 'py', 'uv'] } as const satisfies ToolIo;

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'See what a Python program injects where, how long it lives, and what is never used together.',
  keywords: [
    'Python',
    'dependency injection',
    'IoC',
    'container',
    'FastAPI',
    'dependency-injector',
    'injector',
    'lifetime',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace): the online version shows what was read last */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Python dependencies',
  kinds: [
    'adp/code-python-solution',
    'adp/code-python-project',
    'adp/structure-group',
    'adp/structure-area',
    'adp/source-python',
  ],
} as const satisfies ToolAddedTo;

export const tool = { named, needs, io, runsOn, discovery, addedTo } satisfies ToolShared;
