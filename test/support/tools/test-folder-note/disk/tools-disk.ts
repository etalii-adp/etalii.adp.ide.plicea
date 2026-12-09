/* A test folder note as its folder holds it: notes.txt, a note on each line, beside the folder's .adp, which keeps
   nothing of it. */
import type { FolderForm } from '../../../../../src/core/tools/disk';
import type { TestFolderNoteDocument } from '../tools-document';

export const NOTES = 'notes.txt';

export const folder: FolderForm<TestFolderNoteDocument> = {
  files: [NOTES],
  write: (_name, document) => ({ [NOTES]: document.notes.map(note => note + '\n').join('') }),
  settings: () => ({}),
};
