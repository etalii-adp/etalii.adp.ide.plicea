/* The structure of a Node.js project on a canvas (Peter, 2026-12-23), as the .NET C# project structure shows that of a
   .NET project: the classes, interfaces, types, enums, exported functions and modules found in the folder of
   the canvas and every folder below it are offered in the Toolbox, beside the shapes of UML and of flowcharts, the design
   patterns and notes; a person puts them on the canvas and links them. A canvas is a file of its own, and the Node.js Project
   it was added to with Add Tool shows it with its button Canvas (client/client.ts). The canvas is that of
   library-project-structure; what is of the language is model/language.ts and the reader of its source, model/source.ts. Nothing
   here changes a source file. */
import type {
  ToolAddedTo,
  ToolDiscovery,
  ToolKind,
  ToolNeed,
  ToolPlace,
  ToolShared,
} from '../../../../core/platform/kind';

export const kind = {
  name: 'code-nodejs-project-structure',
  formerly: ['nodestructure'],
  label: 'Node.js project structure',
  icon: 'canvas',
  colour: 'purple',
  stored: '.structure.adp',
  tool: 'code-nodejs-project-structure',
  word: 'Diagram',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the Node.js Project */
export const at = 476;
/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the project it adds Canvas to, the library whose canvas it
   is, and the system tools it reaches */
export const needs = [
  { tool: 'code-nodejs-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-project-structure', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Draw how the types and modules of a Node.js project fit together, with UML shapes and design patterns.',
  keywords: [
    'Node.js',
    'TypeScript',
    'JavaScript',
    'modules',
    'UML',
    'class diagram',
    'design patterns',
    'architecture',
  ],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Node.js project structure',
  kinds: ['adp/code-nodejs-project'],
} as const satisfies ToolAddedTo;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery, addedTo } satisfies ToolShared;
