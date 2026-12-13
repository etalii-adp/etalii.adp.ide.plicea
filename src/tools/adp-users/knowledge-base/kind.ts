/* A knowledge base, as the catalogue has it. */
import type { ToolKind, ToolNeed } from '../../kind';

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
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-properties', min: '0.0.1', max: '1.0.0' },
] as const satisfies readonly ToolNeed[];
