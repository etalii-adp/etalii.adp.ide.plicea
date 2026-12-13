/* A test note, as the catalogue of the tests has it: a document that is an .adp of its own. */
import type { ToolKind, ToolNeed } from '../../../../src/tools/kind';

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
/* the tools it depends on (src/tools/kind.ts, ToolNeed) */
export const needs = [
  { tool: 'ide-hierarchy', min: '0.0.1', max: '1.0.0' },
  { tool: 'ide-settings', min: '0.0.1', max: '1.0.0' },
  { tool: 'collaborate', min: '0.0.1', max: '1.0.0', optional: true },
] as const satisfies readonly ToolNeed[];
