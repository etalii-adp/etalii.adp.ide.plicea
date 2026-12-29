/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. Shapes is what
   the diagrams that draw boxes and lines share: the primitives a shape is made of, with the places a line is attached to,
   and the routes of a line between two ends. It has no kind: it cannot be placed in the hierarchy. A tool that draws
   with it needs this library, and not Scribbles, whose shapes these were. */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed): none */
export const needs = [] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = 'Shapes library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The shapes and the routes of lines that Scribbles and other diagrams share.',
  keywords: ['library', 'shapes', 'lines', 'connectors', 'flowchart'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
