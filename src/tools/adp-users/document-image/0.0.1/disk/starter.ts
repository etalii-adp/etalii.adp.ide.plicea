/* What a new image starts with: no picture file yet, which its page asks for, and nothing done to it. */
import { untouched, type ImageDocument } from '../document';

export const newExampleFile = (): ImageDocument => untouched();

/* What a new one starts with where the agent adds it: the same, since the agent names the picture file itself. */
export const newEmptyFile = newExampleFile;
