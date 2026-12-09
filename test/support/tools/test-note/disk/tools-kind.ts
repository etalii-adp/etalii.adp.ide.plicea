/* A test note, as the catalogue of the tests has it: a document that is an .adp of its own. */
import type { ToolKind } from '../../../../../src/core/tools/kind';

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
