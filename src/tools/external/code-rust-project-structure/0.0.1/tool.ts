/* The structure of a Rust project on a canvas (Peter, 2026-12-23), as the .NET C# project structure shows that of a
   .NET project: the structs, enums, traits, types, public functions and modules found in the folder of
   the canvas and every folder below it are offered in the Toolbox, beside the shapes of UML and of flowcharts, the design
   patterns and notes; a person puts them on the canvas and links them. A canvas is a file of its own, and the Rust project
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
  name: 'code-rust-project-structure',
  formerly: ['ruststructure'],
  label: 'Rust project structure',
  icon: 'canvas',
  colour: 'purple',
  stored: '.structure.adp',
  tool: 'code-rust-project-structure',
  word: 'Diagram',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the Rust project */
export const at = 481;
/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the project it adds Canvas to, the library whose canvas it
   is, and the system tools it reaches */
export const needs = [
  { tool: 'code-rust-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-rust', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-project-structure', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Draw how the types and modules of a Rust crate fit together, with UML shapes and design patterns.',
  keywords: ['Rust', 'traits', 'structs', 'modules', 'UML', 'class diagram', 'design patterns', 'architecture'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what a person adds it to, and as what (Add Tool; src/core/platform/kind.ts, ToolAddedTo), as client/client.ts has it */
export const addedTo = {
  label: 'Rust project structure',
  kinds: ['adp/code-rust-project'],
} as const satisfies ToolAddedTo;

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery, addedTo } satisfies ToolShared;
