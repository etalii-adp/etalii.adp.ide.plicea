/* A glTF model, looked at and changed in 3D (Peter, 2026-12-25): the nodes, meshes, materials, pictures and animations
   of one .gltf file, with the buffers and pictures it names beside it. A change is made to its JSON and written back
   the way the file was written. Everything it does is the scene library's (library-scene). */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'scene-gltf',
  formerly: ['gltf-model'],
  label: 'glTF model',
  icon: 'cube',
  colour: 'green',
  stored: '.gltf',
  tool: 'scene-gltf',
  word: 'Designer',
  files: true,
  text: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 572;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'library-scene', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'map',
  about: 'Look at a glTF model in 3D and change it: its nodes, materials, pictures and animations.',
  keywords: ['3D', 'glTF', 'model', 'mesh', 'material', 'animation', 'Khronos', 'three.js'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
