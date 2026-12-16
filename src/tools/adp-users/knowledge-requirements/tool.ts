/* A hierarchical requirements, as the catalogue has it. */
import type { ToolKind, ToolNeed, ToolShared } from '../../../core/platform/kind';

export const kind = {
  name: 'requirements',
  called: 'knowledge-requirements',
  label: 'Hierarchical requirements',
  icon: 'reqtree',
  colour: 'blue',
  stored: '.requirements.md',
  tool: 'reqs',
  word: 'Designer',
  areas: ['Knowledge management'],
  offer: {
    id: 'requirements',
    option: 'Hierarchical requirement designer',
    about: 'Goals, and the requirements under them',
    item: 'Requirements',
    itemAbout: 'The goals, and the requirements under them.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 450;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 10;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs } satisfies ToolShared;
