/* What keeps the tool of Scribbles from reading a drawing that the form on disk read: an object of a type the tool does
   not draw yet, and a shape of a primitive the tool has not. The file holds every type from the start; the tool draws
   them one after the other, and a document is never drawn in part. */
import type { Fault } from '../../reading';
import type { ScribblesDocument, ScribblesObject, ScribblesType } from './tools-document';
import { primitiveOf } from './tools-primitives';

/* the types the tool draws */
const DRAWN: readonly ScribblesType[] = ['stroke', 'shape', 'line'];
/* what an object of a type is called where it is refused */
const CALLED: Record<ScribblesType, string> = {
  stroke: 'a stroke',
  shape: 'a shape',
  line: 'a connection line',
  text: 'a text',
};

/* what keeps one object from being drawn */
function kept(object: ScribblesObject): Fault {
  if (!DRAWN.includes(object.type))
    return `the object "${object.id}" is ${CALLED[object.type]}, which Scribbles does not draw yet`;
  if (object.type === 'shape' && !primitiveOf(object.primitive))
    return `the object "${object.id}" is a shape of the primitive "${object.primitive}", which Scribbles does not have`;
  return undefined;
}

/* document is what the form on disk read: what is wrong with a file is said there, and is no matter here */
export const reads = (document: unknown): Fault => {
  const objects = (document as Partial<ScribblesDocument> | null)?.objects ?? [];
  for (const object of objects) {
    const fault = kept(object);
    if (fault) return fault;
  }
  return undefined;
};
