/* A knowledge base, as the catalogue has it. */
import type { ToolKind, ToolNeed, ToolShared } from '../../../core/platform/kind';

export const kind = {
  name: 'knowledgebase',
  called: 'knowledge-base',
  label: 'Knowledge base',
  icon: 'table',
  colour: 'yellow',
  stored: '.kb.yaml',
  tool: 'knowledge',
  word: 'Designer',
  areas: ['Knowledge management'],
  offer: {
    id: 'knowledge',
    option: 'Knowledge base',
    about: 'Decisions, insights and questions, kept as a list',
    item: 'Knowledge base',
    itemAbout: 'A list of decisions, insights and questions.',
  },
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 380;
/* where it stands among the tools a team thinks with, as the New Project wizard offers them */
export const offered = 5;
/* the system tools of the IDE it reaches (src/core/loader/system.ts) */
export const needs = [
  { tool: 'ide-shell', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-properties', range: '>=0.0.1 <1.0.0' },
  { tool: 'ide-symbols', range: '>=0.0.1 <1.0.0' },
] as const satisfies readonly ToolNeed[];

/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, offered, needs } satisfies ToolShared;
