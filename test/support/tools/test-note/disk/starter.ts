/* What a new test note holds: no note. */
import type { TestNoteDocument } from '../document';

export const newExampleFile = (): TestNoteDocument => ({ objects: [] });

/* what a new one starts with where the agent adds it: no note either way */
export const newEmptyFile = newExampleFile;
