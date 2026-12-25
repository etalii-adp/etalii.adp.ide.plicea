/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. The scene
   library is what the USD Scene, the glTF Model and the GLB Model share (Peter, 2026-12-25: "view and edit a hierarchy
   of files comprised of a USD (universal Scene Description) a bunch of gltf/glb files and all supporting files"): the
   page with its outline and its 3D viewport, drawn with three.js, the reading, changing and checking of a USD text layer
   and of a glTF asset, and the agent functions, the checks and the sharing made of them. It has no kind: it cannot be
   placed in the hierarchy (etalii.adp spec 113, FR-007). */
import type { ToolDiscovery, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what Settings > Tools call it */
export const label = '3D scene library';

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'parts',
  about: 'The 3D viewport, the outline and the checks that the USD and glTF tools share.',
  keywords: ['library', '3D', 'USD', 'glTF', 'GLB', 'three.js', 'scene'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = { needs, label, runsOn, discovery } satisfies ToolShared;
