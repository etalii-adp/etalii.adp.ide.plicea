/* A score of music engraved from LilyPond, as the catalogue has it (etalii.adp spec 120): one .ly file of LilyPond, with
   the .ily files it includes beside it, shown as pages of sheet music and changed there and in its text. The first of
   the family Arts. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'arts-music-engraving',
  formerly: ['music-engraving'],
  label: 'Music engraving designer',
  icon: 'music',
  colour: 'purple',
  stored: '.ly',
  /* a file a score includes is LilyPond too, and opens in the same tool */
  also: ['.ily'],
  tool: 'arts-music-engraving',
  word: 'Designer',
  files: true,
  text: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set: after the tools a team thinks with */
export const at = 455;
/* the tools it depends on, each with the versions that fit and whether it runs without it
   (src/core/platform/kind.ts, ToolNeed; test/tools/removable.mjs) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-problems', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-agent', range: '>=0.0.1 <1.0.0', optional: true },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-vexflow', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-pdf', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-soundfont', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-collaboration', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'science',
  about: 'Write sheet music on the page, and hear it played.',
  keywords: ['music', 'score', 'sheet music', 'notes', 'LilyPond', 'composing', 'notation'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
