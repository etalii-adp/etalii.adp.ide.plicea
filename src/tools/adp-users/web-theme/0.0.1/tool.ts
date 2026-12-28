/* A theme, as the catalogue has it. */
import type { ToolDiscovery, ToolKind, ToolNeed, ToolPlace, ToolShared } from '../../../../core/platform/kind';

export const kind = {
  name: 'web-theme',
  formerly: ['theme'],
  label: 'Theme',
  icon: 'palette',
  colour: 'teal',
  stored: '.theme.json',
  tool: 'form',
  word: 'Designer',
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 230;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-hierarchy', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* what a person finds it by (src/core/platform/kind.ts, ToolDiscovery) */
export const discovery = {
  purpose: 'app',
  about: 'Choose the colours, fonts and sizes of a web application.',
  keywords: ['web', 'design system', 'colours', 'fonts', 'tokens', 'style', 'branding'],
} as const satisfies ToolDiscovery;

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* what Settings > Tools tags it with (src/core/platform/kind.ts, ToolShared) */
export const tag = 'showcase';

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs, runsOn, tag, discovery } satisfies ToolShared;
