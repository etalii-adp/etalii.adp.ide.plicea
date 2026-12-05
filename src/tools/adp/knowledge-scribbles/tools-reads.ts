/* What keeps the tool of Scribbles from reading a drawing that the form on disk read: an object of a type the tool does
   not draw yet. The file holds every type from the start; the tool draws them one after the other, and a document is
   never drawn in part. */
import type { Fault } from '../../reading';
import type { ScribblesDocument, ScribblesType } from './tools-document';

/* the types the tool draws */
const DRAWN: readonly ScribblesType[] = ['stroke'];
/* what an object of a type is called where it is refused */
const CALLED: Record<ScribblesType, string> = {
  stroke: 'a stroke',
  shape: 'a shape',
  line: 'a connection line',
  text: 'a text',
};

/* document is what the form on disk read: what is wrong with a file is said there, and is no matter here */
export const reads = (document: unknown): Fault => {
  const objects = (document as Partial<ScribblesDocument> | null)?.objects ?? [];
  const other = objects.find(object => !DRAWN.includes(object.type));
  return other && `the object "${other.id}" is ${CALLED[other.type]}, which Scribbles does not draw yet`;
};
