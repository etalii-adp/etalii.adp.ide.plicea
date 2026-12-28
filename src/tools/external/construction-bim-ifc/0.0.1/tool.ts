/* A building information model that follows its parameters (Peter, 2026-12-26): walls with doors and windows in them,
   slabs, roofs, columns, beams, stairs and rooms, drawn on a plan and seen in 3D, kept in one IFC file, in its STEP form
   (.ifc) or as ifcXML (.ifcxml). A measure is a number or a formula over the parameters of the project. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'construction-bim-ifc',
  formerly: ['bim-model'],
  label: 'BIM model',
  icon: 'home',
  colour: 'amber',
  stored: '.ifc',
  /* the other form an IFC file has */
  also: ['.ifcxml', '.ifcXML'],
  tool: 'construction-bim-ifc',
  word: 'Designer',
  files: true,
  text: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 576;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'library-scene', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-xml', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'map',
  about: 'Model a building in plan and 3D, with measures that follow parameters, in an IFC file.',
  keywords: ['BIM', 'IFC', 'building', 'architecture', 'parametric', 'floor plan', 'ifcXML', 'Revit'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item
   starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
