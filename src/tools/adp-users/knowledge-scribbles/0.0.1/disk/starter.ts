/* What a new Scribbles document starts with: a surface with nothing on it. */
import type { ScribblesDocument } from '../document';

export const newExampleFile = (): ScribblesDocument => ({ objects: [] });

/* what a new one starts with where the agent adds it: nothing on it either way */
export const newEmptyFile = newExampleFile;
