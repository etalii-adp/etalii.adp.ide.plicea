/* A test folder note, as the catalogue of the tests has it: a document that is the files of a folder. */
import type { ToolKind } from '../../../../../src/core/tools/kind';

export const kind = {
  name: 'testfoldernote',
  called: 'test-folder-note',
  label: 'Test folder note',
  icon: 'folder',
  colour: 'muted',
  stored: ['notes.txt'],
  tool: 'testfoldernote',
  word: 'Designer',
  files: true,
} as const satisfies ToolKind;

/* where it stands in the catalogue, among the kinds of its set */
export const at = 20;
