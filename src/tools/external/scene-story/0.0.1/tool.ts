/* The story of a 3D scene (Peter, 2026-12-25): what a person is shown of a USD scene and in which order, its storyline of
   shots, what a click on something of the scene does, its interactions, and what is drawn on the scene beside what it
   holds, its effects. It is one YAML file beside the scene (.adp), which names the scene and never changes it, because
   no format for this is agreed between the tools that draw USD and glTF. Everything it does is the scene library's
   (library-scene). */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'scene-story',
  called: 'scene-story',
  label: 'Scene Story',
  icon: 'motion',
  colour: 'purple',
  stored: '.adp',
  tool: 'scene-story',
  word: 'Designer',
  files: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 575;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'library-scene', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'map',
  about: 'Tell the story of a 3D scene: shots through its cameras, what a click does, and effects such as smoke.',
  keywords: ['3D', 'USD', 'storyline', 'storyboard', 'shots', 'interactions', 'effects', 'tour'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
