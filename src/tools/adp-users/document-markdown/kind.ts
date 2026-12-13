/* A Markdown document, as the catalogue has it: one .md file of Markdown, shown as rich text and changed there and in
   its text (etalii.adp spec 107). */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'doc',
  called: 'document-markdown',
  label: 'Markdown document',
  icon: 'doc',
  colour: 'muted',
  stored: '.md',
  tool: 'markdown',
  word: 'Editor',
  files: true,
  text: true,
  everywhere: true,
  brief: true,
  areas: ['Knowledge management', 'Documentation'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 460;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'ide-agent', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
