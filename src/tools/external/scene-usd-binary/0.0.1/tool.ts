/* A binary USD scene, looked at in 3D (Peter, 2026-12-25): a crate file (.usdc, or a .usd that is one) or a package
   (.usdz), whose prims, materials and files are shown and not changed, since nothing here writes a crate file.
   Everything it does is the scene library's (library-scene). */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'scene-usd-binary',
  formerly: ['usd-binary'],
  label: 'USD scene (binary)',
  icon: 'globe',
  colour: 'teal',
  stored: '.usdz',
  /* a crate file by itself, and a .usd file, which is a crate file or text, are looked at the same way */
  also: ['.usdc', '.usd'],
  tool: 'scene-usd-binary',
  word: 'Designer',
  files: true,
  binary: true,
  adopts: true,
  everywhere: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 574;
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
  about: 'Look at a binary USD scene in 3D: the prims, materials and files of a .usdz package or a .usdc file.',
  keywords: ['3D', 'USD', 'USDZ', 'USDC', 'crate', 'package', 'scene', 'viewer'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
