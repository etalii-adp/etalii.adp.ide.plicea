/* What a new test folder note holds: one note, so that its notes.txt is never empty. */
import type { TestFolderNoteDocument } from '../document';

export const newExampleFile = (): TestFolderNoteDocument => ({ notes: ['A first note'] });

/* what a new one starts with where the agent adds it: its one note either way, so that its notes.txt is never empty */
export const newEmptyFile = newExampleFile;
