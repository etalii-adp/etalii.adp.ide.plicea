/* What a new tool starts with: a designer of a file of its own, called as the item is. Its code is made when the person
   or the agent asks for it. */
import { type BuilderDocument, newDocument } from '../document';

export const newExampleFile = (name: string): BuilderDocument => newDocument(name);

/* what one starts with that the agent adds: the same, since every part of it has to say something */
export const newEmptyFile = newExampleFile;
