/* An HTML document, as the catalogue has it: one .html file, shown as it looks and changed there and in its text
   (etalii.adp spec 107). */
import type { ToolKind, ToolNeed } from '../../kind';

export const kind = {
  name: 'htmldoc',
  called: 'document-html',
  label: 'HTML document',
  icon: 'globe',
  colour: 'muted',
  stored: '.html',
  tool: 'html',
  word: 'Editor',
  files: true,
  text: true,
  areas: ['Documentation'],
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 470;
/* the system tools of the IDE it reaches (src/tools/system.ts) */
export const needs = [
  { tool: 'ide-shell', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-collaboration', min: '0.0.1', max: '1.0.0', optional: true },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
