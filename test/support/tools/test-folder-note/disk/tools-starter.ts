/* What a new test folder note holds: one note, so that its notes.txt is never empty. */
import type { TestFolderNoteDocument } from '../tools-document';

export const starter = (): TestFolderNoteDocument => ({ notes: ['A first note'] });
