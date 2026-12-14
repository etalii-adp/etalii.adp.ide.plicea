/* A vocabulary, as the catalogue has it. */
import type { ToolKind, ToolNeed, ToolShared } from '../../kind';

export const kind = {
  name: 'vocabulary',
  called: 'data-vocabulary',
  label: 'Vocabulary',
  icon: 'list',
  colour: 'purple',
  stored: '.skos.ttl',
  tool: 'code',
  word: 'Editor',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 100;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'library-designers', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* What the tool says of itself to both sides (src/tools/kind.ts, ToolShared): gathered by tools.mjs. */
export const tool = { kind, at, needs } satisfies ToolShared;
