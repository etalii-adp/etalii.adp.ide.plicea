/* A test folder note, as the catalogue of the tests has it: a document that is the files of a folder. */
import type { ToolKind, ToolPlace, ToolShared } from '../../../../../src/core/platform/kind';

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

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

/* What the test folder note says of itself to both sides (src/core/platform/kind.ts, ToolShared), its form on disk, what a new item starts with and what it brings the New Project wizard taken from its disk/ folder: gathered by tools.mjs. */
export const tool = { kind, at, runsOn } satisfies ToolShared;
