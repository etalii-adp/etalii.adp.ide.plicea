/* The structure of a .NET C# project on a canvas (Peter, 2026-12-22): the C# types found in the folder of the canvas and
   every folder below it are offered in the Toolbox, beside the shapes of UML and of flowcharts, the design patterns and
   notes; a person puts them on the canvas and links them. A canvas is a file of its own, in the folder of a .csproj or
   any folder below it, and the .NET Project it was added to with Add Tool shows it with its button Canvas
   (client/client.ts). The types are read from the source by library-dotnet, and nothing here changes a C# file. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'netstructure',
  called: 'code-net-project-structure',
  label: '.NET C# Project Structure',
  icon: 'canvas',
  colour: 'purple',
  stored: '.structure.adp',
  also: ['.netstructure'],
  tool: 'netstructure',
  word: 'Diagram',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: beside the .NET project */
export const at = 474;
/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the project it adds Canvas to, the reader of C# source,
   Scribbles, whose described shapes it draws, and the system tools it reaches */
export const needs = [
  { tool: 'code-net-project', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-dotnet', range: '>=0.0.1 <1.0.0' },
  { tool: 'knowledge-scribbles', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'code',
  about: 'Draw how the C# types of a .NET project fit together, with UML shapes and design patterns.',
  keywords: ['.NET', 'C#', 'classes', 'UML', 'class diagram', 'design patterns', 'architecture', 'flowchart'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), what a new item starts with taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
