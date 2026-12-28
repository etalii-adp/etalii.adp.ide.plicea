/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The library
   of the project structures is what the tools that show the code of a project on a canvas share (the structures of .NET,
   Node.js and Rust projects): the canvas with its Toolbox, Properties and gestures, the shapes of UML and the design
   patterns with their anchors, the notes and the arrows, what the agent does on it, its checks and how it is shared. A
   tool made of it says what its language is (language.ts, StructureLanguage) and brings the reader of its source, and
   nothing here knows one (Peter, 2026-12-23). It has no kind: it cannot be placed in the hierarchy (etalii.adp spec 113,
   FR-007). The tools that use it depend on it as on any tool. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): the shapes library, whose described shapes it draws, and the
   system tools it reaches */
export const needs = [
  { tool: 'library-shapes', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-links', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Project structure library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The canvas of types, UML shapes and design patterns the project structures share.',
  keywords: ['library', 'UML', 'class diagram', 'design patterns', 'canvas'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
