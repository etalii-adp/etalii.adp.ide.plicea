/* A test note, as the catalogue of the tests has it: a document that is an .adp of its own. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../../src/core/platform/kind';

export const kind = {
  name: 'testnote',
  called: 'test-note',
  label: 'Test note',
  icon: 'doc',
  colour: 'muted',
  stored: '.adp',
  tool: 'testnote',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 10;
/* the tools it depends on (src/core/platform/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-settings', range: '>=0.0.1 <1.0.0' },
  { tool: 'collaborate', range: '>=0.0.1 <1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the test note says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
/* what a person finds it by (ToolDiscovery), in words no tool of Plicea has: the New Project wizard offers and
   proposes a tool that is added by these alone (etalii.adp spec 127, test/unit/tool-added.test.ts) */
export const discovery = {
  purpose: 'science',
  about: 'Keep a note on how an instrument is tuned.',
  keywords: ['zither', 'tuning'],
} as const satisfies ToolDiscovery;

export const tool = { kind, at, needs, runsOn, discovery } satisfies ToolShared;
