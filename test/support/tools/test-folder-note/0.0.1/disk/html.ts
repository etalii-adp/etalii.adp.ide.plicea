/* What reads a test folder note back from its folder (src/core/platform/disk.ts, FolderReader): a note on each line of
   notes.txt; a folder without it cannot be read. */
import type { FolderReader } from '../../../../../../src/core/platform/disk';
import type { TestFolderNoteDocument } from '../document';
import { NOTES } from './disk';

export const reader: FolderReader<TestFolderNoteDocument> = {
  read: (folder, _settings, texts) =>
    texts[NOTES] === undefined
      ? { error: `${folder} holds no ${NOTES}.`, files: [NOTES] }
      : { document: { notes: texts[NOTES].split('\n').filter(line => line !== '') } },
};
